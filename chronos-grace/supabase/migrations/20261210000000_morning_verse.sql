-- Morning verse notifications, and separate on/off for the evening reminders.
--
-- Each subscribed device can choose a morning time. The phone sends the next
-- two weeks of lines ahead (a title like "Day 12,420 ✦" or "Today's verse ✦"
-- and the verse), because only the phone knows the person's birth date. If an
-- approved verse pick is published for the day, the notification names that
-- verse instead, so it always matches what the app shows.

alter table public.push_subscriptions
  add column reminders boolean not null default true,       -- the evening-before Circle reminders
  add column morning_at time,                               -- local time for the morning verse (null = off)
  add column morning_lines jsonb not null default '[]',     -- [{date, title, body}] for the coming days
  add column morning_last date;                             -- the last local day a morning verse was sent

-- The owner's settings for one device.
create or replace function public.push_settings(p_endpoint text, p_reminders boolean, p_morning_at time, p_lines jsonb default '[]')
returns void language plpgsql security definer set search_path = public as $$
declare clean jsonb;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('date', x->>'date', 'title', left(x->>'title', 80), 'body', left(x->>'body', 240))), '[]')
    into clean
    from (select x from jsonb_array_elements(coalesce(p_lines, '[]')) x
          where (x->>'date') ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(x->>'title', '') <> '' limit 21) t;
  update push_subscriptions set reminders = p_reminders, morning_at = p_morning_at, morning_lines = clean
  where endpoint = p_endpoint and owner = auth.uid();
  if not found then raise exception 'not_subscribed' using errcode = 'P0002'; end if;
end;
$$;

-- For the job: devices whose morning time has come (within three hours, so a
-- late run never sends at lunchtime) and that haven't had today's verse.
create or replace function public.push_take_morning(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text, for_date date, title text, body text)
language sql security definer set search_path = public as $$
  with due as (
    select s.endpoint, (p_now at time zone s.tz)::date as d
    from push_subscriptions s
    where s.morning_at is not null
      and (p_now at time zone s.tz)::time >= s.morning_at
      and (p_now at time zone s.tz)::time < s.morning_at + interval '3 hours'
      and (s.morning_last is null or s.morning_last < (p_now at time zone s.tz)::date)
    for update skip locked
  ), marked as (
    update push_subscriptions s set morning_last = due.d from due where s.endpoint = due.endpoint
    returning s.endpoint, s.p256dh, s.auth, s.morning_lines, due.d
  )
  select m.endpoint, m.p256dh, m.auth, m.d,
    coalesce(line->>'title', 'Today''s verse ✦'),
    case
      when pick.ref is not null then 'Today''s verse is ' || pick.ref || '. Tap to read and listen.'
      else coalesce(line->>'body', 'Your verse for today is ready. Tap to read and listen.')
    end
  from marked m
  left join lateral (select x as line from jsonb_array_elements(m.morning_lines) x where x->>'date' = m.d::text limit 1) l on true
  left join lateral (
    select c.payload->>'ref' as ref from content c
    where c.kind = 'verse_pick' and c.status = 'approved' and c.starts_on = m.d limit 1
  ) pick on true;
$$;

-- Evening reminders and join notices go only to devices that want them.
create or replace function public.push_take_due(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text, for_date date, lines text[])
language sql security definer set search_path = public as $$
  with due as (
    select s.endpoint, s.owner, ((p_now at time zone s.tz)::date + 1) as tomorrow
    from push_subscriptions s
    where s.reminders
      and extract(hour from (p_now at time zone s.tz)) >= 19
      and (s.last_sent_for is null or s.last_sent_for < (p_now at time zone s.tz)::date + 1)
    for update skip locked
  ), marked as (
    update push_subscriptions s set last_sent_for = d.tomorrow from due d where s.endpoint = d.endpoint
    returning s.endpoint, s.p256dh, s.auth, d.owner, d.tomorrow
  )
  select m.endpoint, m.p256dh, m.auth, m.tomorrow,
    array(
      select r.title from circle_reminders r where r.owner = m.owner and r.event_date = m.tomorrow
      union all
      select i.invitee_name || '''s birthday is tomorrow'
      from circle_shared cs join circle_invites i on i.id = cs.invite_id
      where i.owner = m.owner and (
        (extract(month from cs.birth_date) = extract(month from m.tomorrow) and extract(day from cs.birth_date) = extract(day from m.tomorrow))
        -- 29 February birthdays fall on 28 February in other years
        or (extract(month from cs.birth_date) = 2 and extract(day from cs.birth_date) = 29
            and extract(month from m.tomorrow) = 2 and extract(day from m.tomorrow) = 28 and extract(month from m.tomorrow + 1) = 3))
      union all
      select i.invitee_name || ' has a milestone day tomorrow'
      from circle_shared cs join circle_invites i on i.id = cs.invite_id
      where i.owner = m.owner and public.is_milestone_day((m.tomorrow - cs.birth_date)::int)
    )
  from marked m;
$$;

create or replace function public.push_take_joins()
returns table (endpoint text, p256dh text, auth text, invitee_name text)
language sql security definer set search_path = public as $$
  with fresh as (
    update circle_shared cs set owner_notified_at = now()
    from circle_invites i
    where i.id = cs.invite_id and cs.owner_notified_at is null
    returning i.owner, i.invitee_name
  )
  select s.endpoint, s.p256dh, s.auth, f.invitee_name
  from fresh f join push_subscriptions s on s.owner = f.owner and s.reminders;
$$;

revoke all on function public.push_settings(text, boolean, time, jsonb), public.push_take_morning(timestamptz) from public;
grant execute on function public.push_settings(text, boolean, time, jsonb) to authenticated;
grant execute on function public.push_take_morning(timestamptz) to service_role;
