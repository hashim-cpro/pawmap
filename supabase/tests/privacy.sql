-- PawMap privacy tests (build plan section 5).
--
-- Plain SQL, no pgTAP. Everything runs inside one transaction that is rolled
-- back at the end, so nothing persists. Each check is a `do` block that raises
-- an exception on failure; if the script finishes, every check passed.
--
-- Run with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/privacy.sql
-- (or paste into the Supabase SQL editor / execute_sql).
--
-- Fixture ids are passed between role switches with transaction-local
-- settings (test.*), because temp tables are not readable by anon.

begin;

-- ============================================================== fixtures
-- As the default (postgres) role. Two people: A reports, B is a stranger.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  rep uuid;
  inj uuid;
  pt uuid;
  pl uuid;
  code text;
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'privacy-test-a-' || a || '@example.invalid', '{}', '{}', now(), now()),
    (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'privacy-test-b-' || b || '@example.invalid', '{}', '{}', now(), now());

  if not exists (select 1 from profiles where id = a) then
    raise exception 'FIXTURE: profile trigger did not create a profile for the new user';
  end if;

  -- A sighting and an injured-animal report at an exact, recognisable point
  -- (open ocean, so it never lands inside a real org's coverage).
  insert into reports (reporter_id, type, species, location, place_label, note)
  values (a, 'sighting', 'dog', 'SRID=4326;POINT(-31.123457 -41.987653)', 'Privacy Test Place', 'privacy test')
  returning id, receipt_code into rep, code;
  insert into reports (reporter_id, type, species, location, place_label, severe)
  values (a, 'injured', 'dog', 'SRID=4326;POINT(-31.124001 -41.988002)', 'Privacy Test Place', true)
  returning id into inj;

  insert into report_media (report_id, path, graphic, public_ok, uploaded_by)
  values (rep, 'p/' || gen_random_uuid() || '.webp', false, false, a);  -- uploads go to p/<uuid>.webp

  insert into notifications (user_id, tier, category, title, body)
  values (a, 1, 'case_update', 'Privacy test', 'privacy test');

  insert into patches (guardian_id, name, center) values (a, 'Privacy test patch', 'SRID=4326;POINT(-31.123457 -41.987653)')
  returning id into pt;
  insert into animals (patch_id, guardian_id, name) values (pt, a, 'Privacy test dog');

  -- A suggested place that is still pending (guard forces 'pending' for non-admins).
  insert into places (kind, name, location, submitted_by)
  values ('vet_clinic', 'Privacy Test Pending Clinic', 'SRID=4326;POINT(-31.120000 -41.980000)', a)
  returning id into pl;

  perform set_config('test.user_a', a::text, true);
  perform set_config('test.user_b', b::text, true);
  perform set_config('test.report', rep::text, true);
  perform set_config('test.injured', inj::text, true);
  perform set_config('test.receipt', code, true);
  perform set_config('test.place', pl::text, true);
end $$;

-- Sanity: the fixtures exist for the default role, so "0 rows" below means
-- the rules hid them, not that the tables were empty.
do $$
begin
  if (select count(*) from reports where id = current_setting('test.report')::uuid) <> 1 then
    raise exception 'FIXTURE: report missing';
  end if;
  if (select count(*) from cases where report_id = current_setting('test.injured')::uuid) <> 1 then
    raise exception 'FIXTURE: the injured report did not open a case';
  end if;
  if (select count(*) from case_events where report_id = current_setting('test.report')::uuid) < 1 then
    raise exception 'FIXTURE: no case events';
  end if;
end $$;

-- ============================================================== anon: tables
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array['reports','cases','case_events','report_media','profiles','patches','animals','notifications'] loop
    begin
      execute format('select count(*) from public.%I', t) into n;
    exception when insufficient_privilege then
      n := 0;   -- no grant at all is also a pass
    end;
    if n > 0 then
      raise exception 'FAIL anon can read % row(s) from %', n, t;
    end if;
  end loop;
end $$;

-- A pending place is not visible to the public.
do $$
begin
  if exists (select 1 from places where id = current_setting('test.place')::uuid) then
    raise exception 'FAIL anon can see a pending place';
  end if;
  if exists (select 1 from nearest_places(-31.12, -41.98, null, 50) np where np.id = current_setting('test.place')::uuid) then
    raise exception 'FAIL nearest_places returns a pending place';
  end if;
end $$;

-- ============================================================== anon: public functions
do $$
declare
  j jsonb;
  s text;
  n int;
begin
  j := get_map_cells(-32, -43, -30, -41, 14);
  if j ->> 'type' <> 'FeatureCollection' then raise exception 'FAIL get_map_cells did not return GeoJSON'; end if;
  j := get_map_cells(-32, -43, -30, -41, 5);
  if j ->> 'type' <> 'FeatureCollection' then raise exception 'FAIL get_map_cells (zoomed out) did not return GeoJSON'; end if;

  perform * from nearest_places(-31.12, -41.98);
  select count(*) into n from open_data_monthly((now() - interval '12 months')::date);

  j := get_receipt(current_setting('test.receipt'));
  if j is null then raise exception 'FAIL anon cannot open the receipt'; end if;
  s := j::text;
  if j ? 'reporter_id' or j ? 'location' or s like '%reporter_id%' or s like '%"location"%' then
    raise exception 'FAIL receipt has a reporter_id or location key: %', s;
  end if;
  if s like '%' || current_setting('test.user_a') || '%' then
    raise exception 'FAIL receipt contains the reporter''s user id';
  end if;
  if s like '%31.123%' or s like '%41.987%' or s like '%41.988%' then
    raise exception 'FAIL receipt contains exact coordinates: %', s;
  end if;
  if (j ->> 'report_id') is not null then
    raise exception 'FAIL receipt gives the internal report id to the public';
  end if;
  if (j ->> 'is_mine')::boolean then raise exception 'FAIL receipt says is_mine for anon'; end if;
end $$;

-- get_nearby_reports refuses signed-out people.
do $$
begin
  begin
    perform * from get_nearby_reports(-31.1235, -41.9877, 2000);
    raise exception 'FAIL get_nearby_reports answered a signed-out caller';
  exception when insufficient_privilege then
    null;  -- expected (or no execute grant at all)
  end;
end $$;

-- ============================================================== anonymous sign-in user
reset role;
do $$ begin perform set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.user_b'), 'role', 'authenticated', 'is_anonymous', true)::text, true); end $$;
set local role authenticated;

do $$
begin
  begin
    perform * from get_nearby_reports(-31.1235, -41.9877, 2000);
    raise exception 'FAIL get_nearby_reports answered an anonymous (guest) account';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- ============================================================== authenticated stranger (B)
reset role;
do $$ begin perform set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.user_b'), 'role', 'authenticated')::text, true); end $$;
set local role authenticated;

do $$
declare
  t text;
  n bigint;
begin
  if auth.uid()::text <> current_setting('test.user_b') then
    raise exception 'SETUP: auth.uid() is %, expected user B', auth.uid();
  end if;
  if exists (select 1 from reports where id in (current_setting('test.report')::uuid, current_setting('test.injured')::uuid)) then
    raise exception 'FAIL a stranger can read another person''s report';
  end if;
  if exists (select 1 from cases where report_id = current_setting('test.injured')::uuid) then
    raise exception 'FAIL a stranger can read the case on another person''s report';
  end if;
  if exists (select 1 from case_events where report_id in (current_setting('test.report')::uuid, current_setting('test.injured')::uuid)) then
    raise exception 'FAIL a stranger can read another person''s case timeline';
  end if;
  if exists (select 1 from report_media where report_id = current_setting('test.report')::uuid) then
    raise exception 'FAIL a stranger can read another person''s report photos';
  end if;
  if exists (select 1 from profiles where id = current_setting('test.user_a')::uuid) then
    raise exception 'FAIL a stranger can read another person''s profile';
  end if;
  if exists (select 1 from notifications where user_id = current_setting('test.user_a')::uuid) then
    raise exception 'FAIL a stranger can read another person''s notifications';
  end if;
  if exists (select 1 from patches where guardian_id = current_setting('test.user_a')::uuid)
     or exists (select 1 from animals where guardian_id = current_setting('test.user_a')::uuid) then
    raise exception 'FAIL a stranger can read another guardian''s patch or animals';
  end if;
end $$;

-- get_nearby_reports: signed-in member gets snapped coordinates and no identities.
do $$
declare
  r record;
  sx float8;
  sy float8;
  found_it boolean := false;
begin
  select ST_X(g), ST_Y(g) into sx, sy from (
    select extensions.ST_Transform(extensions.ST_SnapToGrid(extensions.ST_Transform(
      extensions.ST_SetSRID(extensions.ST_Point(-31.123457, -41.987653), 4326), 3857), 300), 4326) g) q;
  for r in select * from get_nearby_reports(-31.1235, -41.9877, 2000) loop
    if r.id = current_setting('test.report')::uuid then
      found_it := true;
      if abs(r.approx_lng - (-31.123457)) < 1e-6 and abs(r.approx_lat - (-41.987653)) < 1e-6 then
        raise exception 'FAIL get_nearby_reports returned the exact location';
      end if;
      if abs(r.approx_lng - sx) > 1e-9 or abs(r.approx_lat - sy) > 1e-9 then
        raise exception 'FAIL get_nearby_reports location is not on the 300 m grid (% %, expected % %)',
          r.approx_lng, r.approx_lat, sx, sy;
      end if;
      if r.is_mine then raise exception 'FAIL is_mine true for a stranger'; end if;
    end if;
  end loop;
  if not found_it then
    raise exception 'FAIL get_nearby_reports did not return the nearby test report at all';
  end if;
  -- No column carries an identity.
  if exists (select 1 from pg_proc p, unnest(p.proargnames) a
             where p.proname = 'get_nearby_reports' and a in ('reporter_id','user_id','guardian_id','location')) then
    raise exception 'FAIL get_nearby_reports exposes an identity or exact location column';
  end if;
end $$;

-- The reporter (A) can see their own report: proves the stranger checks
-- above failed because of the rules, not because the rows were missing.
reset role;
do $$ begin perform set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.user_a'), 'role', 'authenticated')::text, true); end $$;
set local role authenticated;
do $$
begin
  if not exists (select 1 from reports where id = current_setting('test.report')::uuid) then
    raise exception 'FAIL the reporter cannot read their own report';
  end if;
end $$;

-- ============================================================== identity leaks through helpers
-- These run last. Both leaks were closed by 20261213000009_hardening.sql; they stay
-- as regression checks. "Permission denied" counts as a pass.
reset role;
do $$
begin
  -- A responder has marked A's photo public (normal on a good-news receipt).
  update report_media set public_ok = true where report_id = current_setting('test.report')::uuid;
end $$;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

-- Internal helper functions must not be callable by the public.
do $$
declare
  leaked boolean := false;
begin
  begin
    select exists (select 1 from case_reporters(current_setting('test.injured')::uuid) u
                   where u = current_setting('test.user_a')::uuid) into leaked;
  exception when insufficient_privilege then
    leaked := false;
  end;
  if leaked then
    raise exception 'FAIL anon can call case_reporters() and get the reporter''s user id '
      '(fix: revoke execute on function case_reporters(uuid) from public, anon, authenticated)';
  end if;
end $$;

-- A public photo must not reveal who uploaded it (paths are p/<uuid>.webp).
do $$
declare
  s text;
begin
  s := get_receipt(current_setting('test.receipt'))::text;
  if s like '%' || current_setting('test.user_a') || '%' then
    raise exception 'FAIL a public receipt photo path contains the reporter''s user id';
  end if;
  begin
    if exists (select 1 from report_media where uploaded_by = current_setting('test.user_a')::uuid) then
      raise exception 'FAIL anon can read report_media.uploaded_by (the reporter''s user id) for public photos';
    end if;
  exception when insufficient_privilege then
    null;  -- no grant at all is also a pass
  end;
end $$;

reset role;
select 'privacy tests passed' as result;

rollback;
