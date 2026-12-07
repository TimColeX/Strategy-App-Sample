-- The name a connected person uses for themselves, offered (never applied) in your Circle.
-- Only for "both ways" connections matched by account: they accepted your invite while
-- signed in, and you share with them (an invite of theirs you accepted, not paused;
-- paused shares live in circle_shared_paused, so they don't match here). Returns your
-- invite id and their own profile name; no account ids leave the database.
create or replace function public.circle_their_names()
returns table (invite_id uuid, their_name text)
language sql stable security definer set search_path = public as $$
  select distinct on (mine.id) mine.id, p.name
  from circle_invites mine
  join circle_shared s on s.invite_id = mine.id and s.sharer is not null          -- they accepted your invite
  join circle_invites theirs on theirs.owner = s.sharer                            -- their invites
  join circle_shared s2 on s2.invite_id = theirs.id and s2.sharer = auth.uid()     -- one you accepted (still shared)
  join profiles p on p.user_id = s.sharer
  where auth.uid() is not null and mine.owner = auth.uid()
  order by mine.id, s2.created_at desc;
$$;
revoke all on function public.circle_their_names() from public, anon;
grant execute on function public.circle_their_names() to authenticated;
