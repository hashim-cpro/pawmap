-- Tools for NGOs, municipal teams and officials (dashboards, planner,
-- exports, donor reports, public progress), open data, admin tools,
-- push dispatch wiring and demo data helpers.
set search_path = public, extensions;

-- Aggressive-dog complaints (sightings marked aggressive) become cases too,
-- routed to teams whose coverage accepts 'sighting' (usually municipal teams).
create or replace function urgency_for(t report_type, severe boolean) returns int
language sql immutable as $$
  select case t
    when 'rabies_suspect' then 100 when 'bite' then 90
    when 'injured' then case when severe then 80 else 50 end
    when 'working_animal' then case when severe then 75 else 45 end
    when 'cruelty' then 70 when 'litter' then 60 when 'sighting' then 40 when 'dead' then 30
    else 10 end
$$;

create or replace function reports_after_insert() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  dup reports;
  org uuid;
  cid uuid;
begin
  insert into contributions (user_id, report_id, role) values (new.reporter_id, new.id, 'reporter')
    on conflict do nothing;
  insert into case_events (report_id, kind, actor_id) values (new.id, 'reported', new.reporter_id);

  if not (is_actionable(new.type) or (new.type = 'sighting' and new.behaviour = 'aggressive')) then
    return new;
  end if;

  select r.* into dup from reports r
  where r.id <> new.id and r.type = new.type and r.species = new.species
    and r.status in ('open','confirmed','in_case') and r.merged_into is null
    and r.created_at > now() - interval '6 hours'
    and ST_DWithin(r.location::geography, new.location::geography, 150)
  order by r.created_at limit 1;

  if found then
    update reports set status = 'merged', merged_into = dup.id where id = new.id;
    insert into contributions (user_id, report_id, role) values (new.reporter_id, dup.id, 'confirmer')
      on conflict do nothing;
    insert into case_events (report_id, kind, actor_id, note)
      values (new.id, 'merged', new.reporter_id, 'Someone reported this animal too, so the reports were merged. You share the credit.');
    insert into case_events (report_id, kind, actor_id, note)
      values (dup.id, 'confirmed', new.reporter_id, 'Another person reported the same animal.');
    return new;
  end if;

  org := pick_org(new.location, new.type, '{}');
  insert into cases (report_id, org_id, urgency, routed_at, state)
    values (new.id, org, urgency_for(new.type, new.severe), case when org is null then null else now() end, 'open')
    returning id into cid;
  update reports set status = 'in_case' where id = new.id;
  if org is not null then
    insert into case_events (report_id, case_id, kind, org_id) values (new.id, cid, 'routed', org);
  end if;
  return new;
end $$;

