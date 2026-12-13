-- Workflow functions the app calls: case actions, confirmations, the public
-- map, area numbers, impact receipts, places and personal impact.
set search_path = public, extensions;

-- ================================================================ area numbers
-- One row per area. `delay` hides very recent activity from public views.
create or replace function area_stats_for(ids bigint[], delay interval default '24 hours', win interval default '30 days')
returns table (
  area_id bigint, reports int, open_cases int, resolved int, bites int, rabies int, litters int,
  cruelty int, injured int, dogs_seen int, dogs_marked int, dogs_unmarked int, nursing int,
  survey_km numeric, last_survey_at timestamptz, coverage numeric, dogs_per_km numeric,
  vaccinated_logged int, neutered_logged int)
language sql stable security definer set search_path = public as $$
  with r as (
    select area_id,
      count(*)::int reports,
      count(*) filter (where type = 'bite')::int bites,
      count(*) filter (where type = 'rabies_suspect')::int rabies,
      count(*) filter (where type = 'litter')::int litters,
      count(*) filter (where type = 'cruelty')::int cruelty,
      count(*) filter (where type in ('injured','working_animal'))::int injured
    from reports
    where area_id = any(ids) and status not in ('hidden','merged')
      and created_at between now() - win - delay and now() - delay
    group by area_id),
  c as (
    select r.area_id,
      count(*) filter (where c.state in ('open','accepted','no_responder','escalated'))::int open_cases,
      count(*) filter (where c.state = 'resolved' and c.resolved_at > now() - win)::int resolved
    from cases c join reports r on r.id = c.report_id
    where r.area_id = any(ids) and c.created_at < now() - delay
    group by r.area_id),
  o as (
    select ob.area_id,
      count(*) filter (where ob.species = 'dog')::int dogs_seen,
      count(*) filter (where ob.species = 'dog' and ob.marked = 'seen')::int dogs_marked,
      count(*) filter (where ob.species = 'dog' and ob.marked = 'not_seen')::int dogs_unmarked,
      count(*) filter (where ob.nursing)::int nursing
    from survey_observations ob join surveys sv on sv.id = ob.survey_id
    where sv.status <> 'rejected' and sv.ended_at > now() - interval '365 days' and ob.area_id = any(ids)
    group by ob.area_id),
  k as (
    select sv.area_id, sum(sv.length_m) / 1000.0 km, max(sv.ended_at) last_at,
      (select count(*) from survey_observations x join surveys y on y.id = x.survey_id
        where y.area_id = sv.area_id and y.status <> 'rejected' and x.species = 'dog'
          and y.ended_at > now() - interval '365 days') dogs
    from surveys sv
    where sv.status <> 'rejected' and sv.ended_at > now() - interval '365 days' and sv.area_id = any(ids)
    group by sv.area_id),
  e as (
    select area_id,
      count(*) filter (where kind = 'vaccinated')::int vacc,
      count(*) filter (where kind = 'neutered')::int neut
    from animal_events where area_id = any(ids) and occurred_at > now() - interval '365 days'
    group by area_id)
  select a.id,
    coalesce(r.reports, 0), coalesce(c.open_cases, 0), coalesce(c.resolved, 0),
    coalesce(r.bites, 0), coalesce(r.rabies, 0), coalesce(r.litters, 0), coalesce(r.cruelty, 0), coalesce(r.injured, 0),
    coalesce(o.dogs_seen, 0), coalesce(o.dogs_marked, 0), coalesce(o.dogs_unmarked, 0), coalesce(o.nursing, 0),
    round(coalesce(k.km, 0), 2), k.last_at,
    case when coalesce(o.dogs_marked, 0) + coalesce(o.dogs_unmarked, 0) >= 10
      then round(o.dogs_marked::numeric / (o.dogs_marked + o.dogs_unmarked) * 100, 1) end,
    case when coalesce(k.km, 0) >= 0.5 then round(k.dogs / k.km, 1) end,
    coalesce(e.vacc, 0), coalesce(e.neut, 0)
  from unnest(ids) a(id)
  left join r on r.area_id = a.id left join c on c.area_id = a.id
  left join o on o.area_id = a.id left join k on k.area_id = a.id left join e on e.area_id = a.id
$$;
revoke execute on function area_stats_for(bigint[], interval, interval) from public, anon, authenticated;

