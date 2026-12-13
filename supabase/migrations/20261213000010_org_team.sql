-- Team management gaps found while building the org screens:
-- org admins can sign off volunteer hours, see their members' names, and only
-- change levels for their own members.
set search_path = public, extensions;

create policy hours_signoff on volunteer_hours for update to authenticated
  using (org_id in (select my_org_ids(array['admin']::org_role[])) or is_admin())
  with check (org_id in (select my_org_ids(array['admin']::org_role[])) or is_admin());

-- Only the decision fields change on sign-off, never the hours themselves,
-- and nobody signs off their own hours.
create or replace function hours_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if new.user_id = auth.uid() and new.status is distinct from old.status then
    raise exception 'Someone else in your organisation needs to sign off your own hours.';
  end if;
  new.user_id := old.user_id; new.org_id := old.org_id; new.kind := old.kind;
  new.minutes := old.minutes; new.ref_id := old.ref_id; new.occurred_on := old.occurred_on;
  new.approved_by := case when new.status = 'pending' then null else auth.uid() end;
  return new;
end $$;
create trigger hours_guard before update on volunteer_hours for each row execute function hours_guard();

-- Display names of an organisation's members, for its own members only.
create or replace function org_member_names(o uuid)
returns table (user_id uuid, display_name text, level volunteer_level)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.level
  from org_members m join profiles p on p.id = m.user_id
  where m.org_id = o and (o in (select my_org_ids()) or is_admin())
$$;

create or replace function admin_set_level(u uuid, lvl volunteer_level)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and not exists (
       select 1 from org_members m where m.user_id = u and m.org_id in (select my_org_ids(array['admin']::org_role[]))) then
    raise exception 'You can only change levels for members of your own organisation.' using errcode = '42501';
  end if;
  perform set_config('pawmap.trusted', 'on', true);
  update profiles set level = lvl where id = u;
  perform audit('set_level', 'profiles', u::text, jsonb_build_object('level', lvl));
end $$;
