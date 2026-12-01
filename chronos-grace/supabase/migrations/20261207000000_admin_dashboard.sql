-- Admin dashboard: anonymous usage counts and one admin-only summary.
--
-- The app records a few events with a random device id (no name, account or
-- content): app_open (once a day per device), blessing_played, share.
-- "People" are devices until email sign-up is on.
-- admin_dashboard() returns everything the dashboard shows, computed in the
-- admin's own time zone, and refuses anyone who isn't an active admin.

alter table public.app_events add column device text check (device ~ '^[a-z0-9-]{8,40}$');
-- Events from the app always carry the server's time (no back- or forward-dating).
create or replace function public.app_events_stamp()
returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then new.created_at := now(); end if;
  return new;
end;
$$;
create trigger app_events_stamp before insert on public.app_events for each row execute function public.app_events_stamp();

create index app_events_name_time_idx on public.app_events (name, created_at);
create index app_events_device_idx on public.app_events (device) where device is not null;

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
    from app_events where device is not null and created_at > now() - interval '120 days'
  ),
  opens as (select distinct device, d from ev where name = 'app_open'),
  first_seen as (
    select device, min(d) as d0 from (
      select device, d from opens
      union all
      -- devices first seen before the 120-day window
      select device, (min(created_at) at time zone p_tz)::date from app_events where name = 'app_open' and device is not null group by device
    ) x group by device
  ),
  days30 as (select generate_series(today - 29, today, interval '1 day')::date as d),
  days14 as (select generate_series(today - 13, today, interval '1 day')::date as d),
  weeks12 as (select generate_series(wk - 77, wk, interval '7 days')::date as w),
  weeks8 as (select generate_series(wk - 49, wk, interval '7 days')::date as w),
  weeks6 as (select generate_series(wk - 35, wk, interval '7 days')::date as w)
  select jsonb_build_object(
    'today', today,
    'counting_since', (select min((created_at at time zone p_tz)::date) from app_events where device is not null),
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
