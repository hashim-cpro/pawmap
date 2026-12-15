-- Tier 4: the monthly impact letter (engagement plan A3). One story, your
-- numbers, your area's progress. Sent only to people who did something and
-- kept the monthly email on. Requires a Resend API key in the vault
-- (name 'resend_api_key'); without it nothing is sent.
set search_path = public, extensions;

create or replace function monthly_letters(month_start date default (date_trunc('month', now()) - interval '1 month')::date)
returns table (user_id uuid, email text, subject text, body_text text)
language plpgsql stable security definer set search_path = public, auth as $$
declare
  m0 timestamptz := month_start;
  m1 timestamptz := month_start + interval '1 month';
begin
  return query
  with active as (
    select p.id, u.email::text email, p.display_name
    from profiles p join auth.users u on u.id = p.id
    where p.email_digest and u.email is not null and not coalesce(u.is_anonymous, false)
      and (p.paused_until is null or p.paused_until < now())),
  nums as (
    select a.id, a.email, a.display_name,
      (select count(distinct c.report_id) from contributions k join cases c on c.report_id = k.report_id
        where k.user_id = a.id and is_helped(c.outcome) and c.resolved_at >= m0 and c.resolved_at < m1) helped,
      (select count(*) from reports r where r.reporter_id = a.id and r.created_at >= m0 and r.created_at < m1) reported,
      (select round(coalesce(sum(length_m), 0) / 1000.0, 1) from surveys s where s.walker_id = a.id and s.status <> 'rejected'
        and s.ended_at >= m0 and s.ended_at < m1) km,
      (select r.receipt_code || '|' || type_label(r.type, r.species) || '|' || c.outcome
        from contributions k join cases c on c.report_id = k.report_id join reports r on r.id = c.report_id
        where k.user_id = a.id and is_helped(c.outcome) and c.resolved_at >= m0 and c.resolved_at < m1
        order by c.resolved_at desc limit 1) story
    from active a)
  select n.id, n.email,
    case when n.helped > 0 then 'Your month on PawMap: ' || n.helped || case when n.helped = 1 then ' animal' else ' animals' end || ' helped'
         else 'Your month on PawMap' end,
    concat_ws(E'\n\n',
      'Hi ' || coalesce(n.display_name, 'there') || ',',
      case when n.story is not null then
        'One story: the ' || split_part(n.story, '|', 2) || ' you helped with ' || outcome_phrase(split_part(n.story, '|', 3)::case_outcome)
        || '. See it here: /r/' || split_part(n.story, '|', 1) end,
      'Last month you ' || concat_ws(', ',
        case when n.reported > 0 then 'made ' || n.reported || ' report' || case when n.reported > 1 then 's' else '' end end,
        case when n.helped > 0 then 'helped ' || n.helped || case when n.helped = 1 then ' animal' else ' animals' end end,
        case when n.km > 0 then 'walked ' || n.km || ' km of survey routes' end) || '.',
      'Thank you. Every report counts toward safer streets for children and animals.',
      'You can turn this email off in Settings.')
  from nums n
  where n.helped + n.reported > 0 or n.km > 0;
end $$;
revoke execute on function monthly_letters(date) from public, anon, authenticated;

create or replace function kick_monthly_letter() returns void
language plpgsql security definer set search_path = public, extensions, vault as $$
begin
  if exists (select 1 from vault.decrypted_secrets where name = 'resend_api_key') then
    perform net.http_post(
      url := 'https://tmrwuhppwnzeorgttbwj.supabase.co/functions/v1/monthly-letter',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-dispatch-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret')),
      body := '{}'::jsonb);
  end if;
end $$;
revoke execute on function kick_monthly_letter() from public, anon, authenticated;

select cron.schedule('pawmap-monthly-letter', '0 10 2 * *', 'select public.kick_monthly_letter()');
