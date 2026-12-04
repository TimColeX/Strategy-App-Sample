-- Read Together: people in each other's Circle (mutual, through invites) can see
-- how far through the Bible the other is and which days they read lately. Only
-- for people who turned it on, and only while the viewer has it on too. Never
-- which chapters. One tiny row per person who shares; the app writes it only
-- after they finish a chapter, and reads it at most every few hours.

create table public.reading_share (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  percent real not null check (percent between 0 and 100),
  chapters smallint not null check (chapters between 0 and 1189),
  days_total integer not null check (days_total between 0 and 100000),
  recent date[] not null default '{}' check (cardinality(recent) <= 14), -- reading days, last two weeks (reader's own calendar)
  updated_at timestamptz not null default now()
);
alter table public.reading_share enable row level security; -- no policies: reached only through the functions below

create or replace function public.reading_share_set(p_percent real, p_chapters integer, p_days integer, p_recent date[])
returns void language sql security definer set search_path = public as $$
  insert into reading_share (user_id, percent, chapters, days_total, recent)
  select auth.uid(), greatest(0, least(100, p_percent)), greatest(0, least(1189, p_chapters)), greatest(0, p_days),
         coalesce((select array_agg(d order by d) from (select distinct d from unnest(p_recent) d order by d desc limit 14) x), '{}')
  where auth.uid() is not null
  on conflict (user_id) do update set percent = excluded.percent, chapters = excluded.chapters,
    days_total = excluded.days_total, recent = excluded.recent, updated_at = now();
$$;

create or replace function public.reading_share_off()
returns void language sql security definer set search_path = public as $$
  delete from reading_share where user_id = auth.uid();
$$;

-- Everyone mutual with you (by your invite they accepted, and theirs you accepted).
-- joined and the numbers come back only when you share too; otherwise just the list,
-- so the app can offer Read Together. No account ids leave the database.
create or replace function public.reading_circle()
returns table (invite_id uuid, joined boolean, percent real, chapters smallint, days_total integer, recent date[])
language sql stable security definer set search_path = public as $$
  with me as (select exists (select 1 from reading_share where user_id = auth.uid()) as on_),
  mutual as (
    select distinct on (mine.id) mine.id as invite_id, s.sharer as other
    from circle_invites mine
    join circle_shared s on s.invite_id = mine.id and s.sharer is not null and s.sharer <> auth.uid()
    join circle_invites theirs on theirs.owner = s.sharer
    join circle_shared s2 on s2.invite_id = theirs.id and s2.sharer = auth.uid()
    where auth.uid() is not null and mine.owner = auth.uid()
    order by mine.id
  )
  select m.invite_id, (me.on_ and r.user_id is not null),
         case when me.on_ then r.percent end, case when me.on_ then r.chapters end,
         case when me.on_ then r.days_total end, case when me.on_ then r.recent end
  from mutual m cross join me left join reading_share r on r.user_id = m.other;
$$;

revoke all on function public.reading_share_set(real, integer, integer, date[]) from public;
revoke all on function public.reading_share_off() from public;
revoke all on function public.reading_circle() from public;
grant execute on function public.reading_share_set(real, integer, integer, date[]) to authenticated;
grant execute on function public.reading_share_off() to authenticated;
grant execute on function public.reading_circle() to authenticated;
