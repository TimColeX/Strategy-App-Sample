-- Circle of Blessings, part 2:
--   1. Day-before reminders by web push (sent around 7 pm local time).
--   2. A notice when an invited friend adds their birthday.
--   5. Group blessings for someone in your Circle (a mosaic with a gift link).
-- (3, inviting back, and 4, several invites at once, need no schema changes.)

-- ---------------------------------------------------------------------------
-- 1. Push subscriptions: one per device, owned by that device's anonymous user.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  tz text not null default 'UTC',
  last_sent_for date,
  created_at timestamptz not null default now()
);
create index push_subscriptions_owner_idx on public.push_subscriptions (owner);
alter table public.push_subscriptions enable row level security;
create policy "owners see own subscriptions" on public.push_subscriptions
  for select to authenticated using (owner = auth.uid());
create policy "owners remove own subscriptions" on public.push_subscriptions
  for delete to authenticated using (owner = auth.uid());
grant select, delete on public.push_subscriptions to authenticated;

-- Subscribe (or move a browser's subscription to this user). Validates the time zone.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_tz text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  perform now() at time zone p_tz; -- raises for an unknown zone
  insert into push_subscriptions (endpoint, owner, p256dh, auth, tz)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_tz)
  on conflict (endpoint) do update set owner = excluded.owner, p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz;
end;
$$;

-- Upcoming days for people whose full birth date only the owner's device knows.
-- The device sends just a date and a line of text ("Ayo's birthday is tomorrow").
create table public.circle_reminders (
  owner uuid not null references auth.users (id) on delete cascade,
  event_date date not null,
  title text not null check (char_length(title) between 1 and 120),
  primary key (owner, event_date, title)
);
alter table public.circle_reminders enable row level security; -- no policies: only through the function below

create or replace function public.circle_reminders_replace(p_items jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 300 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  delete from circle_reminders where owner = auth.uid();
  insert into circle_reminders (owner, event_date, title)
  select distinct auth.uid(), (x->>'date')::date, left(x->>'title', 120)
  from jsonb_array_elements(p_items) x
  where (x->>'date')::date between current_date - 1 and current_date + 400 and coalesce(x->>'title', '') <> '';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- For the reminder job: each device that is past 7 pm local and not yet told
-- about tomorrow, with tomorrow's lines (its own reminders plus friends who
-- shared their birthday through an invite). Marks them as handled.
create or replace function public.push_take_due(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text, for_date date, lines text[])
language sql security definer set search_path = public as $$
  with due as (
    select s.endpoint, s.owner, ((p_now at time zone s.tz)::date + 1) as tomorrow
    from push_subscriptions s
    where extract(hour from (p_now at time zone s.tz)) >= 19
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

-- ---------------------------------------------------------------------------
-- 2. "Ayo added their birthday": the owner is told once.
alter table public.circle_shared add column owner_notified_at timestamptz;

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
  from fresh f join push_subscriptions s on s.owner = f.owner;
$$;

-- ---------------------------------------------------------------------------
-- 5. Group blessing for a Circle member. The organiser owns the mosaic; the
--    person being celebrated opens it with a private gift link on the day.
alter table public.mosaics
  alter column day_number drop not null,
  add column organizer_name text check (char_length(organizer_name) <= 40),
  add column member_key text check (char_length(member_key) <= 64),
  add column gift_token uuid unique;
create index mosaics_member_key_idx on public.mosaics (owner, member_key);

-- The guest page now says who is gathering, and handles birthday capsules (no day number).
drop function public.mosaic_invite(uuid);
create function public.mosaic_invite(p_id uuid)
returns table (honoree_name text, day_number integer, milestone_title text, unlock_at timestamptz, is_open boolean, organizer_name text)
language sql stable security definer set search_path = public as $$
  select m.honoree_name, m.day_number, m.milestone_title, m.unlock_at, m.unlock_at > now(), m.organizer_name
  from mosaics m where m.id = p_id;
$$;
revoke all on function public.mosaic_invite(uuid) from public;
grant execute on function public.mosaic_invite(uuid) to anon, authenticated;

-- What the gift page shows before it opens. Entries (and voice notes) come
-- from the mosaic-gift edge function, which checks the unlock time.
create or replace function public.mosaic_gift_info(p_token uuid)
returns table (id uuid, honoree_name text, day_number integer, milestone_title text, unlock_at timestamptz, organizer_name text)
language sql stable security definer set search_path = public as $$
  select m.id, m.honoree_name, m.day_number, m.milestone_title, m.unlock_at, m.organizer_name
  from mosaics m where m.gift_token = p_token;
$$;

revoke all on function public.push_subscribe(text, text, text, text), public.circle_reminders_replace(jsonb),
  public.push_take_due(timestamptz), public.push_take_joins(), public.mosaic_gift_info(uuid) from public;
grant execute on function public.push_subscribe(text, text, text, text), public.circle_reminders_replace(jsonb) to authenticated;
grant execute on function public.mosaic_gift_info(uuid) to anon, authenticated;
-- push_take_due and push_take_joins: service role only (the reminder job).
grant execute on function public.push_take_due(timestamptz), public.push_take_joins() to service_role;
