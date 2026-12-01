-- The friend's removal page: who they shared their birthday with, when, and
-- their own birth date (so the page can show their days as stars). Only the
-- holder of the private removal link can read it; it's gone once removed.
create or replace function public.circle_share_info(p_token uuid)
returns table (inviter_name text, invitee_name text, birth_date date, shared_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.inviter_name, i.invitee_name, s.birth_date, s.created_at
  from circle_shared s join circle_invites i on i.id = s.invite_id
  where s.remove_token = p_token;
$$;
revoke all on function public.circle_share_info(uuid) from public;
grant execute on function public.circle_share_info(uuid) to anon, authenticated;
