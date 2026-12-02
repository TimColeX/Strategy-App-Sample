-- Days that matter: up to three future days a person chooses (a wedding, a
-- birth), kept with the rest of their private backup so they follow them to
-- every device, and emailed about a week before and on the day (with the
-- milestone emails, so the same unsubscribe covers them).

alter table public.user_backup
  add column days jsonb not null default '[]'::jsonb check (jsonb_typeof(days) = 'array' and pg_column_size(days) <= 65536),
  add column days_at bigint not null default 0;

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
  where not exists (select 1 from email_log l where l.user_id = c.user_id and l.key = c.key);
$$;

