-- Keeping aSTARinUS cheap to run as it grows.
--
-- 1. The usage log (app_events) no longer grows for ever. Each device's first
--    day is kept in app_devices (for "total people" and "new this week"), and
--    every night events older than 62 days are folded into app_daily (one row
--    per day, event and country) and deleted. The dashboard only ever looks at
--    the last 60 days, plus app_devices. Old audio logs (180 days) and the
--    schedule's run history (14 days) are cleared too.
-- 2. Email is the backup to push. New accounts get the milestone emails and the
--    "we miss you" note only; the Sunday letter and the Circle's days are a
--    choice. People whose phone already gets the evening push reminders are not
--    also emailed the Circle's days or their days that matter.

-- 1a. First seen, per device
create table if not exists public.app_devices (
  device text primary key,
  first_at timestamptz not null
);
alter table public.app_devices enable row level security; -- read only through admin functions

insert into public.app_devices (device, first_at)
  select device, min(created_at) from public.app_events where device is not null group by device
  on conflict (device) do nothing;

create or replace function public.app_events_first_seen()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into app_devices (device, first_at) values (new.device, new.created_at) on conflict (device) do nothing;
  return new;
end;
$$;
drop trigger if exists app_events_first_seen on public.app_events;
create trigger app_events_first_seen after insert on public.app_events
  for each row when (new.device is not null) execute function public.app_events_first_seen();

-- The dashboard no longer looks events up by device.
drop index if exists public.app_events_device_idx;

-- 1b. Daily totals kept for ever (a few hundred bytes a day)
create table if not exists public.app_daily (
  day date not null,
  name text not null,
  country text not null default '',
  events integer not null,
  devices integer not null,
  primary key (day, name, country)
);
alter table public.app_daily enable row level security;

-- 1c. The nightly tidy: fold whole days older than 62 days into app_daily, then delete them.
create or replace function public.prune_logs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cutoff timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '62 days';
  folded integer; gone integer; audio integer; runs integer := 0;
begin
  insert into app_daily (day, name, country, events, devices)
    select (created_at at time zone 'UTC')::date, name,
           coalesce(case when props->>'country' ~ '^[A-Za-z]{2}$' then upper(props->>'country') end, ''),
           count(*), count(distinct device)
    from app_events where created_at < cutoff group by 1, 2, 3
  on conflict (day, name, country) do update
    set events = app_daily.events + excluded.events, devices = greatest(app_daily.devices, excluded.devices);
  get diagnostics folded = row_count;
  delete from app_events where created_at < cutoff;
  get diagnostics gone = row_count;
  delete from audio_log where at < now() - interval '180 days';
  get diagnostics audio = row_count;
  begin
    delete from cron.job_run_details where end_time < now() - interval '14 days';
    get diagnostics runs = row_count;
  exception when others then null; -- not allowed or not there: skip
  end;
  return jsonb_build_object('days_folded', folded, 'events_deleted', gone, 'audio_logs_deleted', audio, 'schedule_runs_deleted', runs);
end;
$$;
revoke all on function public.prune_logs() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('prune-logs') where exists (select 1 from cron.job where jobname = 'prune-logs');
  perform cron.schedule('prune-logs', '23 3 * * *', 'select public.prune_logs()');
exception when undefined_table or invalid_schema_name or undefined_function then
  raise notice 'pg_cron not available: schedule prune_logs() by hand';
end $$;


-- 1d. The admin dashboard, reading the last 60 days and app_devices.
create or replace function public.admin_dashboard(p_tz text default 'UTC')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  today date;
  wk date;          -- Monday of the current week
  result jsonb;