-- ================================================================ public map
-- GeoJSON for the public map. Zoomed in: hexagons. Zoomed out: clusters.
-- Small counts are hidden so a single report can't be pinpointed.
create or replace function get_map_cells(w float8, s float8, e float8, n float8, zoom int)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  bbox geometry := ST_MakeEnvelope(w, s, e, n, 4326);
  ids bigint[];
  out jsonb;
  grid float8;
begin
  select array_agg(id) into ids from (
    select id from areas where kind = 'hex' and geom && bbox limit 4000) x;
  if ids is null then
    return jsonb_build_object('type', 'FeatureCollection', 'features', '[]'::jsonb);
  end if;

  if zoom >= 12 then
    select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(f), '[]'::jsonb)) into out
    from (
      select jsonb_build_object(
        'type', 'Feature',
        'id', a.id,
        'geometry', ST_AsGeoJSON(a.geom, 6)::jsonb,
        'properties', jsonb_build_object(
          'area_id', a.id, 'name', a.name,
          'reports', case when st.reports >= 3 then st.reports end,
          'open_cases', st.open_cases, 'resolved', st.resolved,
          'bites', st.bites, 'rabies', st.rabies, 'litters', st.litters,
          'cruelty', case when st.cruelty >= 3 then st.cruelty end,
          'coverage', st.coverage, 'dogs_per_km', st.dogs_per_km,
          'last_survey_at', st.last_survey_at)) f
      from areas a join area_stats_for(ids) st on st.area_id = a.id
      where st.reports >= 3 or st.open_cases > 0 or st.resolved > 0 or st.coverage is not null
         or st.dogs_seen > 0 or st.bites > 0 or st.rabies > 0
    ) q;
  else
    grid := 360.0 / power(2, zoom) / 4.0;
    select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(f), '[]'::jsonb)) into out
    from (
      select jsonb_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(ST_Centroid(ST_Collect(a.center)), 5)::jsonb,
        'properties', jsonb_build_object(
          'cells', count(*),
          'reports', case when sum(st.reports) >= 3 then sum(st.reports) end,
          'open_cases', sum(st.open_cases), 'resolved', sum(st.resolved),
          'bites', sum(st.bites),
          'coverage', case when sum(st.dogs_marked + st.dogs_unmarked) >= 10
            then round(sum(st.dogs_marked)::numeric / sum(st.dogs_marked + st.dogs_unmarked) * 100, 1) end)) f
      from areas a join area_stats_for(ids) st on st.area_id = a.id
      where st.reports > 0 or st.open_cases > 0 or st.resolved > 0 or st.dogs_seen > 0
      group by ST_SnapToGrid(a.center, grid)
      having sum(st.reports) >= 3 or sum(st.open_cases + st.resolved + st.dogs_seen) > 0
    ) q;
  end if;
  return out;
end $$;
grant execute on function get_map_cells(float8, float8, float8, float8, int) to anon, authenticated;

-- One area, public numbers plus trend and next steps.
create or replace function get_area(aid bigint)
returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'id', a.id, 'name', a.name, 'country_code', a.country_code,
    'center', ST_AsGeoJSON(a.center, 5)::jsonb,
    'geometry', ST_AsGeoJSON(a.geom, 6)::jsonb,
    'stats', to_jsonb(st) - 'cruelty' || jsonb_build_object(
      'reports', case when st.reports >= 3 then st.reports end,
      'cruelty', case when st.cruelty >= 3 then st.cruelty end),
    'previous', (select to_jsonb(p) from area_stats_for(array[aid], '30 days'::interval + '24 hours'::interval) p),
    'outcomes', (
      select jsonb_build_object(
        'helped', count(*) filter (where is_helped(c.outcome)),
        'died', count(*) filter (where c.outcome = 'died'),
        'not_found', count(*) filter (where c.outcome = 'not_found'))
      from cases c join reports r on r.id = c.report_id
      where r.area_id = aid and c.resolved_at > now() - interval '30 days'),
    'stories', (
      select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
        select jsonb_build_object('code', r.receipt_code, 'type', r.type, 'species', r.species,
          'outcome', c.outcome, 'at', date_trunc('day', c.resolved_at)) x
        from cases c join reports r on r.id = c.report_id
        where r.area_id = aid and is_helped(c.outcome) and c.resolved_at < now() - interval '24 hours'
        order by c.resolved_at desc limit 5) s),
    'following', exists (select 1 from area_follows f where f.area_id = aid and f.user_id = auth.uid()))
  from areas a, area_stats_for(array[aid]) st
  where a.id = aid