-- Whoever creates an organisation becomes its admin (it stays pending until vetted).
create or replace function orgs_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into org_members (org_id, user_id, role) values (new.id, new.created_by, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger orgs_after_insert after insert on orgs for each row execute function orgs_after_insert();

create or replace function orgs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and coalesce(current_setting('pawmap.trusted', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.legal_partner := false; new.verified_by := null; new.verified_at := null;
      new.created_by := auth.uid();
    else
      new.status := old.status; new.legal_partner := old.legal_partner;
      new.verified_by := old.verified_by; new.verified_at := old.verified_at;
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.verified_by := auth.uid(); new.verified_at := now();
    perform audit('org_' || new.status, 'orgs', new.id::text, null);
  end if;
  return new;
end $$;
create trigger orgs_guard before insert or update on orgs for each row execute function orgs_guard();

create or replace function can_view_org(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or o in (select my_org_ids())
$$;

create or replace function org_area_ids(o uuid) returns bigint[]
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(array_agg(distinct a.id), '{}') from areas a join org_coverage c on c.org_id = o
  where ST_Intersects(a.geom, c.geom)
$$;

-- ================================================================ dashboard
-- The five numbers for an organisation's coverage, with a monthly series.
create or replace function org_dashboard(o uuid, months int default 6)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  ids bigint[];
  out jsonb;
begin
  if not can_view_org(o) then raise exception 'Not allowed' using errcode = '42501'; end if;
  ids := org_area_ids(o);
  with tot as (
    select sum(dogs_marked) m, sum(dogs_unmarked) u, sum(dogs_seen) seen, sum(survey_km) km,
      sum(vaccinated_logged) vacc, sum(neutered_logged) neut, sum(bites) bites, sum(rabies) rabies,
      sum(litters) litters, sum(cruelty) cruelty, sum(open_cases) open_cases
    from area_stats_for(ids, '0 seconds'::interval, '30 days'::interval)),
  resp as (
    select percentile_cont(0.5) within group (order by extract(epoch from accepted_at - created_at) / 3600.0) med,
      count(*) filter (where state = 'resolved')::numeric / nullif(count(*), 0) rate,
      count(*) n
    from cases where org_id = o and created_at > now() - interval '30 days'),
  m as (
    select generate_series(date_trunc('month', now()) - make_interval(months => months - 1),
                           date_trunc('month', now()), interval '1 month') mon),
  series as (
    select m.mon,
      (select count(*) from reports r where r.area_id = any(ids) and r.type = 'bite' and date_trunc('month', r.created_at) = m.mon) bites,
      (select count(*) from reports r where r.area_id = any(ids) and r.type = 'rabies_suspect' and date_trunc('month', r.created_at) = m.mon) rabies,
      (select count(*) from reports r where r.area_id = any(ids) and r.type = 'cruelty' and date_trunc('month', r.created_at) = m.mon) cruelty,
      (select count(*) from animal_events e where e.area_id = any(ids) and e.kind = 'vaccinated' and date_trunc('month', e.occurred_at) = m.mon) vaccinated,
      (select count(*) from animal_events e where e.area_id = any(ids) and e.kind = 'neutered' and date_trunc('month', e.occurred_at) = m.mon) neutered,
      (select count(*) from cases c where c.org_id = o and c.state = 'resolved' and date_trunc('month', c.resolved_at) = m.mon) resolved,
      (select round(percentile_cont(0.5) within group (order by extract(epoch from c.accepted_at - c.created_at) / 3600.0)::numeric, 1)
         from cases c where c.org_id = o and c.accepted_at is not null and date_trunc('month', c.created_at) = m.mon) median_accept_h,
      (select round(count(*) filter (where ob.marked = 'seen')::numeric
                     / nullif(count(*) filter (where ob.marked in ('seen','not_seen')), 0) * 100, 1)
         from survey_observations ob join surveys s on s.id = ob.survey_id
         where ob.area_id = any(ids) and s.status <> 'rejected' and ob.species = 'dog'
           and ob.observed_at < m.mon + interval '1 month' and ob.observed_at > m.mon - interval '11 months') coverage
    from m)
  select jsonb_build_object(
    'org', (select jsonb_build_object('id', id, 'name', name, 'kind', kind, 'status', status,
             'legal_partner', legal_partner, 'public_progress', public_progress) from orgs where id = o),
    'areas', coalesce(array_length(ids, 1), 0),
    'five', jsonb_build_object(
      'dogs_per_km', (select case when km >= 0.5 then round(seen / km, 1) end from tot),
      'coverage', (select case when m + u >= 10 then round(m::numeric / (m + u) * 100, 1) end from tot),
      'vaccinated_12m', (select vacc from tot), 'neutered_12m', (select neut from tot),
      'bites_30d', (select bites from tot), 'rabies_30d', (select rabies from tot),
      'median_accept_h', (select round(med::numeric, 1) from resp),
      'resolution_rate', (select round(rate * 100) from resp), 'cases_30d', (select n from resp),
      'cruelty_30d', (select cruelty from tot), 'litters_30d', (select litters from tot),
      'open_cases', (select open_cases from tot)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(mon, 'YYYY-MM'), 'bites', bites,
                'rabies', rabies, 'cruelty', cruelty, 'vaccinated', vaccinated, 'neutered', neutered,
                'resolved', resolved, 'median_accept_h', median_accept_h, 'coverage', coverage) order by mon), '[]'::jsonb)
               from series),
    'cruelty_handling', (select jsonb_build_object(
                'reported', count(*), 'accepted', count(*) filter (where c.accepted_at is not null),
                'resolved', count(*) filter (where c.state = 'resolved'))
              from reports r left join cases c on c.report_id = r.id
              where r.area_id = any(ids) and r.type = 'cruelty' and r.created_at > now() - interval '90 days')
  ) into out;
  return out;
end $$;

-- Where to work next: low coverage, litters, bites, nursing mothers.
create or replace function drive_planner(o uuid)
returns table (area_id bigint, name text, lng float8, lat float8, coverage numeric, dogs_per_km numeric,
  litters int, bites int, nursing int, last_survey_at timestamptz, score numeric, reason text)
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not can_view_org(o) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select a.id, a.name, ST_X(a.center), ST_Y(a.center), s.coverage, s.dogs_per_km,
    s.litters, s.bites, s.nursing, s.last_survey_at,
    round(greatest(70 - coalesce(s.coverage, 35), 0) + s.litters * 5 + s.bites * 3 + s.nursing * 2
      + case when s.last_survey_at is null then 5 else 0 end, 1) sc,
    concat_ws(', ',
      case when s.coverage is null then 'no coverage figure yet' when s.coverage < 70 then s.coverage || '% vaccinated' end,
      case when s.litters > 0 then s.litters || ' litter' || case when s.litters > 1 then 's' else '' end end,
      case when s.bites > 0 then s.bites || ' bite' || case when s.bites > 1 then 's' else '' end end,
      case when s.nursing > 0 then s.nursing || ' nursing mother' || case when s.nursing > 1 then 's' else '' end end)
  from areas a join area_stats_for(org_area_ids(o), '0 seconds'::interval, '90 days'::interval) s on s.area_id = a.id
  where s.reports > 0 or s.dogs_seen > 0 or s.coverage is not null
  order by sc desc
  limit 50;
end $$;

-- Monthly counts per area: the basis for CSV, GARC bulletin and DHIS2 exports.
create or replace function export_monthly_counts(o uuid, from_month date, to_month date)
returns table (month text, area_id bigint, area_name text, lat numeric, lng numeric, reports int, sightings int,
  injured int, bites int, rabies_suspect int, litters int, cruelty int, dead int,
  dogs_vaccinated int, dogs_neutered int, dogs_surveyed int, dogs_marked int, coverage numeric,
  cases_resolved int, animals_helped int)
language plpgsql stable security definer set search_path = public, extensions as $$
declare ids bigint[];
begin
  if not can_view_org(o) then raise exception 'Not allowed' using errcode = '42501'; end if;
  ids := org_area_ids(o);
  return query
  with m as (select generate_series(date_trunc('month', from_month), date_trunc('month', to_month), interval '1 month') mon),
  g as (select m.mon, a.id, a.name, a.center from m cross join areas a where a.id = any(ids)),
  r as (select date_trunc('month', created_at) mon, area_id,
          count(*)::int n,
          count(*) filter (where type = 'sighting')::int s,
          count(*) filter (where type in ('injured','working_animal'))::int inj,
          count(*) filter (where type = 'bite')::int b,
          count(*) filter (where type = 'rabies_suspect')::int rb,
          count(*) filter (where type = 'litter')::int l,
          count(*) filter (where type = 'cruelty')::int cr,
          count(*) filter (where type = 'dead')::int d
        from reports where area_id = any(ids) and status not in ('hidden','merged') group by 1, 2),
  e as (select date_trunc('month', occurred_at) mon, area_id,
          count(*) filter (where kind = 'vaccinated')::int v, count(*) filter (where kind = 'neutered')::int nt
        from animal_events where area_id = any(ids) group by 1, 2),
  s as (select date_trunc('month', ob.observed_at) mon, ob.area_id,
          count(*) filter (where ob.species = 'dog')::int seen,
          count(*) filter (where ob.species = 'dog' and ob.marked = 'seen')::int mk,
          count(*) filter (where ob.species = 'dog' and ob.marked in ('seen','not_seen'))::int known
        from survey_observations ob join surveys sv on sv.id = ob.survey_id
        where ob.area_id = any(ids) and sv.status <> 'rejected' group by 1, 2),
  c as (select date_trunc('month', c.resolved_at) mon, r.area_id,
          count(*)::int res, count(*) filter (where is_helped(c.outcome))::int helped
        from cases c join reports r on r.id = c.report_id
        where r.area_id = any(ids) and c.state = 'resolved' group by 1, 2)
  select to_char(g.mon, 'YYYY-MM'), g.id, g.name, round(ST_Y(g.center)::numeric, 4), round(ST_X(g.center)::numeric, 4),
    coalesce(r.n, 0), coalesce(r.s, 0), coalesce(r.inj, 0), coalesce(r.b, 0), coalesce(r.rb, 0), coalesce(r.l, 0),
    coalesce(r.cr, 0), coalesce(r.d, 0), coalesce(e.v, 0), coalesce(e.nt, 0), coalesce(s.seen, 0), coalesce(s.mk, 0),
    case when coalesce(s.known, 0) >= 10 then round(s.mk::numeric / s.known * 100, 1) end,
    coalesce(c.res, 0), coalesce(c.helped, 0)
  from g
  left join r on r.mon = g.mon and r.area_id = g.id
  left join e on e.mon = g.mon and e.area_id = g.id
  left join s on s.mon = g.mon and s.area_id = g.id
  left join c on c.mon = g.mon and c.area_id = g.id
  where coalesce(r.n, 0) + coalesce(e.v, 0) + coalesce(e.nt, 0) + coalesce(s.seen, 0) + coalesce(c.res, 0) > 0
  order by 1, 2;
end $$;

-- Monthly donor / impact report for an organisation.
create or replace function org_monthly_report(o uuid, month date)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  m0 timestamptz := date_trunc('month', month);
  m1 timestamptz := date_trunc('month', month) + interval '1 month';
  out jsonb;
begin
  if not can_view_org(o) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'org', (select jsonb_build_object('name', name, 'kind', kind, 'status', status) from orgs where id = o),
    'month', to_char(m0, 'FMMonth YYYY'),
    'cases_received', (select count(*) from cases where org_id = o and created_at >= m0 and created_at < m1),
    'cases_resolved', (select count(*) from cases where org_id = o and resolved_at >= m0 and resolved_at < m1),
    'animals_helped', (select count(*) from cases where org_id = o and resolved_at >= m0 and resolved_at < m1 and is_helped(outcome)),
    'outcomes', (select coalesce(jsonb_object_agg(outcome, n), '{}'::jsonb) from (
                   select outcome, count(*) n from cases where org_id = o and resolved_at >= m0 and resolved_at < m1
                   group by outcome) x),
    'median_accept_h', (select round(percentile_cont(0.5) within group (order by extract(epoch from accepted_at - created_at) / 3600.0)::numeric, 1)
                        from cases where org_id = o and accepted_at >= m0 and accepted_at < m1),
    'vaccinated', (select count(*) from animal_events where org_id = o and kind = 'vaccinated' and occurred_at >= m0 and occurred_at < m1),
    'neutered', (select count(*) from animal_events where org_id = o and kind = 'neutered' and occurred_at >= m0 and occurred_at < m1),
    'volunteer_hours', (select round(coalesce(sum(minutes), 0) / 60.0, 1) from volunteer_hours
                        where org_id = o and status = 'approved' and occurred_on >= m0::date and occurred_on < m1::date),
    'thanks', (select count(*) from thanks where from_org = o and created_at >= m0 and created_at < m1),
    'stories', (select coalesce(jsonb_agg(s), '[]'::jsonb) from (
                  select jsonb_build_object('code', r.receipt_code, 'type', r.type, 'species', r.species,
                    'place', r.place_label, 'outcome', c.outcome, 'note', c.outcome_note,
                    'photo', (select e.photo_path from case_events e where e.case_id = c.id and e.public_ok
                              and e.photo_path is not null order by e.created_at desc limit 1)) s
                  from cases c join reports r on r.id = c.report_id
                  where c.org_id = o and c.resolved_at >= m0 and c.resolved_at < m1 and is_helped(c.outcome)
                  order by c.resolved_at desc limit 6) x)
  ) into out;
  return out;
