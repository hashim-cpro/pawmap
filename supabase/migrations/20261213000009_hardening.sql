-- Hardening after the privacy test run (supabase/tests/privacy.sql):
-- 1. Internal helpers are no longer callable through the API.
-- 2. Photo paths no longer contain the uploader's id: uploads go to p/<uuid>.
--    Ownership comes from storage.objects.owner instead.
-- 3. Report photo rows don't expose who uploaded them.
-- 4. Admins can grant admin; unhiding a report restores its real status;
--    push batches skip people with no device.
set search_path = public, extensions;

-- 1 -------------------------------------------------------------------------
revoke execute on function case_reporters(uuid) from public, anon, authenticated;
revoke execute on function pick_org(geometry, report_type, uuid[]) from public, anon, authenticated;
revoke execute on function org_area_ids(uuid) from public, anon, authenticated;
revoke execute on function case_org_role_ok(cases) from public, anon, authenticated;
revoke execute on function get_leaderboards(float8, float8) from public, anon;
grant execute on function get_leaderboards(float8, float8) to authenticated;
revoke execute on function notify(uuid, int, text, text, text, text, boolean, jsonb) from public, anon, authenticated;
revoke execute on function award_badge(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function refresh_level(uuid) from public, anon, authenticated;

alter function is_anonymous_user() set search_path = public;
alter function level_rank(volunteer_level) set search_path = public;
alter function is_actionable(report_type) set search_path = public;
alter function is_helped(case_outcome) set search_path = public;
alter function type_label(report_type, species) set search_path = public;
alter function outcome_phrase(case_outcome) set search_path = public;
alter function urgency_for(report_type, boolean) set search_path = public;

-- 2 -------------------------------------------------------------------------
create or replace function owns_upload(p text) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select p is not null and exists (
    select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p and o.owner = auth.uid())
$$;

drop policy if exists media_upload on storage.objects;
create policy media_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'media' and (storage.foldername(name))[1] = 'p' and name ~ '^p/[0-9a-f-]{36}\.(webp|jpg)$');

drop policy if exists media_insert on report_media;
create policy media_insert on report_media for insert to authenticated with check (
  uploaded_by = auth.uid() and owns_upload(path) and exists (
    select 1 from reports r where r.id = report_id and (r.reporter_id = auth.uid() or can_see_report(r))));

create or replace function add_case_update(cid uuid, note text, photo text default null, is_public boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare c cases;
begin
  select * into c from cases where id = cid;
  if not found or not case_org_role_ok(c) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if photo is not null and not owns_upload(photo) then raise exception 'Bad photo path'; end if;
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note, photo_path, public_ok)
    values (c.report_id, cid, 'update', auth.uid(), c.org_id, note, photo, is_public);
end $$;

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
  if photo is not null and not owns_upload(photo) then raise exception 'Bad photo path'; end if;
  update cases set state = 'resolved', outcome = result, outcome_note = note, resolved_at = now(),
    assignee_id = coalesce(assignee_id, auth.uid()), accepted_at = coalesce(accepted_at, now())
  where id = cid returning * into c;
  update reports set status = 'resolved' where id = c.report_id or merged_into = c.report_id;
  select * into r from reports where id = c.report_id;
  insert into contributions (user_id, report_id, role) values (auth.uid(), c.report_id, 'responder') on conflict do nothing;
  insert into case_events (report_id, case_id, kind, actor_id, org_id, note, photo_path, public_ok, data)
    values (c.report_id, cid, 'outcome', auth.uid(), c.org_id, note, photo, is_public and result <> 'died',
            jsonb_build_object('outcome', result));
  if result in ('vaccinated','neutered') then
    insert into animal_events (kind, species, location, org_id, source, recorded_by, note)
    values (result::text, r.species, r.location, c.org_id, 'case', auth.uid(), 'From case ' || r.receipt_code);
  end if;
  return c;
end $$;

