-- Away notes become a short series: one after 14 quiet days, a second after
-- 45, a kind last one after 90, then nothing until the person comes back.
-- (Before: one a month for as long as they were away.)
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
    -- Away notes: three at most (after 14, 45 and 90 quiet days), then silence
    -- until they open the app again, which starts the series afresh.
    select pe.user_id, pe.email, pe.name, 'missyou',
           'missyou:' || s.stage || ':' || to_char(pe.last_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24MI'),
           jsonb_build_object('stage', s.stage, 'away_days', a.away,
             'bible_pct', coalesce(round(100.0 * (select count(*) from jsonb_object_keys(
                 case when jsonb_typeof(b.progress->'done') = 'object' then b.progress->'done' else '{}'::jsonb end) k
               where k ~ '^\d+:\d+$') / 1189, 1), 0),
             'milestone_in', (select min(g) from generate_series(1, 60) g where public.is_milestone_day(pe.day_n + g)))
    from people pe
    left join user_backup b on b.user_id = pe.user_id
    cross join lateral (
      select (pe.today - (pe.last_seen_at at time zone pe.tz)::date) as away,
             (select count(*) from email_log l
               where l.user_id = pe.user_id and l.kind = 'missyou' and l.sent_at > pe.last_seen_at)::int as sent
    ) a
    cross join lateral (select a.sent + 1 as stage) s
    where pe.email_missyou and s.stage <= 3
      and a.away >= case s.stage when 1 then 14 when 2 then 45 else 90 end
      and not exists (select 1 from email_log l where l.user_id = pe.user_id and l.kind = 'missyou' and l.sent_at > p_now - interval '20 days')
  )
  select c.user_id, c.email, c.name, c.kind, c.key, c.data || jsonb_build_object('unsubscribe', p.unsubscribe_token)
  from candidates c join profiles p on p.user_id = c.user_id
  where not exists (select 1 from email_log l where l.user_id = c.user_id and l.key = c.key)
    -- Push is free: when a phone already gets the evening reminders, the Circle's
    -- days and the days that matter come that way, not by email.
    and not ((c.kind = 'circle' or c.key like 'myday:%')
             and exists (select 1 from push_subscriptions s where s.owner = c.user_id and s.reminders));
$$;
