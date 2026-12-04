-- Connect someone you added yourself. You send them a private link (a Circle
-- invite marked "connect"). They type their own birthday (never shown the one
-- you typed) and, in one tap, can add you to their Circle too, so you're in each
-- other's Circle (birthdays both ways, Read Together).
--
-- The year you typed (year_hint) is never shown to them, and theirs is never
-- shown to you: the server only says whether the two years match (year_ok), so
-- your app keeps your day count when you had it right and quietly drops your
-- year when you didn't.

alter table public.circle_invites
  add column if not exists connect boolean not null default false,
  add column if not exists year_hint smallint check (year_hint between 1900 and 2100),
  add column if not exists inviter_birth date check (inviter_birth between date '1900-01-01' and current_date); -- set when you let them see yours (month and day only, as with any share)

-- What the link page shows: names, status, whether it's a connect link and whether it can add you back.
drop function if exists public.circle_invite_info(uuid);
create function public.circle_invite_info(p_id uuid)
returns table (inviter_name text, invitee_name text, status text, connect boolean, can_add_back boolean)
language sql stable security definer set search_path = public as $$
  select i.inviter_name, i.invitee_name,
         case when i.used_at is not null then 'used' when i.expires_at < now() then 'expired' else 'open' end,
         i.connect, i.inviter_birth is not null
  from circle_invites i where i.id = p_id;
$$;
revoke all on function public.circle_invite_info(uuid) from public;
grant execute on function public.circle_invite_info(uuid) to anon, authenticated;

-- Accept a connect link (signed in: this phone's account). With p_back, the person
-- who sent it is added to your Circle too: an invite of yours, already shared
-- with their birthday (month and day only reach you).
create or replace function public.circle_connect_accept(p_id uuid, p_birth date, p_back boolean, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare inv circle_invites; tok uuid; back_id uuid;
begin
  if auth.uid() is null then raise exception 'sign_in_needed' using errcode = 'P0001'; end if;
  if p_birth is null or p_birth < date '1900-01-01' or p_birth > current_date then raise exception 'bad_date' using errcode = '22023'; end if;
  update circle_invites set used_at = now()
  where id = p_id and used_at is null and expires_at > now()
  returning * into inv;
  if not found then raise exception 'invite_unavailable' using errcode = 'P0001'; end if;
  if inv.owner = auth.uid() then raise exception 'own_invite' using errcode = 'P0001'; end if;
  insert into circle_shared (invite_id, birth_date, sharer) values (p_id, p_birth, auth.uid()) returning remove_token into tok;
  if p_back and inv.inviter_birth is not null then
    insert into circle_invites (owner, inviter_name, invitee_name, used_at, connect)
    values (auth.uid(), left(coalesce(nullif(trim(p_name), ''), inv.invitee_name), 40), inv.inviter_name, now(), true)
    returning id into back_id;
    insert into circle_shared (invite_id, birth_date, sharer) values (back_id, inv.inviter_birth, inv.owner);
  end if;
  return jsonb_build_object(
    'token', tok, 'back_invite', back_id,
    'back_month', case when back_id is not null then extract(month from inv.inviter_birth)::int end,
    'back_day', case when back_id is not null then extract(day from inv.inviter_birth)::int end);
end;
$$;
revoke all on function public.circle_connect_accept(uuid, date, boolean, text) from public;
grant execute on function public.circle_connect_accept(uuid, date, boolean, text) to authenticated;

-- Owner: month, day, "milestone today", and (for connect links) whether the year you typed was right,
-- plus the name on your own invite (connections made in another browser are added to your Circle).
drop function if exists public.circle_shared_for_me(date);
create function public.circle_shared_for_me(p_today date default current_date)
returns table (invite_id uuid, birth_month integer, birth_day integer, milestone_today boolean, year_ok boolean, connect boolean, name text)
language sql stable security definer set search_path = public as $$
  select s.invite_id,
         extract(month from s.birth_date)::int,
         extract(day from s.birth_date)::int,
         public.is_milestone_day((p_today - s.birth_date)::int),
         case when i.year_hint is null then null else extract(year from s.birth_date)::int = i.year_hint end,
         i.connect, i.invitee_name -- so a connection made from another browser still appears in your Circle
  from circle_shared s join circle_invites i on i.id = s.invite_id
  where i.owner = auth.uid();
$$;
revoke all on function public.circle_shared_for_me(date) from public;
grant execute on function public.circle_shared_for_me(date) to authenticated;
