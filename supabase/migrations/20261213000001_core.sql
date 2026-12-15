-- PawMap core schema: extensions, enums, places, areas, people, organisations.
-- Global and decentralized: nothing here assumes a city or country.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

set search_path = public, extensions;

-- ---------------------------------------------------------------- enums
create type report_type as enum (
  'sighting','injured','bite','rabies_suspect','litter','dead',
  'cruelty','lost_pet','found_pet','working_animal'
);
create type species as enum ('dog','cat','donkey_horse','cattle','other');
create type mark_status as enum ('seen','not_seen','unsure');
create type age_group as enum ('puppy','young','adult','unknown');
create type behaviour as enum ('calm','fearful','aggressive');
create type report_status as enum ('open','confirmed','in_case','resolved','merged','hidden');
create type case_state as enum ('open','accepted','resolved','declined','forwarded','escalated','no_responder');
create type case_outcome as enum ('treated','vaccinated','neutered','rehomed','reunited','released','not_found','died','other');
create type volunteer_level as enum ('spotter','guardian','surveyor','verifier','steward');
create type org_kind as enum ('ngo','rescuer','vet','municipal','hospital','university','other');
create type org_role as enum ('admin','responder','team','volunteer','viewer');
create type vetting_status as enum ('pending','verified','rejected','demo');
create type place_kind as enum ('vet_clinic','rabies_vaccine_centre','animal_hospital','shelter','ngo_office','pharmacy');

-- ---------------------------------------------------------------- areas
-- Areas are a global hex grid (about 500 m across, in Web Mercator) created on
-- demand when the first report or survey lands in a cell. Admin boundaries
-- (wards, union councils) can be added later with kind = 'admin'.
create table areas (
  id bigserial primary key,
  kind text not null default 'hex' check (kind in ('hex','admin')),
  key text not null unique,
  name text,
  country_code text,
  geom geometry(Polygon, 4326) not null,
  center geometry(Point, 4326) not null,
  parent_id bigint references areas(id),
  created_at timestamptz not null default now()
);
create index areas_geom_idx on areas using gist (geom);

create or replace function area_for_point(p geometry, label text default null, cc text default null)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare
  m geometry := ST_Transform(ST_SetSRID(p, 4326), 3857);
  r record;
  k text;
  aid bigint;
begin
  select h.i, h.j, h.geom into r
  from ST_HexagonGrid(500, ST_Expand(m, 1)) h
  where ST_Intersects(h.geom, m)
  limit 1;
  k := 'hex500:' || r.i || ':' || r.j;
  insert into areas (kind, key, name, country_code, geom, center)
  values ('hex', k, label, cc, ST_Transform(r.geom, 4326), ST_Transform(ST_Centroid(r.geom), 4326))
  on conflict (key) do update
    set name = coalesce(areas.name, excluded.name),
        country_code = coalesce(areas.country_code, excluded.country_code)
  returning id into aid;
  return aid;
end $$;
revoke execute on function area_for_point(geometry, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- people
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  public_name text check (char_length(public_name) <= 40),   -- what leaderboards show
  level volunteer_level not null default 'spotter',
  is_admin boolean not null default false,
  lang text not null default 'en',
  timezone text not null default 'UTC',
  quiet_start time not null default '22:00',
  quiet_end time not null default '08:00',
  paused_until timestamptz,
  muted_categories text[] not null default '{}',
  hide_graphic boolean not null default true,
  leaderboard_opt_in boolean not null default false,
  email_digest boolean not null default true,
  weekly_digest_dow int not null default 5 check (weekly_digest_dow between 0 and 6),
  survey_trained_at timestamptz,
  invited_by uuid references profiles(id),
  hard_cases_seen_week int not null default 0,
  created_at timestamptz not null default now()
);

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, nullif(split_part(coalesce(new.email, ''), '@', 1), ''))
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

create or replace function is_anonymous_user() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

