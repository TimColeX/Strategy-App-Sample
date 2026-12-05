-- Sharing your birthday with someone who invited you, when you already use
-- aSTARinUS. The share is linked to your account (sharer), so your own app can
-- list who you share with, let you stop sharing, and keep the date in step
-- when you correct your birth date. Guests without an account are unchanged.

alter table public.circle_shared add column sharer uuid references auth.users (id) on delete set null;
create index circle_shared_sharer_idx on public.circle_shared (sharer) where sharer is not null;

-- Accept an invite (as before). When the person is signed in (an account, or this
-- phone's anonymous one), the share is linked to them.
create or replace function public.circle_invite_accept(p_id uuid, p_birth date)
returns uuid language plpgsql security definer set search_path = public as $$
declare tok uuid;
begin
  update circle_invites set used_at = now()
  where id = p_id and used_at is null and expires_at > now();
  if not found then raise exception 'invite_unavailable' using errcode = 'P0001'; end if;
  insert into circle_shared (invite_id, birth_date, sharer) values (p_id, p_birth, auth.uid()) returning remove_token into tok;
  return tok;
end;
$$;

-- Your own app: who you share your birthday with.
create or replace function public.circle_my_shares()
returns table (inviter_name text, shared_at timestamptz, remove_token uuid)
language sql stable security definer set search_path = public as $$
  select i.inviter_name, s.created_at, s.remove_token
  from circle_shared s join circle_invites i on i.id = s.invite_id
  where auth.uid() is not null and s.sharer = auth.uid()
  order by s.created_at desc;
$$;

-- You corrected your birth date: everyone you share with follows.
create or replace function public.circle_my_shares_set_birth(p_birth date)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then return 0; end if;
  if p_birth is null or p_birth < date '1900-01-01' or p_birth > current_date then raise exception 'bad_date' using errcode = '22023'; end if;
  update circle_shared set birth_date = p_birth where sharer = auth.uid() and birth_date <> p_birth;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.circle_my_shares(), public.circle_my_shares_set_birth(date) from public;
grant execute on function public.circle_my_shares(), public.circle_my_shares_set_birth(date) to authenticated;
grant execute on function public.circle_invite_accept(uuid, date) to anon, authenticated;
