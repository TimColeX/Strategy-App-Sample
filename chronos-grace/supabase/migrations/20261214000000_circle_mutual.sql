-- Matching "who can see your birthday" to the people in your Circle by account,
-- not by name. For each of your invites that someone accepted while signed in,
-- this finds your own share with that same account (an invite of theirs that
-- you accepted). Only invite ids and your own share's details come back; no
-- account ids leave the database.
create or replace function public.circle_mutual()
returns table (invite_id uuid, remove_token uuid, shared_at timestamptz)
language sql stable security definer set search_path = public as $$
  select distinct on (mine.id) mine.id, s2.remove_token, s2.created_at
  from circle_invites mine
  join circle_shared s on s.invite_id = mine.id and s.sharer is not null          -- they accepted your invite
  join circle_invites theirs on theirs.owner = s.sharer                            -- their invites
  join circle_shared s2 on s2.invite_id = theirs.id and s2.sharer = auth.uid()     -- one you accepted
  where auth.uid() is not null and mine.owner = auth.uid()
  order by mine.id, s2.created_at desc;
$$;
revoke all on function public.circle_mutual() from public;
grant execute on function public.circle_mutual() to authenticated;
