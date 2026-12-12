-- Admin dashboard: songs listened to. The app's Songs tab and the astarinus.com/songs
-- page send "song_listened" once a song has played for 30 seconds ({ song, title,
-- where: "app" | "page" }). People are counted by device (a random id), never by name.
create or replace function public.admin_songs(p_days integer default 7, p_tz text default 'UTC')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  today date;
  since timestamptz := now() - make_interval(days => least(greatest(p_days, 1), 60));
  result jsonb;
begin
  if public.staff_role() is distinct from 'admin' then
    raise exception 'admins_only' using errcode = '42501';
  end if;
  perform now() at time zone p_tz; -- raises for an unknown zone
  today := (now() at time zone p_tz)::date;
  with ev as (
    select (created_at at time zone p_tz)::date as d, created_at, device, props
    from app_events where name = 'song_listened' and created_at > now() - interval '60 days'
  ), days14 as (select (today - g)::date as d from generate_series(0, 13) g)
  select jsonb_build_object(
    -- [day, people, plays], last 14 days
    'by_day', (select jsonb_agg(jsonb_build_array(dd.d,
                 (select count(distinct device) from ev e where e.d = dd.d),
                 (select count(*) from ev e where e.d = dd.d)) order by dd.d) from days14 dd),
    'people', (select count(distinct device) from ev where created_at > since),
    'plays',  (select count(*) from ev where created_at > since),
    'songs',  coalesce((select jsonb_agg(jsonb_build_object('song', song, 'title', title, 'plays', plays, 'people', people) order by plays desc, title)
                from (select props->>'song' as song, max(props->>'title') as title, count(*) as plays, count(distinct device) as people
                      from ev where created_at > since and props->>'song' is not null group by 1) s), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_songs(integer, text) from public, anon;
grant execute on function public.admin_songs(integer, text) to authenticated;