$$;
grant execute on function get_area(bigint) to anon, authenticated;

create or replace function area_at(lng float8, lat float8)
returns bigint language sql stable security definer set search_path = public, extensions as $$
  select id from areas where kind = 'hex' and ST_Covers(geom, ST_SetSRID(ST_Point(lng, lat), 4326)) limit 1
$$;
grant execute on function area_at(float8, float8) to anon, authenticated;

create or replace function follow_area(aid bigint, follow boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if follow then
    insert into area_follows (user_id, area_id) values (auth.uid(), aid) on conflict do nothing;
  else
    delete from area_follows where user_id = auth.uid() and area_id = aid;
  end if;
end $$;

-- ================================================================ volunteers
-- Approximate reports near the volunteer, for "I see it too" confirmations.
-- Locations are snapped to a ~300 m grid; cruelty reports and identities are never returned.
create or replace function get_nearby_reports(lng float8, lat float8, radius_m int default 2000)
returns table (id uuid, type report_type, species species, count int, mark mark_status, severe boolean,
  status report_status, approx_lng float8, approx_lat float8, place_label text, minutes_ago int, confirmations int,
  is_mine boolean, already_confirmed boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me geography := ST_SetSRID(ST_Point(lng, lat), 4326)::geography;
  cap int := case when my_level_at_least('verifier') then 25000 else 3000 end;
begin
  if auth.uid() is null or is_anonymous_user() then
    raise exception 'Create a free account to see reports near you.' using errcode = '42501';
  end if;
  return query
  select r.id, r.type, r.species, r.count, r.mark, r.severe, r.status,
    ST_X(g), ST_Y(g), r.place_label,
    (extract(epoch from now() - r.created_at) / 60)::int,
    (select count(*)::int from confirmations c where c.report_id = r.id and c.verdict = 'confirm'),
    r.reporter_id = auth.uid(),
    exists (select 1 from confirmations c where c.report_id = r.id and c.user_id = auth.uid())
  from reports r,
    lateral (select ST_Transform(ST_SnapToGrid(ST_Transform(r.location, 3857), 300), 4326) g) sn
  where ST_DWithin(r.location::geography, me, least(radius_m, cap))
    and r.type <> 'cruelty' and r.status in ('open','confirmed','in_case')
    and r.created_at > now() - interval '7 days'
  order by r.created_at desc
  limit 200;
end $$;

create or replace function confirm_report(rid uuid, verdict text, lng float8 default null, lat float8 default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  r reports;
  verifier boolean := my_level_at_least('verifier');
begin
  if auth.uid() is null or is_anonymous_user() then
    raise exception 'Create a free account to confirm reports.' using errcode = '42501';
  end if;
  select * into r from reports where id = rid;
  if not found then raise exception 'Report not found'; end if;
  if r.reporter_id = auth.uid() then raise exception 'You cannot confirm your own report.'; end if;
  if verdict not in ('confirm','reject','duplicate') then raise exception 'Bad verdict'; end if;
  if not verifier then
    if lng is null or not ST_DWithin(r.location::geography, ST_SetSRID(ST_Point(lng, lat), 4326)::geography, 1000) then
      raise exception 'You need to be within 1 km to confirm this.';
    end if;
  end if;
  insert into confirmations (report_id, user_id, verdict, by_verifier)
  values (rid, auth.uid(), verdict, verifier)
  on conflict (report_id, user_id) do nothing;
end $$;

-- ================================================================ cases
create or replace function case_org_role_ok(c cases) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select is_admin()
    or c.org_id in (select my_org_ids(array['admin','responder']::org_role[]))
    or (c.org_id is null and exists (
          select 1 from reports r where r.id = c.report_id and in_my_coverage(r.location)))
$$;

create or replace function accept_case(cid uuid)
returns cases language plpgsql security definer set search_path = public, extensions as $$
declare
  c cases;
  my_org uuid;
  open_n int;
  cap int;
begin
  select * into c from cases where id = cid for update;
  if not found or not case_org_role_ok(c) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if c.state not in ('open','escalated','no_responder','forwarded') then raise exception 'This case is already %', c.state; end if;
  my_org := coalesce(c.org_id, (
    select oc.org_id from org_coverage oc join reports r on r.id = c.report_id
    where oc.org_id in (select my_org_ids(array['admin','responder']::org_role[])) and ST_Covers(oc.geom, r.location) limit 1));
  select count(*) into open_n from cases where assignee_id = auth.uid() and state = 'accepted';
  select open_case_cap into cap from org_members where org_id = my_org and user_id = auth.uid();
  if open_n >= coalesce(cap, 5) then
    raise exception 'You already have % open cases. Resolve or hand one over first. It''s okay to pace yourself.', open_n;
  end if;
  update cases set state = 'accepted', org_id = my_org, assignee_id = auth.uid(), accepted_at = now()
    where id = cid returning * into c;
  insert into case_events (report_id, case_id, kind, actor_id, org_id) values (c.report_id, cid, 'accepted', auth.uid(), my_org);
  insert into contributions (user_id, report_id, role) values (auth.uid(), c.report_id, 'responder') on conflict do nothing;
  return c;
end $$;

-- "I can't help right now, pass it on": declines without guilt and reroutes.
create or replace function decline_case(cid uuid, reason text default null)
returns cases language plpgsql security definer set search_path = public, extensions as $$
declare
  c cases;
  r reports;
  nxt uuid;
begin
  select * into c from cases where id = cid for update;
  if not found or not case_org_role_ok(c) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into r from reports where id = c.report_id;
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note, public_ok)
    values (c.report_id, cid, 'declined', auth.uid(), c.org_id, reason, false);
  nxt := pick_org(r.location, r.type, c.tried_orgs || coalesce(c.org_id, '00000000-0000-0000-0000-000000000000'::uuid));
  update cases set
    tried_orgs = tried_orgs || coalesce(c.org_id, '00000000-0000-0000-0000-000000000000'::uuid),
    org_id = nxt, assignee_id = null, state = case when nxt is null then 'no_responder' else 'forwarded' end,
    routed_at = case when nxt is null then routed_at else now() end
  where id = cid returning * into c;
  if nxt is not null then
    insert into case_events (report_id, case_id, kind, org_id) values (c.report_id, cid, 'forwarded', nxt);
  end if;
  return c;
end $$;

create or replace function forward_case(cid uuid, to_org uuid, note text default null)
returns cases language plpgsql security definer set search_path = public as $$
declare c cases;
begin
  select * into c from cases where id = cid for update;
  if not found or not case_org_role_ok(c) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not org_active(to_org) then raise exception 'That organisation is not active yet.'; end if;
  update cases set tried_orgs = tried_orgs || coalesce(c.org_id, to_org), org_id = to_org,
    assignee_id = null, state = 'forwarded', routed_at = now()
  where id = cid returning * into c;
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note)
    values (c.report_id, cid, 'forwarded', auth.uid(), to_org, note);
  return c;
end $$;

create or replace function add_case_update(cid uuid, note text, photo text default null, is_public boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare c cases;
begin
  select * into c from cases where id = cid;
  if not found or not case_org_role_ok(c) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if photo is not null and split_part(photo, '/', 1) <> auth.uid()::text then raise exception 'Bad photo path'; end if;
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note, photo_path, public_ok)
    values (c.report_id, cid, 'update', auth.uid(), c.org_id, note, photo, is_public);
end $$;

-- Closing a case always needs an outcome: that's what closes the loop for reporters.
create or replace function resolve_case(cid uuid, result case_outcome, note text default null,
  photo text default null, is_public boolean default true)
returns cases language plpgsql security definer set search_path = public, extensions as $$
declare
  c cases;
  r reports;
begin
  select * into c from cases where id = cid for update;
  if not found or not case_org_role_ok(c) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if c.state = 'resolved' then raise exception 'Already resolved'; end if;
  if photo is not null and split_part(photo, '/', 1) <> auth.uid()::text then raise exception 'Bad photo path'; end if;
  update cases set state = 'resolved', outcome = result, outcome_note = note, resolved_at = now(),
    assignee_id = coalesce(assignee_id, auth.uid()), accepted_at = coalesce(accepted_at, now())
  where id = cid returning * into c;
  update reports set status = 'resolved' where id = c.report_id or merged_into = c.report_id;
  select * into r from reports where id = c.report_id;
  insert into contributions (user_id, report_id, role) values (auth.uid(), c.report_id, 'responder') on conflict do nothing;
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note, photo_path, public_ok, data)
    values (c.report_id, cid, 'outcome', auth.uid(), c.org_id, note, photo, is_public and result <> 'died',
            jsonb_build_object('outcome', result));
  -- Vaccinations and neuterings from cases count toward area coverage work.
  if result in ('vaccinated','neutered') then
    insert into animal_events (kind, species, location, org_id, source, recorded_by, note)
    values (result::text, r.species, r.location, c.org_id, 'case', auth.uid(), 'From case ' || r.receipt_code);
  end if;
  return c;