end $$;

-- Optional public progress page an organisation chooses to publish.
create or replace function public_progress(o uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  ids bigint[];
  out jsonb;
begin
  if not exists (select 1 from orgs where id = o and public_progress and status in ('verified','demo')) then
    return null;
  end if;
  ids := org_area_ids(o);
  select jsonb_build_object(
    'org', (select jsonb_build_object('name', name, 'kind', kind, 'demo', status = 'demo') from orgs where id = o),
    'coverage', case when sum(dogs_marked + dogs_unmarked) >= 10
      then round(sum(dogs_marked)::numeric / sum(dogs_marked + dogs_unmarked) * 100, 1) end,
    'areas_measured', count(*) filter (where coverage is not null),
    'areas_at_70', count(*) filter (where coverage >= 70),
    'vaccinated_12m', sum(vaccinated_logged), 'neutered_12m', sum(neutered_logged),
    'helped_30d', (select count(*) from cases where org_id = o and is_helped(outcome) and resolved_at > now() - interval '30 days'))
  into out
  from area_stats_for(ids, '24 hours'::interval);
  return out;
end $$;
grant execute on function public_progress(uuid) to anon, authenticated;

-- Open data (CC BY 4.0): area-by-month counts, small numbers suppressed,
-- centres rounded to about 1 km, no cruelty locations.
create or replace function open_data_monthly(since date default (now() - interval '12 months')::date)
returns table (month text, area_key text, lat numeric, lng numeric, country_code text, reports int, bites int,
  rabies_suspect int, litters int, dogs_surveyed int, coverage numeric, vaccinated int, neutered int, animals_helped int)
language sql stable security definer set search_path = public, extensions as $$
  with r as (
    select date_trunc('month', created_at) mon, area_id, count(*)::int n,
      count(*) filter (where type = 'bite')::int b, count(*) filter (where type = 'rabies_suspect')::int rb,
      count(*) filter (where type = 'litter')::int l
    from reports where status not in ('hidden','merged') and created_at >= since and created_at < now() - interval '24 hours'
    group by 1, 2),
  s as (
    select date_trunc('month', ob.observed_at) mon, ob.area_id, count(*)::int seen,
      count(*) filter (where ob.marked = 'seen')::int mk, count(*) filter (where ob.marked in ('seen','not_seen'))::int known
    from survey_observations ob join surveys sv on sv.id = ob.survey_id
    where sv.status <> 'rejected' and ob.species = 'dog' and ob.observed_at >= since group by 1, 2),
  e as (
    select date_trunc('month', occurred_at) mon, area_id,
      count(*) filter (where kind = 'vaccinated')::int v, count(*) filter (where kind = 'neutered')::int nt
    from animal_events where occurred_at >= since group by 1, 2),
  c as (
    select date_trunc('month', c.resolved_at) mon, r.area_id, count(*) filter (where is_helped(c.outcome))::int h
    from cases c join reports r on r.id = c.report_id where c.resolved_at >= since group by 1, 2),
  keys as (select mon, area_id from r union select mon, area_id from s union select mon, area_id from e union select mon, area_id from c)
  select to_char(k.mon, 'YYYY-MM'), a.key, round(ST_Y(a.center)::numeric, 2), round(ST_X(a.center)::numeric, 2), a.country_code,
    case when coalesce(r.n, 0) >= 3 then r.n end, case when coalesce(r.b, 0) >= 3 then r.b end,
    case when coalesce(r.rb, 0) >= 3 then r.rb end, case when coalesce(r.l, 0) >= 3 then r.l end,
    s.seen, case when coalesce(s.known, 0) >= 10 then round(s.mk::numeric / s.known * 100, 1) end,
    e.v, e.nt, c.h
  from keys k join areas a on a.id = k.area_id
  left join r on r.mon = k.mon and r.area_id = k.area_id
  left join s on s.mon = k.mon and s.area_id = k.area_id
  left join e on e.mon = k.mon and e.area_id = k.area_id
  left join c on c.mon = k.mon and c.area_id = k.area_id
  order by 1, 2
$$;
grant execute on function open_data_monthly(date) to anon, authenticated;

create or replace function list_public_orgs()
returns table (id uuid, name text, kind org_kind, status vetting_status, public_progress boolean)
language sql stable security definer set search_path = public as $$
  select id, name, kind, status, public_progress from orgs where status in ('verified','demo') order by name
$$;
grant execute on function list_public_orgs() to anon, authenticated;

-- ================================================================ admin
-- Bootstrap: the first signed-in (non-anonymous) person can claim admin while none exists.
create or replace function claim_first_admin() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_anonymous_user() then return false; end if;
  if exists (select 1 from profiles where is_admin) then return false; end if;
  perform set_config('pawmap.trusted', 'on', true);
  update profiles set is_admin = true, level = 'steward' where id = auth.uid();
  perform audit('claim_first_admin', 'profiles', auth.uid()::text, null);
  return true;
end $$;

create or replace function admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'pending_orgs', (select count(*) from orgs where status = 'pending'),
    'pending_places', (select count(*) from places where status = 'pending'),
    'pending_surveys', (select count(*) from surveys where status = 'submitted'),
    'reports_7d', (select count(*) from reports where created_at > now() - interval '7 days'),
    'people', (select count(*) from profiles),
    -- Health measures from the plan
    'loop_closure', (select round(count(*) filter (where exists (
                        select 1 from case_events e where e.report_id = r.id
                          and e.kind in ('accepted','outcome','no_responder','merged')
                          and e.created_at < r.created_at + interval '7 days'))::numeric / nullif(count(*), 0) * 100)
                     from reports r where (is_actionable(r.type) or r.behaviour = 'aggressive')
                       and r.created_at between now() - interval '90 days' and now() - interval '7 days'),
    'median_accept_h', (select round(percentile_cont(0.5) within group (order by extract(epoch from accepted_at - created_at) / 3600.0)::numeric, 1)
                        from cases where accepted_at > now() - interval '90 days'),
    'return_rate', (select round(count(*) filter (where n > 1)::numeric / nullif(count(*), 0) * 100) from (
                      select r.reporter_id, count(*) n from reports r
                      join (select reporter_id, min(created_at) first_at from reports group by 1) f using (reporter_id)
                      where f.first_at between now() - interval '150 days' and now() - interval '60 days'
                        and r.created_at <= f.first_at + interval '60 days'
                      group by r.reporter_id) x),
    'confirmed_share', (select round(count(*) filter (where status in ('confirmed','resolved'))::numeric / nullif(count(*), 0) * 100)
                        from reports where created_at > now() - interval '90 days'),
    'areas_with_coverage', (select count(*) from area_milestones) + (select count(distinct area_id) from surveys where status <> 'rejected'),
    'push_devices', (select count(*) from push_subscriptions)
  ) into out;
  return out;
