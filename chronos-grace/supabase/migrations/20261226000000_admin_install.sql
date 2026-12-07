-- Admin dashboard: Add to Home Screen. Counts devices (not people's names) at each
-- step, from the app's install_* events, plus how many of the period's active
-- devices opened the app from the Home Screen (app_open carries installed: true).
-- iPhone never reports the install itself; its first open from the icon does.
create or replace function public.admin_install(p_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => least(greatest(p_days, 1), 120));
  result jsonb;
begin
  if public.staff_role() is distinct from 'admin' then
    raise exception 'admins_only' using errcode = '42501';
  end if;
  with ev as (select name, props, device from app_events where device is not null and created_at > since)
  select jsonb_build_object(
    'invited',    (select count(distinct device) from ev where name = 'install_invite_shown'),
    'tapped',     (select count(distinct device) from ev where name = 'install_tapped'),
    'accepted',   (select count(distinct device) from ev where name = 'install_prompt_result' and props->>'outcome' = 'accepted'),
    'dismissed',  (select count(distinct device) from ev where name = 'install_prompt_result' and props->>'outcome' = 'dismissed'),
    'installed',  (select count(distinct device) from ev where name = 'install_done'),
    'first_open', (select count(distinct device) from ev where name = 'install_first_open'),
    'active',     (select count(distinct device) from ev where name = 'app_open'),
    'active_home',(select count(distinct device) from ev where name = 'app_open' and props->>'installed' = 'true')
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_install(integer) from public, anon;
grant execute on function public.admin_install(integer) to authenticated;
