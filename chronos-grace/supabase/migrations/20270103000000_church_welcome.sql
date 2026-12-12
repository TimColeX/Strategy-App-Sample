-- A leader's first sign-in: noted in the admin's Activity log, and the church site shows a welcome.
drop function if exists public.church_touch();
create function public.church_touch()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  em text := lower(coalesce(auth.jwt() ->> 'email', ''));
  firsts int;
begin
  if em = '' or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then return jsonb_build_object('first', false); end if;
  insert into content_log (content_id, actor, action, detail)
  select l.church_id, em, 'church:first_sign_in', jsonb_build_object('kind', 'church', 'church', c.name, 'name', l.name)
  from church_leaders l join churches c on c.id = l.church_id
  where l.email = em and l.last_seen_at is null;
  get diagnostics firsts = row_count;
  update church_leaders set last_seen_at = now() where email = em;
  return jsonb_build_object('first', firsts > 0);
end;
$$;
revoke all on function public.church_touch() from public, anon;
grant execute on function public.church_touch() to authenticated;