end $$;

create or replace function admin_set_report_hidden(rid uuid, hide boolean, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update reports set status = case when hide then 'hidden'::report_status else 'open'::report_status end where id = rid;
  perform audit(case when hide then 'report_hidden' else 'report_unhidden' end, 'reports', rid::text, jsonb_build_object('reason', reason));
end $$;

create or replace function admin_set_level(u uuid, lvl volunteer_level)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_admin() or exists (select 1 from my_org_ids(array['admin']::org_role[]))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if lvl = 'steward' and not is_admin() and not exists (
       select 1 from org_members m where m.user_id = u and m.org_id in (select my_org_ids(array['admin']::org_role[]))) then
    raise exception 'Stewards are chosen by the partner they work with.';
  end if;
  perform set_config('pawmap.trusted', 'on', true);
  update profiles set level = lvl where id = u;
  perform audit('set_level', 'profiles', u::text, jsonb_build_object('level', lvl));
end $$;

create or replace function admin_find_user(email_q text)
returns table (id uuid, email text, display_name text, level volunteer_level, is_admin boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not (is_admin() or exists (select 1 from my_org_ids(array['admin']::org_role[]))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select p.id, u.email::text, p.display_name, p.level, p.is_admin
    from auth.users u join profiles p on p.id = u.id
    where u.email ilike email_q limit 5;
end $$;

-- Demo data around a point, clearly labelled. Only admins.
create or replace function admin_seed_demo(lng float8, lat float8)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  rescue uuid; team uuid; uni uuid;
  c geometry := ST_SetSRID(ST_Point(lng, lat), 4326);
  area geometry := ST_Multi(ST_Buffer(c::geography, 6000)::geometry);
begin
  if not is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  perform set_config('pawmap.trusted', 'on', true);
  insert into orgs (name, kind, status, about, legal_partner, public_progress, created_by)
    values ('Demo Rescue (sample)', 'rescuer', 'demo', 'A sample rescue team for trying PawMap. Not a real organisation.', true, true, auth.uid())
    returning id into rescue;
  insert into orgs (name, kind, status, about, created_by)
    values ('Demo City Animal Team (sample)', 'municipal', 'demo', 'A sample municipal team. Not a real organisation.', auth.uid())
    returning id into team;
  insert into orgs (name, kind, status, about, created_by)
    values ('Demo University Volunteers (sample)', 'university', 'demo', 'A sample student team. Not a real organisation.', auth.uid())
    returning id into uni;
  insert into org_coverage (org_id, name, geom, capacity) values (rescue, 'Demo area', area, 15);
  insert into org_coverage (org_id, name, geom, capacity, accepts)
    values (team, 'Demo area', area, 25, '{bite,rabies_suspect,sighting,dead,litter}');
  insert into org_members (org_id, user_id, role) values (rescue, auth.uid(), 'admin'), (team, auth.uid(), 'admin'), (uni, auth.uid(), 'admin')
    on conflict do nothing;
  insert into places (kind, name, address, phone, hours, location, status, notes) values
    ('vet_clinic', 'Demo Vet Clinic (sample)', 'Sample address', '+00 000 0000', 'Mon-Sat 9:00-18:00',
      ST_Project(c::geography, 900, radians(40))::geometry, 'demo', 'Sample data for testing. Not a real clinic.'),
    ('rabies_vaccine_centre', 'Demo Rabies Vaccine Centre (sample)', 'Sample address', '+00 000 0001', 'Open 24 hours',
      ST_Project(c::geography, 1800, radians(200))::geometry, 'demo', 'Sample data for testing. Not a real centre.'),
    ('shelter', 'Demo Animal Shelter (sample)', 'Sample address', '+00 000 0002', 'Daily 10:00-16:00',
      ST_Project(c::geography, 2600, radians(300))::geometry, 'demo', 'Sample data for testing. Not a real shelter.');
  perform audit('seed_demo', 'orgs', rescue::text, jsonb_build_object('lng', lng, 'lat', lat));
  return jsonb_build_object('rescue', rescue, 'team', team, 'university', uni);
end $$;

create or replace function admin_clear_demo()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  -- Soft removal: demo orgs and places are retired, never hard-deleted.
  perform set_config('pawmap.trusted', 'on', true);
  update cases set org_id = null where org_id in (select id from orgs where status = 'demo') and state <> 'resolved';
  update org_coverage set capacity = 0 where org_id in (select id from orgs where status = 'demo');
  update orgs set status = 'rejected', name = name || ' (retired)' where status = 'demo';
  update places set status = 'rejected' where status = 'demo';
  perform audit('clear_demo', 'orgs', null, null);
end $$;

-- ================================================================ push wiring
create or replace function get_push_config()
returns jsonb language sql stable security definer set search_path = public, vault as $$
  select jsonb_build_object(
    'vapid_public', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'),
    'vapid_private', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private'),
    'dispatch_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'),
    'resend_api_key', (select decrypted_secret from vault.decrypted_secrets where name = 'resend_api_key'))
$$;
revoke execute on function get_push_config() from public, anon, authenticated;

create or replace function vapid_public_key() returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'
$$;
grant execute on function vapid_public_key() to anon, authenticated;

-- Calls the dispatch Edge Function only when there is something to push.
create or replace function kick_dispatch() returns void
language plpgsql security definer set search_path = public, extensions, vault as $$
begin
  if exists (select 1 from notifications n join push_subscriptions s on s.user_id = n.user_id
             where n.pushed_at is null and n.push and not n.bundled and n.created_at > now() - interval '2 days') then
    perform net.http_post(
      url := 'https://tmrwuhppwnzeorgttbwj.supabase.co/functions/v1/dispatch',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-dispatch-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret')),
      body := '{}'::jsonb);
  end if;
end $$;
revoke execute on function kick_dispatch() from public, anon, authenticated;

-- Free projects pause after a week without API traffic; a daily request keeps it awake.
create or replace function keep_alive() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_get(url := 'https://tmrwuhppwnzeorgttbwj.supabase.co/rest/v1/badges?select=code&limit=1',
    headers := jsonb_build_object('apikey', 'sb_publishable_LLw6aBtocalgWGrTE5tC9A_4w8Ra4Tt'));
end $$;
revoke execute on function keep_alive() from public, anon, authenticated;

select cron.schedule('pawmap-dispatch', '* * * * *', 'select public.kick_dispatch()');
select cron.schedule('pawmap-keepalive', '0 6 * * *', 'select public.keep_alive()');

insert into country_settings (code, name, emergency_numbers, local_rules_md) values
  ('default', 'Everywhere', '[]',
   'Report from a safe distance. Never approach an aggressive animal, and never confront people who are harming animals. Local rules and emergency numbers are added by verified partners.')
on conflict do nothing;
