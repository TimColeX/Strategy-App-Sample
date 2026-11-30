-- Profiles and email notifications.
--
-- Each person's device signs in anonymously; adding and verifying an email
-- (6-digit code) turns that same account into a real one, so the email can
-- restore it on a new phone. The profile here is what the server needs to send
-- emails: name, birth date, counting style, time zone and email choices.
-- Emails: own milestones (a week before and on the day), the Circle's days
-- (the day before), a Sunday letter, and one "we miss you" note after 14 quiet
-- days (at most once a month). Every email has a one-tap unsubscribe link.

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  birth_date date not null check (birth_date between date '1900-01-01' and current_date),
  inclusive boolean not null default false,
  tz text not null default 'UTC',
  email_milestones boolean not null default true,
  email_circle boolean not null default true,
  email_weekly boolean not null default true,
  email_missyou boolean not null default true,
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "people read their own profile" on public.profiles
  for select to authenticated using (user_id = auth.uid());
create policy "people create their own profile" on public.profiles
  for insert to authenticated with check (user_id = auth.uid());
create policy "people update their own profile" on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

-- Keep the time zone valid and stamp updates.
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  perform now() at time zone new.tz; -- raises for an unknown zone
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.unsubscribe_token := old.unsubscribe_token; end if;
  return new;
end;
$$;
create trigger profiles_guard before insert or update on public.profiles
  for each row execute function public.profiles_guard();

-- Opening the app (once a day is enough) keeps the "we miss you" email away.
create or replace function public.profile_seen()
returns void language sql security definer set search_path = public as $$
  update profiles set last_seen_at = now() where user_id = auth.uid() and last_seen_at < now() - interval '1 hour';
$$;

create table public.email_log (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('milestone', 'circle', 'weekly', 'missyou')),
  key text not null,          -- e.g. 'milestone:20000:week', 'weekly:2026-48'
  sent_at timestamptz not null default now(),
  ok boolean not null default true,
  error text,
  unique (user_id, key)
);
create index email_log_sent_idx on public.email_log (sent_at);
alter table public.email_log enable row level security; -- service role only
grant select, insert, update, delete on public.email_log to service_role;
grant usage on sequence public.email_log_id_seq to service_role;

-- Everything due to be sent now, one row per email, never one already sent.
-- Emails go out from 7 am in each person's own time zone.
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
  where not exists (select 1 from email_log l where l.user_id = c.user_id and l.key = c.key);
$$;

-- The unsubscribe link in every email: turns off one kind, or all.
create or replace function public.email_unsubscribe(p_token uuid, p_kind text default 'all')
returns text language plpgsql security definer set search_path = public as $$
declare who text;
begin
  update profiles set
    email_milestones = case when p_kind in ('all', 'milestone') then false else email_milestones end,
    email_circle     = case when p_kind in ('all', 'circle') then false else email_circle end,
    email_weekly     = case when p_kind in ('all', 'weekly') then false else email_weekly end,
    email_missyou    = case when p_kind in ('all', 'missyou') then false else email_missyou end
  where unsubscribe_token = p_token
  returning name into who;
  return who;
end;
$$;

revoke all on function public.profile_seen(), public.email_due(timestamptz), public.email_unsubscribe(uuid, text) from public;
grant execute on function public.profile_seen() to authenticated;
grant execute on function public.email_unsubscribe(uuid, text) to anon, authenticated;
grant execute on function public.email_due(timestamptz) to service_role;
