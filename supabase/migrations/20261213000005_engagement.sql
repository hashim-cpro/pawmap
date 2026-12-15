-- Notifications (tiers, caps, quiet hours), levels, badges, survey review,
-- leaderboards, escalation and re-engagement jobs.
set search_path = public, extensions;

-- ================================================================ notifications
create table notifications (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  tier smallint not null check (tier between 1 and 4),
  category text not null,
  title text not null,
  body text,
  link text,
  data jsonb,
  push boolean not null default true,       -- false = in-app only (e.g. sad news)
  bundled boolean not null default false,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz,
  emailed_at timestamptz
);
create index notifications_user_idx on notifications (user_id, created_at desc);
create index notifications_push_idx on notifications (pushed_at) where pushed_at is null and push;

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table notifications enable row level security;
alter table push_subscriptions enable row level security;
create policy notif_own on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_read on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_own on push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Insert a notification unless the person muted that category (safety alerts always go).
create or replace function notify(u uuid, tier int, category text, title text, body text,
  link text default null, push boolean default true, data jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if u is null then return; end if;
  if category <> 'safety' and exists (select 1 from profiles where id = u and category = any(muted_categories)) then
    return;
  end if;
  insert into notifications (user_id, tier, category, title, body, link, push, data)
  values (u, tier, category, title, body, link, push, data);
end $$;
revoke execute on function notify(uuid, int, text, text, text, text, boolean, jsonb) from public, anon, authenticated;

create or replace function type_label(t report_type, s species) returns text
language sql immutable as $$
  select case t
    when 'injured' then 'injured ' || replace(s::text, '_', ' or ')
    when 'bite' then replace(s::text, '_', ' or ') || ' bite'
    when 'rabies_suspect' then replace(s::text, '_', ' or ') || ' with possible rabies signs'
    when 'litter' then 'litter of ' || case s when 'dog' then 'puppies' when 'cat' then 'kittens' else 'young animals' end
    when 'dead' then 'dead ' || replace(s::text, '_', ' or ')
    when 'cruelty' then 'cruelty report'
    when 'working_animal' then 'working animal in distress'
    when 'lost_pet' then 'lost pet'
    when 'found_pet' then 'found pet'
    else replace(s::text, '_', ' or ') || ' sighting' end
$$;

create or replace function outcome_phrase(o case_outcome) returns text
language sql immutable as $$
  select case o
    when 'treated' then 'was treated and is recovering'
    when 'vaccinated' then 'was vaccinated'
    when 'neutered' then 'was neutered and vaccinated'
    when 'rehomed' then 'found a home'
    when 'reunited' then 'is back with its family'
    when 'released' then 'was treated and released, doing well'
    when 'not_found' then 'couldn''t be found at the spot. It may have moved'
    when 'died' then 'didn''t survive despite care'
    else 'was looked after' end
$$;

-- People to tell about a case: everyone who reported it (including merged reports).
create or replace function case_reporters(root uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct user_id from contributions where report_id = root and role = 'reporter'
  union
  select distinct reporter_id from reports where merged_into = root
$$;

create or replace function case_events_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r reports;
  root reports;
  org_name text;
  u uuid;
  outcome case_outcome;
  lbl text;
  link text;
  c cases;
begin
  select * into r from reports where id = new.report_id;
  select * into root from reports where id = coalesce(r.merged_into, r.id);
  select name into org_name from orgs where id = new.org_id;
  lbl := type_label(root.type, root.species);
  link := '/r/' || root.receipt_code;

  if new.kind = 'accepted' then
    for u in select case_reporters(root.id) loop
      perform notify(u, 1, 'case_update', coalesce(org_name, 'A responder') || ' is on it',
        'They accepted the ' || lbl || ' you reported.', link);
    end loop;

  elsif new.kind = 'outcome' then
    outcome := (new.data ->> 'outcome')::case_outcome;
    if is_helped(outcome) then
      for u in select case_reporters(root.id) union select user_id from contributions
               where report_id = root.id and role = 'confirmer' loop
        perform notify(u, 1, 'good_news', 'Good news',
          'The ' || lbl || ' you helped with ' || outcome_phrase(outcome) || '.', link);
      end loop;
    elsif outcome = 'died' then
      for u in select case_reporters(root.id) loop
        perform notify(u, 1, 'sad_news', 'We''re sorry',
          'Despite care from ' || coalesce(org_name, 'the responder') || ', the animal didn''t survive. '
          || 'Your quick report meant it wasn''t alone and got care. Thank you.', link, false);
      end loop;
    else
      for u in select case_reporters(root.id) loop
        perform notify(u, 2, 'case_update', 'Update on your report',
          'The ' || lbl || ' ' || outcome_phrase(outcome) || '. Thanks for reporting; it''s still recorded.', link);
      end loop;
    end if;

  elsif new.kind = 'update' then
    for u in select case_reporters(root.id) loop
      perform notify(u, 2, 'case_update', 'Update on your report',
        coalesce(org_name, 'The responder') || ' added an update about the ' || lbl || '.', link);
    end loop;

  elsif new.kind in ('routed','forwarded') and new.org_id is not null then
    select * into c from cases where id = new.case_id;
    for u in select m.user_id from org_members m
             where m.org_id = new.org_id and m.role in ('admin','responder') loop
      perform notify(u, case when c.urgency >= 50 then 1 else 2 end, 'new_case',
        'New case: ' || lbl,
        coalesce(root.place_label, 'In your area') || '. Can your team help?',
        '/org/cases/' || new.case_id, c.urgency >= 50);
    end loop;

  elsif new.kind = 'no_responder' then
    for u in select case_reporters(root.id) loop
      perform notify(u, 1, 'case_update', 'No rescuer near you yet',
        'Nobody is active near the ' || lbl || ' yet. Your report is logged and helps show where help is needed. '
        || 'Open it for clinics and numbers you can call.', link);
    end loop;

  elsif new.kind = 'escalated' then
    for u in select case_reporters(root.id) loop
      perform notify(u, 2, 'case_update', 'Still open',
        'The ' || lbl || ' you reported is still open, so we''ve passed it to more responders.', link);
    end loop;

  elsif new.kind = 'reported' and r.type = 'rabies_suspect' and r.merged_into is null then
    for u in select f.user_id from area_follows f
             where f.area_id = r.area_id and f.safety_alerts and f.user_id <> r.reporter_id loop
      perform notify(u, 1, 'safety', 'Safety alert near you',
        'An animal showing possible rabies signs was reported near ' || coalesce(r.place_label, 'an area you follow')
        || '. Keep children away and don''t approach it. If anyone is bitten, wash the wound for 15 minutes and get vaccinated today.',
        '/bitten');
    end loop;
  end if;
  return new;
end $$;
create trigger case_events_notify after insert on case_events for each row execute function case_events_notify();

create or replace function thanks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  org_name text;
  code text;
begin
  select name into org_name from orgs where id = new.from_org;
  select receipt_code into code from reports where id = new.report_id;
  perform notify(new.to_user, 1, 'thanks',
    coalesce(org_name, 'Someone') || ' said thank you',
    new.message, '/r/' || code);
  return new;
end $$;
create trigger thanks_notify after insert on thanks for each row execute function thanks_notify();

-- Push timing rules: quiet hours, pauses, and caps for non-urgent pushes
-- (at most 1 a day and 3 a week; safety and tier 1 always allowed outside quiet hours).
create or replace function can_push_now(n notifications) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  p profiles;
  local_t time;
  quiet boolean;
begin
  select * into p from profiles where id = n.user_id;
  if p.paused_until is not null and p.paused_until > now() and n.category <> 'safety' then return false; end if;
  local_t := (now() at time zone coalesce(p.timezone, 'UTC'))::time;
  quiet := case when p.quiet_start > p.quiet_end
             then local_t >= p.quiet_start or local_t < p.quiet_end
             else local_t >= p.quiet_start and local_t < p.quiet_end end;
  if quiet and n.category not in ('safety') then return false; end if;
  if n.tier = 1 then return true; end if;
  if (select count(*) from notifications x where x.user_id = n.user_id and x.tier > 1
        and x.pushed_at > now() - interval '1 day') >= 1 then return false; end if;
  if (select count(*) from notifications x where x.user_id = n.user_id and x.tier > 1
        and x.pushed_at > now() - interval '7 days') >= 3 then return false; end if;
  return true;
end $$;

-- Used by the dispatch Edge Function (service role only). Claims what can be
-- pushed now and returns one row per device.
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

create or replace function drop_push_subscription(ep text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = ep
$$;
revoke execute on function drop_push_subscription(text) from public, anon, authenticated;

-- Tier 2: one daily bundle at about 6 pm local time, only when there's something.
create or replace function build_daily_bundles() returns int
language plpgsql security definer set search_path = public as $$
declare
  rec record;
  made int := 0;
begin
  for rec in
    select n.user_id, count(*) cnt, array_agg(n.id) ids
    from notifications n join profiles p on p.id = n.user_id
    where n.tier = 2 and not n.bundled and n.category <> 'bundle' and n.read_at is null
      and n.created_at > now() - interval '1 day'
      and extract(hour from now() at time zone p.timezone) = 18
    group by n.user_id
  loop
    update notifications set bundled = true where id = any(rec.ids);
    perform notify(rec.user_id, 2, 'bundle',
      rec.cnt || case when rec.cnt = 1 then ' update' else ' updates' end || ' on your reports',
      'Open PawMap to see what changed.', '/inbox');
    made := made + 1;
  end loop;
  return made;
end $$;

-- Tier 3: "Your patch this week" for followed areas. Skipped when nothing happened.
create or replace function build_weekly_digests() returns int
language plpgsql security definer set search_path = public as $$
declare
  p record;
  ids bigint[];
  helped int; vacc int; surveyed int; cov numeric; open_n int;
  made int := 0;
  body text;
begin
  for p in
    select pr.* from profiles pr
    where extract(dow from now() at time zone pr.timezone) = pr.weekly_digest_dow
      and extract(hour from now() at time zone pr.timezone) = 15
      and (pr.paused_until is null or pr.paused_until < now())
      and not exists (select 1 from notifications n where n.user_id = pr.id and n.category = 'digest_weekly'
                      and n.created_at > now() - interval '6 days')
      and exists (select 1 from area_follows f where f.user_id = pr.id)
  loop
    select array_agg(area_id) into ids from area_follows where user_id = p.id;
    select count(*) into helped from cases c join reports r on r.id = c.report_id
      where r.area_id = any(ids) and is_helped(c.outcome) and c.resolved_at > now() - interval '7 days';
    select count(*) into vacc from animal_events
      where area_id = any(ids) and kind in ('vaccinated','neutered') and occurred_at > now() - interval '7 days';
    select count(*) into surveyed from surveys where area_id = any(ids) and status <> 'rejected' and ended_at > now() - interval '7 days';
    select count(*) into open_n from cases c join reports r on r.id = c.report_id
      where r.area_id = any(ids) and c.state in ('open','accepted','no_responder');
    if helped + vacc + surveyed = 0 then continue; end if;
    select round(sum(dogs_marked)::numeric / nullif(sum(dogs_marked + dogs_unmarked), 0) * 100) into cov
      from area_stats_for(ids, '0 seconds'::interval);
    body := concat_ws(' · ',
      case when vacc > 0 then vacc || ' vaccinated or neutered nearby' end,
      case when helped > 0 then helped || case when helped = 1 then ' animal' else ' animals' end || ' helped' end,
      case when surveyed > 0 then surveyed || ' survey walk' || case when surveyed > 1 then 's' else '' end end,
      case when cov is not null then 'coverage ' || cov || '% (target 70%)' end,
      case when open_n > 0 then open_n || ' open' end);
    perform notify(p.id, 3, 'digest_weekly', 'Your patch this week', body, '/me/areas');
    made := made + 1;
  end loop;
  return made;
end $$;

-- ================================================================ levels
create or replace function refresh_level(u uuid) returns volunteer_level
language plpgsql security definer set search_path = public as $$
declare
  cur volunteer_level;
  best volunteer_level := 'spotter';
  good int; bad int;
begin
  select level into cur from profiles where id = u;
  if exists (select 1 from patches pt where pt.guardian_id = u and pt.created_at < now() - interval '30 days'
             and exists (select 1 from animals a where a.patch_id = pt.id)) then
    best := 'guardian';
  end if;
  if exists (select 1 from profiles where id = u and survey_trained_at is not null)
     and exists (select 1 from surveys where walker_id = u and status = 'approved') then
    best := 'surveyor';
  end if;
  select count(*) filter (where status in ('confirmed','resolved')),
         count(*) filter (where status = 'hidden')
    into good, bad from reports where reporter_id = u;
  if good >= 10 and bad * 10 <= good
     and (select count(*) from confirmations where user_id = u) >= 5 then
    best := 'verifier';
  end if;
  if cur = 'steward' then best := 'steward'; end if;
  if level_rank(best) > level_rank(cur) then
    perform set_config('pawmap.trusted', 'on', true);
    update profiles set level = best where id = u;
    perform set_config('pawmap.trusted', '', true);
    perform notify(u, 2, 'milestone', 'You''re now a ' || initcap(best::text),
      case best
        when 'guardian' then 'Thanks for looking after your patch. Dog profiles and a direct line to NGOs are unlocked.'
        when 'surveyor' then 'Your survey walks now count toward your area''s numbers, and your hours are logged.'
        when 'verifier' then 'Your reports have been reliable. You can now confirm or reject others'' reports.'
        else 'Thank you.' end, '/me');
    return best;
  end if;
  return cur;
end $$;
revoke execute on function refresh_level(uuid) from public, anon, authenticated;

create or replace function refresh_my_level() returns volunteer_level
language sql security definer set search_path = public as $$
  select refresh_level(auth.uid())
$$;

create or replace function complete_survey_training(score int)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_anonymous_user() then raise exception 'Create a free account first.'; end if;
  if score < 4 then return false; end if;
  perform set_config('pawmap.trusted', 'on', true);
  update profiles set survey_trained_at = coalesce(survey_trained_at, now()) where id = auth.uid();
  perform set_config('pawmap.trusted', '', true);
  return true;
end $$;

-- ================================================================ badges and milestones
create table area_milestones (
  area_id bigint not null references areas(id) on delete cascade,
  code text not null,
  reached_at timestamptz not null default now(),
  primary key (area_id, code)
);
alter table area_milestones enable row level security;
create policy milestones_read on area_milestones for select using (true);

create or replace function case_events_badges() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  root reports;
  o case_outcome;
  u uuid;
begin
  if new.kind <> 'outcome' then return new; end if;
  o := (new.data ->> 'outcome')::case_outcome;
  select * into root from reports where id = new.report_id;
  if is_helped(o) then
    for u in select case_reporters(root.id) loop
      if award_badge(u, 'first_rescue', root.id) then
        perform notify(u, 2, 'milestone', 'Badge: First Rescue', 'An animal you reported got help.', '/me');
      end if;
      if root.type = 'litter' and o = 'neutered' then
        perform award_badge(u, 'litter_finder', root.id);
      end if;
      perform refresh_level(u);
    end loop;
  end if;
  return new;
end $$;
create trigger case_events_badges after insert on case_events for each row execute function case_events_badges();

create or replace function check_area_70(aid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  cov numeric;
  u uuid;
  nm text;
begin
  select coverage into cov from area_stats_for(array[aid], '0 seconds'::interval);
  if cov is null or cov < 70 then return; end if;
  insert into area_milestones (area_id, code) values (aid, 'club_70') on conflict do nothing;
  if not found then return; end if;
  select coalesce(name, 'An area you follow') into nm from areas where id = aid;
  for u in select distinct walker_id from surveys where area_id = aid and status <> 'rejected' loop
    perform award_badge(u, 'club_70', null);
  end loop;
  for u in select distinct walker_id from surveys where area_id = aid and status <> 'rejected'
           union select user_id from area_follows where area_id = aid loop
    perform notify(u, 2, 'milestone', nm || ' reached 70%!',
      'Enough dogs here are vaccinated to stop rabies spreading. You helped measure it.', '/area/' || aid);
  end loop;
end $$;

-- Verifiers, stewards, org admins or admins review a walk (never their own).
create or replace function review_survey(sid uuid, approve boolean, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  s surveys;
  mins int;
  marked_n int;
  seasons int;
begin
  select * into s from surveys where id = sid for update;
  if not found then raise exception 'Survey not found'; end if;
  if s.walker_id = auth.uid() then raise exception 'You can''t review your own walk.'; end if;
  if not (my_level_at_least('verifier') or exists (select 1 from my_org_ids(array['admin']::org_role[]))) then
    raise exception 'Only Verifiers, Stewards and partner admins can review walks.' using errcode = '42501';
  end if;
  update surveys set status = case when approve then 'approved' else 'rejected' end,
    mentor_id = auth.uid(), mentor_note = note, checked_at = now() where id = sid;
  if approve then
    mins := least(greatest(extract(epoch from s.ended_at - s.started_at) / 60, 1), 240)::int;
    insert into volunteer_hours (user_id, kind, minutes, ref_id, status, approved_by, occurred_on)
      values (s.walker_id, 'survey', mins, s.id, 'approved', auth.uid(), s.ended_at::date);
    perform refresh_level(s.walker_id);
    select count(*) into marked_n from survey_observations o join surveys v on v.id = o.survey_id
      where v.walker_id = s.walker_id and v.status = 'approved' and o.marked in ('seen','not_seen');
    if marked_n >= 20 then perform award_badge(s.walker_id, 'mark_reader', null); end if;
    if s.route_id is not null then
      select count(distinct date_trunc('quarter', ended_at)) into seasons from surveys
        where walker_id = s.walker_id and route_id = s.route_id and status = 'approved';
      if seasons >= 4 then perform award_badge(s.walker_id, 'route_keeper', s.route_id); end if;
    end if;
    perform notify(s.walker_id, 2, 'milestone', 'Your survey walk was approved',
      'It now counts toward the area''s numbers, and ' || mins || ' minutes were added to your hours.', '/me');
    if s.area_id is not null then perform check_area_70(s.area_id); end if;
  else
    perform notify(s.walker_id, 2, 'milestone', 'Feedback on your survey walk',
      coalesce(note, 'A reviewer couldn''t approve this walk. Check the guide and try again; it gets easier.'), '/survey/learn');
  end if;
end $$;

create or replace function surveys_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.area_id is not null then perform check_area_70(new.area_id); end if;
  return new;
end $$;
create trigger surveys_after_insert after insert on surveys for each row execute function surveys_after_insert();

-- Burnout care: the app records when someone opens a hard case.
create or replace function note_hard_case() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform set_config('pawmap.trusted', 'on', true);
  update profiles set hard_cases_seen_week = hard_cases_seen_week + 1 where id = auth.uid()
    returning hard_cases_seen_week into n;
  perform set_config('pawmap.trusted', '', true);
  return coalesce(n, 0);
end $$;

-- ================================================================ leaderboards
-- Seasonal (monthly), opt-in, verified-only. Never counts injury, bite or
-- cruelty reports: we don't reward finding suffering.
create or replace function contributor_scores(since timestamptz)
returns table (user_id uuid, score numeric, sightings int, km numeric, resolved int, invites int)
language sql stable security definer set search_path = public as $$
  with s as (
    select reporter_id u, count(*)::int n from reports
    where type = 'sighting' and status in ('confirmed','resolved') and created_at >= since group by 1),
  k as (
    select walker_id u, sum(length_m) / 1000.0 km from surveys
    where status = 'approved' and ended_at >= since group by 1),
  r as (
    select assignee_id u, count(*)::int n from cases where state = 'resolved' and resolved_at >= since group by 1),
  i as (
    select invited_by u, count(*)::int n from profiles where invited_by is not null and created_at >= since
      and exists (select 1 from reports x where x.reporter_id = profiles.id and x.status in ('confirmed','resolved','in_case'))
    group by 1),
  ids as (select u from s union select u from k union select u from r union select u from i)
  select ids.u, coalesce(s.n, 0) + round(coalesce(k.km, 0) * 3, 1) + coalesce(r.n, 0) * 3 + coalesce(i.n, 0) * 2,
    coalesce(s.n, 0), round(coalesce(k.km, 0), 1), coalesce(r.n, 0), coalesce(i.n, 0)
  from ids left join s on s.u = ids.u left join k on k.u = ids.u left join r on r.u = ids.u left join i on i.u = ids.u
  where ids.u is not null
$$;
revoke execute on function contributor_scores(timestamptz) from public, anon, authenticated;

create or replace function get_leaderboards(lng float8 default null, lat float8 default null)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  since timestamptz := date_trunc('month', now());
  me_rank int;
  out jsonb;
  near_ids bigint[];
begin
  if lng is not null then
    select array_agg(id) into near_ids from areas
      where ST_DWithin(center::geography, ST_SetSRID(ST_Point(lng, lat), 4326)::geography, 50000);
  end if;

  with scored as (
    select cs.*, p.public_name, p.leaderboard_opt_in,
      rank() over (order by cs.score desc) rk
    from contributor_scores(since) cs join profiles p on p.id = cs.user_id
    where p.leaderboard_opt_in or p.id = auth.uid()),
  mine as (select rk from scored where user_id = auth.uid())
  select jsonb_build_object(
    'season', to_char(since, 'FMMonth YYYY'),
    'me', (select jsonb_build_object('rank', rk, 'score', score, 'opted_in', leaderboard_opt_in)
           from scored where user_id = auth.uid()),
    'nearby', (select coalesce(jsonb_agg(jsonb_build_object(
                 'rank', rk, 'name', coalesce(public_name, 'Volunteer'), 'score', score, 'is_me', user_id = auth.uid(),
                 'sightings', sightings, 'km', km, 'resolved', resolved, 'invites', invites) order by rk), '[]'::jsonb)
               from scored
               where (leaderboard_opt_in or user_id = auth.uid())
                 and ((select rk from mine) is null and rk <= 10
                      or rk between (select rk from mine) - 5 and (select rk from mine) + 5)),
    'teams', (select coalesce(jsonb_agg(t order by (t->>'score')::numeric desc), '[]'::jsonb) from (
                select jsonb_build_object('name', o.name, 'kind', o.kind, 'demo', o.status = 'demo',
                  'members', count(distinct m.user_id), 'score', coalesce(sum(cs.score), 0)) t
                from orgs o join org_members m on m.org_id = o.id
                left join contributor_scores(since) cs on cs.user_id = m.user_id
                where o.status in ('verified','demo')
                group by o.id having coalesce(sum(cs.score), 0) > 0
                order by coalesce(sum(cs.score), 0) desc limit 10) x),
    'areas', (select coalesce(jsonb_agg(a order by (a->>'gain')::numeric desc), '[]'::jsonb) from (
                select jsonb_build_object('area_id', now_s.area_id, 'name', ar.name,
                  'coverage', now_s.coverage, 'gain', now_s.coverage - prev.coverage) a
                from areas ar
                join area_stats_for(coalesce(near_ids, array(select area_id from surveys where ended_at > now() - interval '365 days')),
                                    '0 seconds'::interval) now_s on now_s.area_id = ar.id
                join area_stats_for(coalesce(near_ids, array(select area_id from surveys where ended_at > now() - interval '365 days')),
                                    '30 days'::interval) prev on prev.area_id = ar.id
                where now_s.coverage is not null and prev.coverage is not null and now_s.coverage > prev.coverage
                order by now_s.coverage - prev.coverage desc limit 10) y)
  ) into out;
  return out;
end $$;
grant execute on function get_leaderboards(float8, float8) to authenticated;

-- ================================================================ scheduled jobs
-- Cases nobody accepted in time move on; honest messages when nobody is near.
create or replace function escalate_cases() returns int
language plpgsql security definer set search_path = public, extensions as $$
declare
  c record;
  nxt uuid;
  n int := 0;
begin
  for c in
    select x.*, r.location, r.type, coalesce((select min(oc.response_hours) from org_coverage oc
           where oc.org_id = x.org_id and ST_Covers(oc.geom, r.location)), 2) hrs
    from cases x join reports r on r.id = x.report_id
    where x.state in ('open','forwarded') and x.org_id is not null
  loop
    if c.routed_at < now() - make_interval(hours => c.hrs) then
      nxt := pick_org(c.location, c.type, c.tried_orgs || c.org_id);
      update cases set tried_orgs = tried_orgs || c.org_id, org_id = nxt, routed_at = now(),
        state = case when nxt is null then 'no_responder' else 'forwarded' end where id = c.id;
      if nxt is null then
        insert into case_events (report_id, case_id, kind) values (c.report_id, c.id, 'no_responder');
      else
        insert into case_events (report_id, case_id, kind, org_id, note)
          values (c.report_id, c.id, 'forwarded', nxt, 'Passed on because the first team was busy.');
      end if;
      n := n + 1;
    end if;
  end loop;

  -- Nobody covers the area: tell the reporter within 2 hours.
  for c in select x.* from cases x where x.state = 'open' and x.org_id is null and x.created_at < now() - interval '2 hours' loop
    update cases set state = 'no_responder' where id = c.id;
    insert into case_events (report_id, case_id, kind) values (c.report_id, c.id, 'no_responder');
    n := n + 1;
  end loop;

  -- Still open after 48 hours: say so and widen the search.
  for c in select x.* from cases x where x.state in ('open','accepted','forwarded','no_responder')
             and x.created_at < now() - interval '48 hours'
             and not exists (select 1 from case_events e where e.case_id = x.id and e.kind = 'escalated') loop
    insert into case_events (report_id, case_id, kind) values (c.report_id, c.id, 'escalated');
    n := n + 1;
  end loop;
  return n;
end $$;

-- A few gentle messages, only with real news, then stop (engagement plan A5).
create or replace function reengage() returns int
language plpgsql security definer set search_path = public as $$
declare
  p record;
  n int := 0;
begin
  for p in
    select pr.id, fr.receipt_code, fr.created_at, fr.area_id,
      (select count(*) from case_events e where e.report_id = fr.id and e.kind in ('accepted','outcome','update')) progressed
    from profiles pr
    join lateral (select * from reports r where r.reporter_id = pr.id order by created_at limit 1) fr on true
    where fr.created_at::date in ((now() - interval '14 days')::date, (now() - interval '30 days')::date)
      and not exists (select 1 from reports r2 where r2.reporter_id = pr.id and r2.created_at > now() - interval '13 days')
      and not exists (select 1 from notifications x where x.user_id = pr.id and x.category = 'reengage'
                      and x.created_at > now() - interval '10 days')
  loop
    if p.created_at::date = (now() - interval '14 days')::date and p.progressed > 0 then
      perform notify(p.id, 2, 'reengage', 'What happened after your first report',
        'Your report made a difference. See its story.', '/r/' || p.receipt_code);
      n := n + 1;
    elsif p.created_at::date = (now() - interval '30 days')::date
          and (select coverage from area_stats_for(array[p.area_id], '0 seconds'::interval)) is not null then
      perform notify(p.id, 2, 'reengage', 'Your area has a vaccination figure now',
        'See how far it is from the 70% that stops rabies.', '/area/' || p.area_id);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function nightly_maintenance() returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select distinct reporter_id from reports where created_at > now() - interval '2 days'
           union select guardian_id from patches where created_at between now() - interval '31 days' and now() - interval '30 days' loop
    perform refresh_level(u);
  end loop;
  -- Trusted Eye: confirmations that matched the final result.
  for u in select c.user_id from confirmations c join reports r on r.id = c.report_id
           where c.verdict = 'confirm' and r.status in ('confirmed','resolved','in_case')
           group by c.user_id having count(*) >= 20 loop
    perform award_badge(u, 'trusted_eye', null);
  end loop;
  if extract(dow from now()) = 1 then
    perform set_config('pawmap.trusted', 'on', true);
    update profiles set hard_cases_seen_week = 0 where hard_cases_seen_week > 0;
  end if;
  delete from notifications where created_at < now() - interval '180 days';
end $$;

revoke execute on function escalate_cases() from public, anon, authenticated;
revoke execute on function reengage() from public, anon, authenticated;
revoke execute on function nightly_maintenance() from public, anon, authenticated;
revoke execute on function build_daily_bundles() from public, anon, authenticated;
revoke execute on function build_weekly_digests() from public, anon, authenticated;
revoke execute on function check_area_70(bigint) from public, anon, authenticated;
revoke execute on function can_push_now(notifications) from public, anon, authenticated;

select cron.schedule('pawmap-escalate', '*/10 * * * *', 'select public.escalate_cases()');
select cron.schedule('pawmap-bundles', '2 * * * *', 'select public.build_daily_bundles()');
select cron.schedule('pawmap-digests', '5 * * * *', 'select public.build_weekly_digests()');
select cron.schedule('pawmap-reengage', '30 9 * * *', 'select public.reengage()');
select cron.schedule('pawmap-nightly', '15 2 * * *', 'select public.nightly_maintenance()');
