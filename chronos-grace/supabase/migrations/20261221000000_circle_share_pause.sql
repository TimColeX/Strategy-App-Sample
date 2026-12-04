-- "X can see my birthday" as an on/off switch. Off moves the share aside (so
-- every lookup, reminder and email simply stops seeing it); on puts it back.
-- Removing still deletes it for good.
create table if not exists public.circle_shared_paused (like public.circle_shared including defaults including constraints);
alter table public.circle_shared_paused add primary key (invite_id);
alter table public.circle_shared_paused
  add constraint circle_shared_paused_invite_fk foreign key (invite_id) references public.circle_invites (id) on delete cascade;
create unique index if not exists circle_shared_paused_token on public.circle_shared_paused (remove_token);
alter table public.circle_shared_paused enable row level security; -- functions only

create or replace function public.circle_share_pause(p_token uuid, p_pause boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_pause then
    with moved as (delete from circle_shared where remove_token = p_token returning *)
    insert into circle_shared_paused select * from moved;
  else
    with moved as (delete from circle_shared_paused where remove_token = p_token returning *)
    insert into circle_shared select * from moved;
  end if;
  return found;
end $$;
revoke all on function public.circle_share_pause(uuid, boolean) from public;
grant execute on function public.circle_share_pause(uuid, boolean) to anon, authenticated;

create or replace function public.circle_share_remove(p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from circle_shared where remove_token = p_token; get diagnostics n = row_count;
  if n = 0 then delete from circle_shared_paused where remove_token = p_token; get diagnostics n = row_count; end if;
  return n > 0;
end $$;

drop function if exists public.circle_my_shares();
create function public.circle_my_shares()
returns table (inviter_name text, shared_at timestamptz, remove_token uuid, paused boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select i.inviter_name, s.created_at, s.remove_token, false
    from circle_shared s join circle_invites i on i.id = s.invite_id
    where auth.uid() is not null and s.sharer = auth.uid()
    union all
    select i.inviter_name, s.created_at, s.remove_token, true
    from circle_shared_paused s join circle_invites i on i.id = s.invite_id
    where auth.uid() is not null and s.sharer = auth.uid()
  ) x order by 2 desc;
$$;
grant execute on function public.circle_my_shares() to authenticated;

create or replace function public.circle_share_info(p_token uuid)
returns table (inviter_name text, invitee_name text, birth_date date, shared_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.inviter_name, i.invitee_name, s.birth_date, s.created_at
  from (select invite_id, birth_date, created_at, remove_token from circle_shared
        union all select invite_id, birth_date, created_at, remove_token from circle_shared_paused) s
  join circle_invites i on i.id = s.invite_id
  where s.remove_token = p_token;
$$;

create or replace function public.circle_my_shares_set_birth(p_birth date)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer; k integer;
begin
  if auth.uid() is null then return 0; end if;
  if p_birth is null or p_birth < date '1900-01-01' or p_birth > current_date then raise exception 'bad_date' using errcode = '22023'; end if;
  update circle_shared set birth_date = p_birth where sharer = auth.uid() and birth_date <> p_birth;
  get diagnostics n = row_count;
  update circle_shared_paused set birth_date = p_birth where sharer = auth.uid() and birth_date <> p_birth;
  get diagnostics k = row_count;
  return n + k;
end $$;

-- A guest account's paused shares move with it too.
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
  update cards set owner = me where owner = src;
  update push_subscriptions set owner = me where owner = src;
  delete from circle_reminders r where r.owner = src
    and exists (select 1 from circle_reminders x where x.owner = me and x.event_date = r.event_date and x.title = r.title);
  update circle_reminders set owner = me where owner = src;
  if exists (select 1 from reading_share where user_id = me) then delete from reading_share where user_id = src;
  else update reading_share set user_id = me where user_id = src; end if;
  return n;
end $$;
