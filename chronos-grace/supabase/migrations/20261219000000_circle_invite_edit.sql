-- Fix a mistake in someone you added, while their link is still waiting.
-- Only the owner, and only before the link is used: once they've answered,
-- their birthday is theirs, and the year check can't be re-run (so the year
-- can't be found by guessing again and again).
create or replace function public.circle_invite_edit(p_id uuid, p_name text, p_year int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  update circle_invites
     set invitee_name = coalesce(nullif(left(trim(p_name), 40), ''), invitee_name),
         year_hint = case when connect then (case when p_year between 1900 and 2100 then p_year end) else year_hint end
   where id = p_id and owner = auth.uid() and used_at is null;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.circle_invite_edit(uuid, text, int) from public, anon;
grant execute on function public.circle_invite_edit(uuid, text, int) to authenticated;
