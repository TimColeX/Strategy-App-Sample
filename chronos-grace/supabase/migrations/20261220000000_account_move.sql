-- When a phone has been using a guest account (signed out without noticing)
-- and then signs in with its email, carry the guest's Circle links across, so
-- invites sent and birthdays shared from that phone stay connected.
--
-- 1. While still the guest: account_move_start() gives a one-time code.
-- 2. Signed in with the email: account_move_finish(code) moves everything.
-- The code proves the same phone held the guest account; it lasts a day.
create table if not exists public.account_moves (
  code uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.account_moves enable row level security; -- functions only

create or replace function public.account_move_start()
returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then return null; end if;
  delete from account_moves where from_user = auth.uid() or created_at < now() - interval '1 day';
  insert into account_moves (from_user) values (auth.uid()) returning code into c;
  return c;
end $$;

create or replace function public.account_move_finish(p_code uuid)
returns int language plpgsql security definer set search_path = public as $$
declare src uuid; me uuid := auth.uid(); n int := 0; k int;
begin
  if me is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then return 0; end if;
  delete from account_moves where code = p_code and created_at > now() - interval '1 day' returning from_user into src;
  if src is null or src = me then return 0; end if;
  if not exists (select 1 from auth.users where id = src and is_anonymous) then return 0; end if;

  update circle_invites set owner = me where owner = src; get diagnostics k = row_count; n := n + k;
  update circle_shared set sharer = me where sharer = src; get diagnostics k = row_count; n := n + k;
  update cards set owner = me where owner = src;
  update push_subscriptions set owner = me where owner = src;
  delete from circle_reminders r where r.owner = src
    and exists (select 1 from circle_reminders x where x.owner = me and x.event_date = r.event_date and x.title = r.title);
  update circle_reminders set owner = me where owner = src;
  if exists (select 1 from reading_share where user_id = me) then delete from reading_share where user_id = src;
  else update reading_share set user_id = me where user_id = src; end if;
  return n;
end $$;

revoke all on function public.account_move_start() from public, anon;
revoke all on function public.account_move_finish(uuid) from public, anon;
grant execute on function public.account_move_start() to authenticated;
grant execute on function public.account_move_finish(uuid) to authenticated;
