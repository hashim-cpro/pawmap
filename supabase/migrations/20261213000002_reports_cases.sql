-- Reports, photos, confirmations, cases, the case timeline (impact receipt),
-- contributions (credit) and thank-yous. Includes routing and duplicate merge.
set search_path = public, extensions;

create table reports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,                       -- set by the offline outbox, makes retries safe
  reporter_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  type report_type not null,
  species species not null default 'dog',
  count int not null default 1 check (count between 1 and 200),
  mark mark_status not null default 'unsure',
  age age_group not null default 'unknown',
  behaviour behaviour,
  severe boolean not null default false,
  note text check (char_length(note) <= 600),
  place_label text check (char_length(place_label) <= 120),   -- coarse: suburb, city
  country_code text,
  location geometry(Point, 4326) not null,
  accuracy_m int,
  area_id bigint references areas(id),
  status report_status not null default 'open',
  is_anonymous boolean not null default false,
  allow_contact boolean not null default false,
  merged_into uuid references reports(id),
  receipt_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index reports_location_idx on reports using gist (location);
create index reports_area_idx on reports (area_id, created_at);
create index reports_reporter_idx on reports (reporter_id, created_at desc);

create table report_media (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references reports(id) on delete cascade,
  path text not null unique,
  graphic boolean not null default false,
  public_ok boolean not null default false,
  uploaded_by uuid not null default auth.uid() references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table confirmations (
  report_id uuid not null references reports(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  verdict text not null check (verdict in ('confirm','reject','duplicate')),
  by_verifier boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

create table cases (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references reports(id) on delete cascade,
  org_id uuid references orgs(id),
  assignee_id uuid references profiles(id),
  state case_state not null default 'open',
  outcome case_outcome,
  outcome_note text check (char_length(outcome_note) <= 600),
  urgency int not null default 1,
  tried_orgs uuid[] not null default '{}',
  routed_at timestamptz,
  accepted_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index cases_org_state_idx on cases (org_id, state);

create table case_events (
  id bigserial primary key,
  report_id uuid not null references reports(id) on delete cascade,
  case_id uuid references cases(id) on delete cascade,
  kind text not null check (kind in (
    'reported','confirmed','merged','routed','accepted','declined','forwarded','escalated',
    'no_responder','update','outcome','thanks','follow_up')),
  actor_id uuid references profiles(id),
  org_id uuid references orgs(id),
  note text check (char_length(note) <= 600),
  photo_path text,
  public_ok boolean not null default true,     -- notes visible on the public receipt
  data jsonb,
  created_at timestamptz not null default now()
);
create index case_events_report_idx on case_events (report_id, created_at);

create table contributions (
  user_id uuid not null references profiles(id) on delete cascade,
  report_id uuid not null references reports(id) on delete cascade,
  role text not null check (role in ('reporter','confirmer','responder','guardian','surveyor','inviter')),
  created_at timestamptz not null default now(),
  primary key (user_id, report_id, role)
);

create table thanks (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id) on delete cascade,
  from_user uuid not null references profiles(id) on delete cascade default auth.uid(),
  from_org uuid references orgs(id),
  to_user uuid not null references profiles(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 280),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers
create or replace function urgency_for(t report_type, severe boolean) returns int
language sql immutable as $$
  select case t
    when 'rabies_suspect' then 100 when 'bite' then 90
    when 'injured' then case when severe then 80 else 50 end
    when 'working_animal' then case when severe then 75 else 45 end
    when 'cruelty' then 70 when 'litter' then 60 when 'dead' then 30
    else 10 end
$$;

create or replace function is_actionable(t report_type) returns boolean
language sql immutable as $$
  select t in ('injured','bite','rabies_suspect','litter','dead','cruelty','working_animal')
$$;

-- Outcomes that count as "an animal helped" (engagement plan A2).
create or replace function is_helped(o case_outcome) returns boolean
language sql immutable as $$
  select o in ('treated','vaccinated','neutered','rehomed','reunited','released')
$$;

-- Can the current user see this report's exact data?
create or replace function can_see_report(r reports) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select r.reporter_id = auth.uid()
      or is_admin()
      or exists (select 1 from cases c where c.report_id = r.id and c.org_id in (select my_org_ids()))
      or (in_my_coverage(r.location)
          and (r.type <> 'cruelty' or exists (
                select 1 from orgs o where o.id in (select my_org_ids()) and o.legal_partner)))
$$;

-- Pick the active org with spare capacity whose coverage contains the point.
create or replace function pick_org(p geometry, t report_type, exclude uuid[]) returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select c.org_id
  from org_coverage c join orgs o on o.id = c.org_id
  where o.status in ('verified','demo')
    and ST_Covers(c.geom, p)
    and t = any(c.accepts)
    and not (c.org_id = any(exclude))
    and (t <> 'cruelty' or o.legal_partner or o.kind in ('ngo','municipal'))
    and (select count(*) from cases x where x.org_id = c.org_id and x.state in ('open','accepted')) < c.capacity
  order by (select count(*) from cases x where x.org_id = c.org_id and x.state in ('open','accepted'))::float
           / greatest(c.capacity, 1), random()
  limit 1
$$;

-- ---------------------------------------------------------------- triggers
create or replace function reports_before_insert() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  recent int;
begin
  new.reporter_id := coalesce(auth.uid(), new.reporter_id);
  new.status := 'open';
  new.merged_into := null;
  select count(*) into recent from reports
    where reporter_id = new.reporter_id and created_at > now() - interval '1 hour';
  if recent >= 20 then
    raise exception 'Too many reports in the last hour. Please try again later.' using errcode = 'P0001';
  end if;
  if new.observed_at > now() + interval '5 minutes' or new.observed_at < now() - interval '30 days' then
    new.observed_at := now();
  end if;
  new.area_id := area_for_point(new.location, new.place_label, new.country_code);
  return new;
end $$;
create trigger reports_before_insert before insert on reports
  for each row execute function reports_before_insert();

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

  if not is_actionable(new.type) then
    return new;
  end if;

  -- Same kind of report, same species, within 150 m and 6 hours: merge and share credit.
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
create trigger reports_after_insert after insert on reports
  for each row execute function reports_after_insert();

-- Confirmations: two people, or one verifier, confirm a report.
create or replace function confirmations_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n int;
  v boolean;
begin
  if new.verdict = 'confirm' then
    insert into contributions (user_id, report_id, role) values (new.user_id, new.report_id, 'confirmer')
      on conflict do nothing;
    select count(*), bool_or(by_verifier) into n, v from confirmations
      where report_id = new.report_id and verdict = 'confirm';
    if n >= 2 or v then
      update reports set status = 'confirmed' where id = new.report_id and status = 'open';
    end if;
    insert into case_events (report_id, kind, actor_id, data)
      values (new.report_id, 'confirmed', new.user_id, jsonb_build_object('count', n));
  elsif new.verdict = 'reject' and new.by_verifier then
    update reports set status = 'hidden' where id = new.report_id and status = 'open';
  end if;
  return new;
end $$;
create trigger confirmations_after_insert after insert on confirmations
  for each row execute function confirmations_after_insert();

-- ---------------------------------------------------------------- RLS
alter table reports enable row level security;
alter table report_media enable row level security;
alter table confirmations enable row level security;
alter table cases enable row level security;
alter table case_events enable row level security;
alter table contributions enable row level security;
alter table thanks enable row level security;

create policy reports_select on reports for select to authenticated using (can_see_report(reports));
create policy reports_insert on reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_admin_update on reports for update to authenticated using (is_admin()) with check (is_admin());

create policy media_select on report_media for select using (
  public_ok or exists (select 1 from reports r where r.id = report_id and can_see_report(r)));
create policy media_insert on report_media for insert to authenticated with check (
  uploaded_by = auth.uid() and exists (
    select 1 from reports r where r.id = report_id and (r.reporter_id = auth.uid() or can_see_report(r))));
create policy media_update on report_media for update to authenticated using (
  exists (select 1 from cases c where c.report_id = report_media.report_id and c.org_id in (select my_org_ids()))
  or is_admin());

create policy confirmations_own on confirmations for select to authenticated using (user_id = auth.uid() or is_admin());

create policy cases_select on cases for select to authenticated using (
  org_id in (select my_org_ids()) or is_admin()
  or exists (select 1 from reports r where r.id = report_id and r.reporter_id = auth.uid())
  or (org_id is null and exists (select 1 from reports r where r.id = report_id and in_my_coverage(r.location))));

create policy events_select on case_events for select to authenticated using (
  exists (select 1 from reports r where r.id = report_id and can_see_report(r)));

create policy contributions_own on contributions for select to authenticated using (user_id = auth.uid() or is_admin());

create policy thanks_select on thanks for select to authenticated using (to_user = auth.uid() or from_user = auth.uid());

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 2097152, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

-- Files live at <uid>/<uuid>.webp. Readable by the uploader, by anyone who can
-- see the linked report, or by everyone once a responder marks it public.
create policy media_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_read on storage.objects for select using (
  bucket_id = 'media' and (
    owner = auth.uid()
    or exists (select 1 from report_media m where m.path = storage.objects.name)
    or exists (select 1 from case_events e where e.photo_path = storage.objects.name
               and (e.public_ok or exists (select 1 from reports r where r.id = e.report_id and can_see_report(r))))
  ));
