-- "Delete my account": removes the caller's account and everything the server
-- holds for it, for good (required by the App Store and Google Play).
--
-- Most rows go with the account (on delete cascade): profile, backup, invites
-- (and the birthdays friends shared through them), reminders, push devices,
-- cards and their signatures, Read Together, gifts, email log. The birthdays
-- this person shared with others are deleted here too, so nobody keeps them.
-- Anonymous usage counts (a random device id, no account) are not linked to
-- the account and stay; the phone forgets its device id when it's erased.
create or replace function public.account_delete()
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return false; end if;
  delete from circle_shared where sharer = me;
  delete from circle_shared_paused where sharer = me;
  delete from auth.users where id = me;
  return true;
end $$;
revoke all on function public.account_delete() from public, anon;
grant execute on function public.account_delete() to authenticated;
