-- Blessed Giver: a gift to ASTARiNUS puts a violet heart beside the giver's name
-- (pulsing for a week, then still for good) and a spoken thank-you on their next
-- blessing. Only the giver ever sees it; amounts are never shown in the app.
--
-- Gifts arrive two ways:
--   * Stripe: the stripe-webhook function records a completed checkout whose
--     client_reference_id is the giver's account (switched on once Stripe exists).
--   * The admin: gift_record(email) for a gift made another way (a transfer, cash).
create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('stripe', 'admin')),
  stripe_session text unique,           -- one row per Stripe checkout, however often Stripe retries
  amount_cents integer,                 -- for the records only; never shown in the app
  currency text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists gifts_user on public.gifts (user_id, created_at desc);
alter table public.gifts enable row level security; -- functions only

-- The caller's own gifts: when the first and the latest were given.
create or replace function public.gift_mine()
returns table (first_at timestamptz, last_at timestamptz, count integer)
language sql stable security definer set search_path = public as $$
  select min(created_at), max(created_at), count(*)::int from gifts
  where auth.uid() is not null and user_id = auth.uid()
  having count(*) > 0;
$$;
revoke all on function public.gift_mine() from public, anon;
grant execute on function public.gift_mine() to authenticated;

-- Admin only: record a gift for the account with this (confirmed) email.
-- Returns 'ok', or 'not_found' when no account has that email.
create or replace function public.gift_record(p_email text, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if public.staff_role() is distinct from 'admin' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select id into u from auth.users
   where lower(email) = lower(trim(p_email)) and not coalesce(is_anonymous, false)
   order by created_at limit 1;
  if u is null then return 'not_found'; end if;
  insert into gifts (user_id, source, note) values (u, 'admin', nullif(trim(coalesce(p_note, '')), ''));
  return 'ok';
end $$;
revoke all on function public.gift_record(text, text) from public, anon;
grant execute on function public.gift_record(text, text) to authenticated;

-- A guest account's gifts move with it to the email account.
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
  update circle_shared_paused set sharer = me where sharer = src;
  update gifts set user_id = me where user_id = src; get diagnostics k = row_count; n := n + k;
  update cards set owner = me where owner = src;
  update push_subscriptions set owner = me where owner = src;
  delete from circle_reminders r where r.owner = src
    and exists (select 1 from circle_reminders x where x.owner = me and x.event_date = r.event_date and x.title = r.title);
  update circle_reminders set owner = me where owner = src;
  if exists (select 1 from reading_share where user_id = me) then delete from reading_share where user_id = src;
  else update reading_share set user_id = me where user_id = src; end if;
  return n;
end $$;