begin
  if public.staff_role() is distinct from 'admin' then
    raise exception 'admins_only' using errcode = '42501';
  end if;
  perform now() at time zone p_tz; -- raises for an unknown zone
  today := (now() at time zone p_tz)::date;
  wk := date_trunc('week', today)::date;

  with ev as (
    select name, props, device, (created_at at time zone p_tz)::date as d
    from app_events where device is not null and created_at > now() - interval '62 days'
  ),
  opens as (select distinct device, d from ev where name = 'app_open'),
  -- First day each device was seen (kept in app_devices, so old events can be cleared).
  first_seen as (select device, (first_at at time zone p_tz)::date as d0 from app_devices),
  days30 as (select generate_series(today - 29, today, interval '1 day')::date as d),
  days14 as (select generate_series(today - 13, today, interval '1 day')::date as d),
  weeks12 as (select generate_series(wk - 77, wk, interval '7 days')::date as w),
  weeks8 as (select generate_series(wk - 49, wk, interval '7 days')::date as w),
  weeks6 as (select generate_series(wk - 35, wk, interval '7 days')::date as w)
  select jsonb_build_object(
    'today', today,
    'counting_since', (select min((first_at at time zone p_tz)::date) from app_devices),
    'total_people', (select count(*) from first_seen),
    'new_this_week', (select count(*) from first_seen where d0 > today - 7),
    'new_prev_week', (select count(*) from first_seen where d0 > today - 14 and d0 <= today - 7),
    'new_30', (select count(*) from first_seen where d0 > today - 30),
    'new_prev_30', (select count(*) from first_seen where d0 > today - 60 and d0 <= today - 30),
    'active_today', (select count(*) from opens where d = today),
    'active_week_ago', (select count(*) from opens where d = today - 7),
    'active_7', (select count(distinct device) from opens where d > today - 7),
    'active_30', (select count(distinct device) from opens where d > today - 30),
    'active_by_day', (select jsonb_agg(jsonb_build_array(dd.d, (select count(*) from opens o where o.d = dd.d)) order by dd.d) from days30 dd),
    'new_by_week', (select jsonb_agg(jsonb_build_array(w.w, (select count(*) from first_seen f where f.d0 >= w.w and f.d0 < w.w + 7)) order by w.w) from weeks12 w),
    -- Of each week's new devices, the share that opened again within 7 days of their first day.
    'back_by_week', (select jsonb_agg(jsonb_build_array(w.w,
        (select count(*) from first_seen f where f.d0 >= w.w and f.d0 < w.w + 7),
        (select count(*) from first_seen f where f.d0 >= w.w and f.d0 < w.w + 7
           and exists (select 1 from opens o where o.device = f.device and o.d > f.d0 and o.d <= f.d0 + 7))) order by w.w) from weeks6 w),
    'blessings_by_day', (select jsonb_agg(jsonb_build_array(dd.d, (select count(*) from ev e where e.name = 'blessing_played' and e.d = dd.d)) order by dd.d) from days14 dd),
    'blessings_7', (select count(*) from ev where name = 'blessing_played' and d > today - 7),
    'blessings_prev_7', (select count(*) from ev where name = 'blessing_played' and d > today - 14 and d <= today - 7),
    'blessings_30', (select count(*) from ev where name = 'blessing_played' and d > today - 30),
    'blessings_prev_30', (select count(*) from ev where name = 'blessing_played' and d > today - 60 and d <= today - 30),
    'shares_7', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select props->>'kind' as k, count(*) as n from ev where name = 'share' and d > today - 7 group by 1) s),
    'shares_30', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select props->>'kind' as k, count(*) as n from ev where name = 'share' and d > today - 30 group by 1) s),
    'shares_prev_7', (select count(*) from ev where name = 'share' and d > today - 14 and d <= today - 7),
    'shares_prev_30', (select count(*) from ev where name = 'share' and d > today - 60 and d <= today - 30),
    'invites_by_week', (select jsonb_agg(jsonb_build_array(w.w,
        (select count(*) from circle_invites i where (i.created_at at time zone p_tz)::date >= w.w and (i.created_at at time zone p_tz)::date < w.w + 7),
        (select count(*) from circle_invites i where (i.created_at at time zone p_tz)::date >= w.w and (i.created_at at time zone p_tz)::date < w.w + 7 and i.used_at is not null))
        order by w.w) from weeks8 w),
    'health', jsonb_build_object(
      'clips_ready', (select count(*) from audio_clips where status = 'ready'),
      'clips_failed_7', (select count(*) from audio_log where not ok and at > now() - interval '7 days'),
      'voice_model', (select model from audio_clips where status = 'ready' order by recorded_at desc nulls last limit 1),
      'emails_24h', (select count(*) from email_log where ok and sent_at > now() - interval '24 hours'),
      'db_bytes', pg_database_size(current_database())
    )
  ) into result;
  return result;
end;
$$;

revoke all on function public.admin_dashboard(text) from public;
grant execute on function public.admin_dashboard(text) to authenticated;

-- 2a. Email is a choice: new accounts start with milestones and "we miss you" only.
alter table public.profiles alter column email_circle set default false;
alter table public.profiles alter column email_weekly set default false;

