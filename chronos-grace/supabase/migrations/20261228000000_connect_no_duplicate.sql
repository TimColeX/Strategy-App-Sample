-- Accepting a connect link with "add them back": if the sender's account is already in your
-- Circle (you invited them and they shared while signed in), link to that entry instead of
-- adding them a second time under the name on their invite.
create or replace function public.circle_connect_accept(p_id uuid, p_birth date, p_back boolean, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare inv circle_invites; tok uuid; back_id uuid; back_birth date; already boolean := false;
begin
  if auth.uid() is null then raise exception 'sign_in_needed' using errcode = 'P0001'; end if;
  if p_birth is null or p_birth < date '1900-01-01' or p_birth > current_date then raise exception 'bad_date' using errcode = '22023'; end if;
  update circle_invites set used_at = now()
  where id = p_id and used_at is null and expires_at > now()
  returning * into inv;
  if not found then raise exception 'invite_unavailable' using errcode = 'P0001'; end if;
  if inv.owner = auth.uid() then raise exception 'own_invite' using errcode = 'P0001'; end if;
  insert into circle_shared (invite_id, birth_date, sharer) values (p_id, p_birth, auth.uid()) returning remove_token into tok;
  if p_back then
    select mine.id, s.birth_date into back_id, back_birth
    from circle_invites mine join circle_shared s on s.invite_id = mine.id
    where mine.owner = auth.uid() and s.sharer = inv.owner
    order by s.created_at limit 1;
    already := back_id is not null;
    if not already and inv.inviter_birth is not null then
      insert into circle_invites (owner, inviter_name, invitee_name, used_at, connect)
      values (auth.uid(), left(coalesce(nullif(trim(p_name), ''), inv.invitee_name), 40), inv.inviter_name, now(), true)
      returning id into back_id;
      insert into circle_shared (invite_id, birth_date, sharer) values (back_id, inv.inviter_birth, inv.owner);
      back_birth := inv.inviter_birth;
    end if;
  end if;
  return jsonb_build_object(
    'token', tok, 'back_invite', back_id, 'already', already,
    'back_month', case when back_id is not null then extract(month from back_birth)::int end,
    'back_day', case when back_id is not null then extract(day from back_birth)::int end);
end;
$$;
revoke all on function public.circle_connect_accept(uuid, date, boolean, text) from public, anon;
grant execute on function public.circle_connect_accept(uuid, date, boolean, text) to authenticated;