-- 3 -------------------------------------------------------------------------
drop policy if exists media_select on report_media;
create policy media_select on report_media for select to authenticated using (
  public_ok or exists (select 1 from reports r where r.id = report_id and can_see_report(r)));
revoke select on report_media from anon, authenticated;
grant select (id, report_id, path, graphic, public_ok, created_at) on report_media to authenticated;
grant update (public_ok, graphic) on report_media to authenticated;

-- 4 -------------------------------------------------------------------------
create or replace function admin_set_admin(u uuid, make_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if u = auth.uid() and not make_admin then raise exception 'You can’t remove your own admin access.'; end if;
  perform set_config('pawmap.trusted', 'on', true);
  update profiles set is_admin = make_admin where id = u;
  perform audit(case when make_admin then 'grant_admin' else 'revoke_admin' end, 'profiles', u::text, null);
end $$;

create or replace function admin_set_report_hidden(rid uuid, hide boolean, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  restored report_status;
begin
  if not is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if hide then
    update reports set status = 'hidden' where id = rid;
  else
    select case
      when r.merged_into is not null then 'merged'
      when c.state = 'resolved' then 'resolved'
      when c.id is not null then 'in_case'
      when (select count(*) from confirmations x where x.report_id = r.id and x.verdict = 'confirm') >= 2 then 'confirmed'
      else 'open' end::report_status
    into restored
    from reports r left join cases c on c.report_id = r.id where r.id = rid;
    update reports set status = coalesce(restored, 'open') where id = rid;
  end if;
  perform audit(case when hide then 'report_hidden' else 'report_unhidden' end, 'reports', rid::text, jsonb_build_object('reason', reason));
end $$;

create or replace function claim_push_batch(max_rows int default 200)
returns table (notification_id bigint, user_id uuid, title text, body text, link text,
  endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public as $$
declare
  ids bigint[];
begin
  select array_agg(id) into ids from (
    select n.id from notifications n
    where n.pushed_at is null and n.push and not n.bundled
      and n.tier in (1, 2, 3)
      and n.created_at > now() - interval '2 days'
      and (n.tier = 1 or n.category in ('bundle','digest_weekly','reengage','milestone'))
      and exists (select 1 from push_subscriptions s where s.user_id = n.user_id)
      and can_push_now(n)
    order by n.created_at limit max_rows
    for update skip locked) x;
  if ids is null then return; end if;
  update notifications set pushed_at = now() where id = any(ids);
  return query
    select n.id, n.user_id, n.title, n.body, n.link, s.endpoint, s.p256dh, s.auth
    from notifications n join push_subscriptions s on s.user_id = n.user_id
    where n.id = any(ids);
end $$;
revoke execute on function claim_push_batch(int) from public, anon, authenticated;

-- 5 -------------------------------------------------------------------------
-- Survey and team numbers respect the comparison date, so "30 days ago" really
-- is 30 days ago (most-improved areas, trends).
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
    where sv.status <> 'rejected' and sv.ended_at between now() - delay - interval '365 days' and now() - delay and ob.area_id = any(ids)
    group by ob.area_id),
  k as (
    select sv.area_id, sum(sv.length_m) / 1000.0 km, max(sv.ended_at) last_at,
      (select count(*) from survey_observations x join surveys y on y.id = x.survey_id
        where y.area_id = sv.area_id and y.status <> 'rejected' and x.species = 'dog'
          and y.ended_at between now() - delay - interval '365 days' and now() - delay) dogs
    from surveys sv
    where sv.status <> 'rejected' and sv.ended_at between now() - delay - interval '365 days' and now() - delay and sv.area_id = any(ids)
    group by sv.area_id),
  e as (
    select area_id,
      count(*) filter (where kind = 'vaccinated')::int vacc,
      count(*) filter (where kind = 'neutered')::int neut
    from animal_events where area_id = any(ids) and occurred_at between now() - delay - interval '365 days' and now() - delay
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
