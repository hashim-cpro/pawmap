-- Guardians' patches and named community animals, survey walks, volunteer
-- hours and badges.
set search_path = public, extensions;

-- ---------------------------------------------------------------- guardians
create table patches (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  geom geometry(Polygon, 4326),
  center geometry(Point, 4326) not null,
  area_id bigint references areas(id),
  share_with_orgs boolean not null default false,   -- guardian consents to NGOs seeing it
  created_at timestamptz not null default now()
);

create table animals (
  id uuid primary key default gen_random_uuid(),
  patch_id uuid references patches(id) on delete set null,
  guardian_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  species species not null default 'dog',
  sex text check (sex in ('female','male','unknown')) default 'unknown',
  age age_group not null default 'adult',
  description text check (char_length(description) <= 400),
  marks text check (char_length(marks) <= 200),          -- ear-notch, collar colour, tag
  photo_path text,
  vaccinated_at date,
  neutered boolean not null default false,
  status text not null default 'active' check (status in ('active','missing','rehomed','deceased')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table animal_events (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid references animals(id) on delete cascade,
  kind text not null check (kind in ('vaccinated','neutered','treated','dewormed','seen','note')),
  species species not null default 'dog',
  location geometry(Point, 4326),
  area_id bigint references areas(id),
  org_id uuid references orgs(id),
  source text not null default 'guardian' check (source in ('guardian','team','case')),
  recorded_by uuid not null default auth.uid() references profiles(id),
  note text check (char_length(note) <= 400),
  client_id uuid unique,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index animal_events_area_idx on animal_events (area_id, occurred_at);

create or replace function animal_events_before_insert() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  new.recorded_by := coalesce(auth.uid(), new.recorded_by);
  if new.location is null and new.animal_id is not null then
    select coalesce(p.center, null) into new.location
      from animals a left join patches p on p.id = a.patch_id where a.id = new.animal_id;
  end if;
  if new.location is not null then
    new.area_id := area_for_point(new.location);
  end if;
  if new.animal_id is not null then
    update animals set
      last_seen_at = greatest(coalesce(last_seen_at, new.occurred_at), new.occurred_at),
      vaccinated_at = case when new.kind = 'vaccinated' then new.occurred_at::date else vaccinated_at end,
      neutered = neutered or new.kind = 'neutered'
    where id = new.animal_id;
  end if;
  return new;
end $$;
create trigger animal_events_before_insert before insert on animal_events
  for each row execute function animal_events_before_insert();

create or replace function patches_before_write() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.geom is not null then new.center := ST_Centroid(new.geom); end if;
  new.area_id := area_for_point(new.center);
  return new;
end $$;
create trigger patches_before_write before insert or update of geom, center on patches
  for each row execute function patches_before_write();

-- ---------------------------------------------------------------- surveys
create table survey_routes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null default auth.uid() references profiles(id),
  geom geometry(LineString, 4326) not null,
  area_id bigint references areas(id),
  length_m numeric,
  created_at timestamptz not null default now()
);

create table surveys (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  route_id uuid references survey_routes(id),
  walker_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  track geometry(LineString, 4326),
  length_m numeric not null default 0,
  area_id bigint references areas(id),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  weather text check (weather in ('clear','cloudy','rain','hot','cold')),
  status text not null default 'submitted' check (status in ('submitted','approved','rejected')),
  mentor_id uuid references profiles(id),
  mentor_note text,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  check (ended_at >= started_at)
);
create index surveys_area_idx on surveys (area_id, ended_at);

create table survey_observations (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references surveys(id) on delete cascade,
  species species not null default 'dog',
  marked mark_status not null default 'unsure',
  age age_group not null default 'adult',
  sex text check (sex in ('female','male','unknown')) default 'unknown',
  nursing boolean not null default false,
  body_score int check (body_score between 1 and 5),
  skin_problem boolean not null default false,
  injured boolean not null default false,
  owned boolean,
  location geometry(Point, 4326),
  area_id bigint references areas(id),
  observed_at timestamptz not null default now()
);
create index survey_obs_area_idx on survey_observations (area_id);

create or replace function surveys_before_insert() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  new.walker_id := coalesce(auth.uid(), new.walker_id);
  new.status := 'submitted';
  new.mentor_id := null;
  if new.track is not null then
    new.length_m := round(ST_Length(new.track::geography));
    new.area_id := area_for_point(ST_StartPoint(new.track));
  end if;
  return new;
end $$;
create trigger surveys_before_insert before insert on surveys
  for each row execute function surveys_before_insert();

create or replace function survey_obs_before_insert() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.location is not null then
    new.area_id := area_for_point(new.location);
  else
    select area_id into new.area_id from surveys where id = new.survey_id;
  end if;
  return new;
end $$;
create trigger survey_obs_before_insert before insert on survey_observations
  for each row execute function survey_obs_before_insert();

-- ---------------------------------------------------------------- hours and badges
create table volunteer_hours (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  org_id uuid references orgs(id),
  kind text not null check (kind in ('survey','drive','talk','transport','foster','other')),
  minutes int not null check (minutes between 1 and 1440),
  ref_id uuid,
  note text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  approved_by uuid references profiles(id),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table badges (
  code text primary key,
  name text not null,
  description text not null,
  icon text not null default 'star'
);

create table user_badges (
  user_id uuid not null references profiles(id) on delete cascade,
  code text not null references badges(code),
  ref_id uuid,
  earned_at timestamptz not null default now(),
  primary key (user_id, code)
);

insert into badges (code, name, description, icon) values
  ('first_rescue', 'First Rescue', 'An animal you reported got help.', 'heart'),
  ('mark_reader', 'Mark Reader', 'Read 20 ear-notches and collars correctly on survey walks.', 'check'),
  ('litter_finder', 'Litter Finder', 'A litter you reported got neutered.', 'paw'),
  ('club_70', '70% Club', 'An area you surveyed crossed 70% vaccinated.', 'shield'),
  ('route_keeper', 'Route Keeper', 'Walked the same survey route in 4 different seasons.', 'route'),
  ('place_scout', 'Place Scout', 'Added a clinic or vaccine centre that got verified.', 'pin'),
  ('trusted_eye', 'Trusted Eye', 'Your confirmations matched the final result 20 times.', 'eye-off')
on conflict do nothing;

create or replace function award_badge(u uuid, b text, ref uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into user_badges (user_id, code, ref_id) values (u, b, ref);
  return true;
exception when unique_violation then
  return false;
end $$;
revoke execute on function award_badge(uuid, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- RLS
alter table patches enable row level security;
alter table animals enable row level security;
alter table animal_events enable row level security;
alter table survey_routes enable row level security;
alter table surveys enable row level security;
alter table survey_observations enable row level security;
alter table volunteer_hours enable row level security;
alter table badges enable row level security;
alter table user_badges enable row level security;

create policy patches_own on patches for all to authenticated
  using (guardian_id = auth.uid() or is_admin()) with check (guardian_id = auth.uid());
create policy patches_orgs on patches for select to authenticated
  using (share_with_orgs and in_my_coverage(center));

create policy animals_own on animals for all to authenticated
  using (guardian_id = auth.uid() or is_admin()) with check (guardian_id = auth.uid());
create policy animals_orgs on animals for select to authenticated using (
  exists (select 1 from patches p where p.id = patch_id and p.share_with_orgs and in_my_coverage(p.center)));

create policy animal_events_select on animal_events for select to authenticated using (
  recorded_by = auth.uid() or is_admin() or org_id in (select my_org_ids())
  or exists (select 1 from animals a where a.id = animal_id and a.guardian_id = auth.uid()));
create policy animal_events_insert on animal_events for insert to authenticated with check (
  recorded_by = auth.uid() and (
    (animal_id is not null and exists (select 1 from animals a where a.id = animal_id and a.guardian_id = auth.uid()))
    or (org_id in (select my_org_ids(array['admin','responder','team']::org_role[])))));

create policy routes_select on survey_routes for select to authenticated using (true);
create policy routes_insert on survey_routes for insert to authenticated
  with check (created_by = auth.uid() and my_level_at_least('surveyor'));

create policy surveys_select on surveys for select to authenticated using (
  walker_id = auth.uid() or is_admin() or my_level_at_least('steward')
  or (status = 'submitted' and my_level_at_least('verifier')));
create policy surveys_insert on surveys for insert to authenticated with check (
  walker_id = auth.uid() and not is_anonymous_user()
  and exists (select 1 from profiles where id = auth.uid() and survey_trained_at is not null));

create policy obs_select on survey_observations for select to authenticated using (
  exists (select 1 from surveys s where s.id = survey_id));
create policy obs_insert on survey_observations for insert to authenticated with check (
  exists (select 1 from surveys s where s.id = survey_id and s.walker_id = auth.uid()
          and s.created_at > now() - interval '1 day'));

create policy hours_select on volunteer_hours for select to authenticated using (
  user_id = auth.uid() or is_admin()
  or org_id in (select my_org_ids(array['admin']::org_role[])));
create policy hours_insert on volunteer_hours for insert to authenticated with check (
  user_id = auth.uid() and status = 'pending' and kind <> 'survey');

create policy badges_read on badges for select using (true);
create policy user_badges_select on user_badges for select to authenticated using (user_id = auth.uid() or is_admin());

-- Public media check used by the storage policy (runs with definer rights so
-- signed-out visitors can open photos a responder marked public).
create or replace function media_is_public(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from report_media where path = p and public_ok)
      or exists (select 1 from case_events where photo_path = p and public_ok)
$$;

create or replace function media_readable(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select media_is_public(p)
      or exists (select 1 from report_media m join reports r on r.id = m.report_id where m.path = p and can_see_report(r))
      or exists (select 1 from case_events e join reports r on r.id = e.report_id where e.photo_path = p and can_see_report(r))
      or exists (select 1 from animals a where a.photo_path = p and (a.guardian_id = auth.uid()
                 or exists (select 1 from patches pt where pt.id = a.patch_id and pt.share_with_orgs and in_my_coverage(pt.center))))
$$;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select using (
  bucket_id = 'media' and (owner = auth.uid() or public.media_readable(name)));