end $$;

create or replace function send_thanks(rid uuid, msg text)
returns void language plpgsql security definer set search_path = public as $$
declare
  r reports;
  c cases;
  target uuid;
  org uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into r from reports where id = rid;
  select * into c from cases where report_id = rid;
  if r.reporter_id = auth.uid() then
    target := c.assignee_id;                 -- reporter thanks the responder
  elsif c.org_id in (select my_org_ids()) then
    target := r.reporter_id; org := c.org_id; -- responder thanks the reporter
  end if;
  if target is null then raise exception 'There is nobody to thank on this case yet.'; end if;
  insert into thanks (report_id, from_user, from_org, to_user, message) values (rid, auth.uid(), org, target, msg);
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note)
    values (rid, c.id, 'thanks', auth.uid(), org, msg);
end $$;

-- ================================================================ receipts
-- The shareable impact receipt. Never returns exact location or identities.
create or replace function get_receipt(code text)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  r reports;
  root uuid;
  c cases;
begin
  select * into r from reports where receipt_code = code and status <> 'hidden';
  if not found then return null; end if;
  root := coalesce(r.merged_into, r.id);
  select * into c from cases where report_id = root;
  return jsonb_build_object(
    'code', r.receipt_code,
    'type', r.type, 'species', r.species, 'count', r.count, 'severe', r.severe,
    'place', coalesce(r.place_label, (select name from areas where id = r.area_id)),
    'area_id', r.area_id,
    'reported_at', date_trunc('hour', r.created_at),
    'status', (select status from reports where id = root),
    'merged', r.merged_into is not null,
    'is_mine', r.reporter_id = auth.uid(),
    'report_id', case when r.reporter_id = auth.uid() or can_see_report(r) then root end,
    'case', case when c.id is null then null else jsonb_build_object(
      'id', case when case_org_role_ok(c) then c.id end,
      'state', c.state, 'outcome', c.outcome,
      'org', (select jsonb_build_object('name', o.name, 'demo', o.status = 'demo') from orgs o where o.id = c.org_id),
      'can_manage', case_org_role_ok(c)) end,
    'events', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kind', e.kind,
        'at', e.created_at,
        'org', (select name from orgs o where o.id = e.org_id),
        'note', case when e.public_ok then e.note end,
        'photo', case when e.public_ok then e.photo_path end,
        'outcome', e.data ->> 'outcome',
        'count', e.data ->> 'count') order by e.created_at), '[]'::jsonb)
      from case_events e
      where e.report_id in (root, r.id) and e.kind <> 'declined'
        and (e.kind <> 'merged' or e.report_id = r.id)),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object('path', m.path, 'graphic', m.graphic)), '[]'::jsonb)
      from report_media m where m.report_id in (root, r.id)
        and (m.public_ok or r.reporter_id = auth.uid() or can_see_report(r))),
    'thanks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'message', t.message, 'from_org', (select name from orgs o where o.id = t.from_org),
        'to_me', t.to_user = auth.uid(), 'at', t.created_at) order by t.created_at), '[]'::jsonb)
      from thanks t where t.report_id = root));
