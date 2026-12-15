-- Field guards apply to people using the app (they have an auth.uid()).
-- Direct database work (SQL editor, service role, cron) is trusted.
set search_path = public, extensions;

create or replace function profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() and coalesce(current_setting('pawmap.trusted', true), '') <> 'on' then
    new.is_admin := old.is_admin;
    new.level := old.level;
    new.survey_trained_at := old.survey_trained_at;
    new.hard_cases_seen_week := old.hard_cases_seen_week;
    new.invited_by := coalesce(old.invited_by, new.invited_by);
  end if;
  return new;
end $$;

create or replace function orgs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() and coalesce(current_setting('pawmap.trusted', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.legal_partner := false; new.verified_by := null; new.verified_at := null;
      new.created_by := auth.uid();
    else
      new.status := old.status; new.legal_partner := old.legal_partner;
      new.verified_by := old.verified_by; new.verified_at := old.verified_at;
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.verified_by := coalesce(auth.uid(), new.verified_by); new.verified_at := now();
    perform audit('org_' || new.status, 'orgs', new.id::text, null);
  end if;
  return new;
end $$;

create or replace function places_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or pg_trigger_depth() > 1 or coalesce(current_setting('pawmap.trusted', true), '') = 'on' then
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