-- 2b. No email for what the phone's push reminders already cover.
create or replace function public.email_due(p_now timestamptz default now())
returns table (user_id uuid, email text, name text, kind text, key text, data jsonb)
language sql stable security definer set search_path = public as $$
  with people as (
    select p.*, u.email, (p_now at time zone p.tz) as local_ts, (p_now at time zone p.tz)::date as today,
           ((p_now at time zone p.tz)::date - p.birth_date + case when p.inclusive then 1 else 0 end) as day_n
    from profiles p join auth.users u on u.id = p.user_id
    where u.email is not null and u.email_confirmed_at is not null
      and extract(hour from (p_now at time zone p.tz)) >= 7
  ),
  candidates as (
    -- Own milestone a week away
    select pe.user_id, pe.email, pe.name, 'milestone'::text as kind,
           'milestone:' || (pe.day_n + 7) || ':week' as key,
           jsonb_build_object('when', 'week', 'day', pe.day_n + 7, 'date', pe.today + 7, 'today_n', pe.day_n) as data
    from people pe where pe.email_milestones and public.is_milestone_day(pe.day_n + 7)
    union all
    -- Own milestone today
    select pe.user_id, pe.email, pe.name, 'milestone', 'milestone:' || pe.day_n || ':day',
           jsonb_build_object('when', 'day', 'day', pe.day_n, 'date', pe.today, 'today_n', pe.day_n)
    from people pe where pe.email_milestones and public.is_milestone_day(pe.day_n)
    union all
    -- The Circle's days tomorrow (from this phone's reminder list and from friends who shared)
    select pe.user_id, pe.email, pe.name, 'circle', 'circle:' || (pe.today + 1),
           jsonb_build_object('date', pe.today + 1, 'lines', lines.l)
    from people pe
    cross join lateral (
      select array(
        select r.title from circle_reminders r where r.owner = pe.user_id and r.event_date = pe.today + 1
        union all
        select i.invitee_name || '''s birthday is tomorrow'
        from circle_shared cs join circle_invites i on i.id = cs.invite_id
        where i.owner = pe.user_id and (
          (extract(month from cs.birth_date) = extract(month from pe.today + 1) and extract(day from cs.birth_date) = extract(day from pe.today + 1))
          or (extract(month from cs.birth_date) = 2 and extract(day from cs.birth_date) = 29
              and extract(month from pe.today + 1) = 2 and extract(day from pe.today + 1) = 28 and extract(month from pe.today + 2) = 3))
        union all
        select i.invitee_name || ' has a milestone day tomorrow'
        from circle_shared cs join circle_invites i on i.id = cs.invite_id
        where i.owner = pe.user_id and public.is_milestone_day((pe.today + 1 - cs.birth_date)::int)
      ) as l
    ) lines
    where pe.email_circle and cardinality(lines.l) > 0
    union all
    -- A day that matters (kept in the account backup): a week before and on the day
    select pe.user_id, pe.email, pe.name, 'milestone',
           'myday:' || (d->>'id') || ':' || (d->>'date') || ':' || w.kind,
           jsonb_build_object('when', w.kind, 'myday', left(d->>'name', 60), 'why', left(coalesce(d->>'why', ''), 160),
             'date', (d->>'date')::date, 'day', ((d->>'date')::date - pe.birth_date + case when pe.inclusive then 1 else 0 end), 'today_n', pe.day_n)
    from people pe
    join user_backup b on b.user_id = pe.user_id
    cross join lateral jsonb_array_elements(case when jsonb_typeof(b.days) = 'array' then b.days else '[]'::jsonb end) d
    cross join lateral (values ('week', 7), ('day', 0)) w(kind, ahead)
    where pe.email_milestones and jsonb_typeof(d) = 'object'
      and coalesce(d->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(d->>'id', '') <> ''
      and (d->>'date')::date = pe.today + w.ahead
    union all
    -- Sunday letter
    select pe.user_id, pe.email, pe.name, 'weekly', 'weekly:' || to_char(pe.today, 'IYYY-IW'),
           jsonb_build_object('today_n', pe.day_n, 'date', pe.today)
    from people pe where pe.email_weekly and extract(isodow from pe.today) = 7
    union all
    -- We miss you: 14 quiet days, at most once a month
    select pe.user_id, pe.email, pe.name, 'missyou', 'missyou:' || to_char(pe.today, 'YYYY-MM'),
           jsonb_build_object('today_n', pe.day_n, 'away_days', (pe.today - (pe.last_seen_at at time zone pe.tz)::date))
    from people pe
    where pe.email_missyou and pe.last_seen_at < p_now - interval '14 days'
      and not exists (select 1 from email_log l where l.user_id = pe.user_id and l.kind = 'missyou' and l.sent_at > p_now - interval '30 days')
  )
  select c.user_id, c.email, c.name, c.kind, c.key, c.data || jsonb_build_object('unsubscribe', p.unsubscribe_token)
  from candidates c join profiles p on p.user_id = c.user_id
  where not exists (select 1 from email_log l where l.user_id = c.user_id and l.key = c.key)
    -- Push is free: when a phone already gets the evening reminders, the Circle's
    -- days and the days that matter come that way, not by email.
    and not ((c.kind = 'circle' or c.key like 'myday:%')
             and exists (select 1 from push_subscriptions s where s.owner = c.user_id and s.reminders));
$$;