end $$;
grant execute on function get_receipt(text) to anon, authenticated;

create or replace function my_reports()
returns table (id uuid, receipt_code text, type report_type, species species, place_label text,
  status report_status, created_at timestamptz, case_state case_state, outcome case_outcome, last_event text, last_event_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.receipt_code, r.type, r.species, r.place_label, r.status, r.created_at,
    c.state, c.outcome, le.kind, le.created_at
  from reports r
  left join cases c on c.report_id = coalesce(r.merged_into, r.id)
  left join lateral (select kind, created_at from case_events e where e.report_id in (r.id, coalesce(r.merged_into, r.id))
    order by created_at desc limit 1) le on true
  where r.reporter_id = auth.uid()
  order by r.created_at desc limit 200
$$;

-- ================================================================ places
alter table places enable row level security;
alter table place_votes enable row level security;
alter table country_settings enable row level security;
alter table areas enable row level security;
alter table area_follows enable row level security;
alter table profiles enable row level security;
alter table orgs enable row level security;
alter table org_members enable row level security;
alter table org_coverage enable row level security;
alter table agreements enable row level security;
alter table audit_log enable row level security;

create policy areas_read on areas for select using (true);
create policy follows_own on area_follows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy profiles_self on profiles for select to authenticated using (id = auth.uid() or is_admin());
create policy profiles_update on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Protect fields people must not set on themselves.
create or replace function profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and coalesce(current_setting('pawmap.trusted', true), '') <> 'on' then
    new.is_admin := old.is_admin;
    new.level := old.level;
    new.survey_trained_at := old.survey_trained_at;
    new.hard_cases_seen_week := old.hard_cases_seen_week;
    new.invited_by := coalesce(old.invited_by, new.invited_by);
  end if;
  return new;
end $$;
create trigger profiles_guard before update on profiles for each row execute function profiles_guard();

create policy orgs_read on orgs for select using (status in ('verified','demo') or created_by = auth.uid() or is_admin()
  or id in (select org_id from org_members where user_id = auth.uid()));
create policy orgs_insert on orgs for insert to authenticated with check (
  created_by = auth.uid() and status = 'pending' and not is_anonymous_user());
create policy orgs_update on orgs for update to authenticated using (
  is_admin() or id in (select my_org_ids(array['admin']::org_role[])));

create policy members_read on org_members for select to authenticated using (
  user_id = auth.uid() or is_admin() or org_id in (select my_org_ids()));
create policy members_admin on org_members for all to authenticated using (
  is_admin() or org_id in (select my_org_ids(array['admin']::org_role[])))
  with check (is_admin() or org_id in (select my_org_ids(array['admin']::org_role[])));

create policy coverage_read on org_coverage for select using (true);
create policy coverage_write on org_coverage for all to authenticated using (
  is_admin() or org_id in (select my_org_ids(array['admin']::org_role[])))
  with check (is_admin() or org_id in (select my_org_ids(array['admin']::org_role[])));

create policy agreements_read on agreements for select to authenticated using (
  is_admin() or org_id in (select my_org_ids()));
create policy agreements_admin on agreements for all to authenticated using (is_admin()) with check (is_admin());

create policy audit_admin on audit_log for select to authenticated using (is_admin());

create policy country_read on country_settings for select using (true);
create policy country_admin on country_settings for all to authenticated using (is_admin()) with check (is_admin());

create policy places_read on places for select using (
  status in ('verified','demo') or submitted_by = auth.uid() or is_admin()
  or (status = 'pending' and auth.uid() is not null and not is_anonymous_user()));
create policy places_insert on places for insert to authenticated with check (
  submitted_by = auth.uid() and not is_anonymous_user());
create policy places_update on places for update to authenticated using (
  is_admin() or (submitted_by = auth.uid() and status = 'pending'));

create policy votes_own on place_votes for select to authenticated using (user_id = auth.uid() or is_admin());
create policy votes_insert on place_votes for insert to authenticated with check (
  user_id = auth.uid() and not is_anonymous_user()
  and not exists (select 1 from places p where p.id = place_id and p.submitted_by = auth.uid()));

-- Community verification: 3 confirmations including a Verifier verify a place;
-- 3 rejections reject it. Admins can decide directly.
create or replace function place_votes_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  yes int; no int; has_verifier boolean; p places;
begin
  select count(*) filter (where v.vote = 'confirm'), count(*) filter (where v.vote = 'reject'),
         bool_or(v.vote = 'confirm' and level_rank(pr.level) >= level_rank('verifier'))
    into yes, no, has_verifier
  from place_votes v join profiles pr on pr.id = v.user_id where v.place_id = new.place_id;
  select * into p from places where id = new.place_id;
  if p.status = 'pending' and yes >= 3 and has_verifier then
    update places set status = 'verified', verified_at = now() where id = p.id;
    perform award_badge(p.submitted_by, 'place_scout', p.id);
    perform audit('place_verified_by_community', 'places', p.id::text, jsonb_build_object('yes', yes));
  elsif p.status = 'pending' and no >= 3 then
    update places set status = 'rejected' where id = p.id;
  end if;
  return new;
end $$;
create trigger place_votes_after_insert after insert on place_votes for each row execute function place_votes_after_insert();

-- Non-admins can't set a place's status. Community verification (a nested
-- trigger) is allowed through.
create or replace function places_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 or coalesce(current_setting('pawmap.trusted', true), '') = 'on' then
    new.updated_at := now();
    return new;
  end if;
  if not is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending';
      new.verified_by := null; new.verified_at := null;
    else
      new.status := old.status; new.verified_by := old.verified_by; new.verified_at := old.verified_at;
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.verified_by := auth.uid(); new.verified_at := now();
    perform audit('place_' || new.status, 'places', new.id::text, null);
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger places_guard before insert or update on places for each row execute function places_guard();

create or replace function nearest_places(lng float8, lat float8, kinds place_kind[] default null, lim int default 10)
returns table (id uuid, kind place_kind, name text, address text, phone text, hours text, website text,
  status vetting_status, vaccine_in_stock boolean, place_lng float8, place_lat float8, distance_m int)
language sql stable security definer set search_path = public, extensions as $$
  select p.id, p.kind, p.name, p.address, p.phone, p.hours, p.website, p.status, p.vaccine_in_stock,
    ST_X(p.location), ST_Y(p.location),
    ST_Distance(p.location::geography, ST_SetSRID(ST_Point(lng, lat), 4326)::geography)::int
  from places p
  where p.status in ('verified','demo') and (kinds is null or p.kind = any(kinds))
  order by p.location <-> ST_SetSRID(ST_Point(lng, lat), 4326)
  limit least(lim, 50)
$$;
grant execute on function nearest_places(float8, float8, place_kind[], int) to anon, authenticated;

-- ================================================================ personal impact
create or replace function my_impact()
returns jsonb
language sql stable security definer set search_path = public as $$
  with helped as (
    select distinct c.report_id from contributions k
    join cases c on c.report_id = k.report_id
    where k.user_id = auth.uid() and is_helped(c.outcome))
  select jsonb_build_object(
    'animals_helped', (select count(*) from helped),
    'reports', (select count(*) from reports where reporter_id = auth.uid()),
    'confirmations', (select count(*) from confirmations where user_id = auth.uid() and verdict = 'confirm'),
    'cases_resolved', (select count(*) from cases where assignee_id = auth.uid() and state = 'resolved'),
    'km_walked', (select round(coalesce(sum(length_m), 0) / 1000.0, 1) from surveys where walker_id = auth.uid() and status <> 'rejected'),
    'areas_measured', (select count(distinct area_id) from surveys where walker_id = auth.uid() and status <> 'rejected'),
    'hours', (select round(coalesce(sum(minutes), 0) / 60.0, 1) from volunteer_hours where user_id = auth.uid() and status = 'approved'),
    'hours_pending', (select round(coalesce(sum(minutes), 0) / 60.0, 1) from volunteer_hours where user_id = auth.uid() and status = 'pending'),
    'thanks', (select count(*) from thanks where to_user = auth.uid()),
    'invited_helped', (select count(distinct c.report_id) from profiles p join contributions k on k.user_id = p.id
                        join cases c on c.report_id = k.report_id
                        where p.invited_by = auth.uid() and is_helped(c.outcome)),
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('code', b.code, 'name', b.name, 'description', b.description,
                 'icon', b.icon, 'earned_at', ub.earned_at) order by ub.earned_at desc), '[]'::jsonb)
               from user_badges ub join badges b on b.code = ub.code where ub.user_id = auth.uid()),
    'profile', (select to_jsonb(p) from profiles p where p.id = auth.uid()),
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'kind', o.kind,
               'status', o.status, 'role', m.role, 'legal_partner', o.legal_partner)), '[]'::jsonb)
             from org_members m join orgs o on o.id = m.org_id where m.user_id = auth.uid())
  )
$$;