create or replace function level_rank(l volunteer_level) returns int
language sql immutable as $$
  select array_position(array['spotter','guardian','surveyor','verifier','steward']::volunteer_level[], l)
$$;

create or replace function my_level_at_least(l volunteer_level) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select level_rank(level) >= level_rank(l) or is_admin from profiles where id = auth.uid()), false)
$$;

-- Areas a person follows (their patch, their street): drives weekly digests
-- and safety alerts. We never store where a person lives, only which cells.
create table area_follows (
  user_id uuid not null references profiles(id) on delete cascade,
  area_id bigint not null references areas(id) on delete cascade,
  safety_alerts boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, area_id)
);

-- ---------------------------------------------------------------- organisations
create table orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind org_kind not null,
  status vetting_status not null default 'pending',
  about text,
  phone text,
  website text,
  country_code text,
  legal_partner boolean not null default false,     -- may see the evidence locker
  public_progress boolean not null default false,   -- publishes a public progress page
  created_by uuid references profiles(id),
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table org_members (
  org_id uuid not null references orgs(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role org_role not null default 'responder',
  open_case_cap int not null default 5,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table org_coverage (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  name text,
  geom geometry(MultiPolygon, 4326) not null,
  capacity int not null default 10 check (capacity between 0 and 1000),
  response_hours int not null default 2 check (response_hours between 1 and 72),
  accepts report_type[] not null default '{injured,bite,rabies_suspect,litter,working_animal,dead,cruelty}',
  created_at timestamptz not null default now()
);
create index org_coverage_geom_idx on org_coverage using gist (geom);

create table agreements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  kind text not null check (kind in ('partner','data_sharing','research')),
  signed_by_name text not null,
  signed_at date not null default current_date,
  no_culling_clause boolean not null default true,
  document_url text,
  created_at timestamptz not null default now()
);

-- An org can act on exact data when it is verified (or a clearly marked demo org).
create or replace function org_active(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from orgs where id = o and status in ('verified','demo'))
$$;

create or replace function my_org_ids(roles org_role[] default null) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.org_id from org_members m join orgs o on o.id = m.org_id
  where m.user_id = auth.uid() and o.status in ('verified','demo')
    and (roles is null or m.role = any(roles))
$$;

-- True when a point sits inside the coverage of an active org I belong to.
create or replace function in_my_coverage(p geometry) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from org_coverage c
    where c.org_id in (select my_org_ids())
      and ST_Covers(c.geom, p)
  )
$$;

-- ---------------------------------------------------------------- places
-- Clinics, vaccine centres, shelters. Anyone can suggest one; it only shows
-- on the public map after verification (or when it is a labelled demo).
create table places (
  id uuid primary key default gen_random_uuid(),
  kind place_kind not null,
  name text not null check (char_length(name) between 2 and 140),
  address text,
  phone text,
  hours text,
  website text,
  location geometry(Point, 4326) not null,
  country_code text,
  status vetting_status not null default 'pending',
  vaccine_in_stock boolean,
  notes text,
  submitted_by uuid references profiles(id) default auth.uid(),
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index places_location_idx on places using gist (location);

create table place_votes (
  place_id uuid not null references places(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  vote text not null check (vote in ('confirm','reject')),
  note text,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);

-- ---------------------------------------------------------------- country settings
create table country_settings (
  code text primary key,                 -- ISO 3166-1 alpha-2, or 'default'
  name text not null,
  emergency_numbers jsonb not null default '[]',   -- [{label, number}]
  local_rules_md text,
  species species[] not null default '{dog,cat,donkey_horse,cattle,other}',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- audit
create table audit_log (
  id bigserial primary key,
  actor_id uuid default auth.uid(),
  action text not null,
  target_table text,
  target_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

create or replace function audit(action text, tbl text, target text, details jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into audit_log (action, target_table, target_id, details) values (action, tbl, target, details)
$$;
revoke execute on function audit(text, text, text, jsonb) from public, anon, authenticated;
