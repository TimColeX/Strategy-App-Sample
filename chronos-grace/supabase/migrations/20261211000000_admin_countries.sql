-- Admin dashboard: people per country. The app adds a two-letter country code
-- (from Cloudflare, by connection) to its once-a-day app_open event; nothing
-- finer is kept. A device seen in two countries in the period counts in both.
-- Devices whose opens carry no country (older app versions) count as null.
create or replace function public.admin_countries(p_days integer default 30)
returns table (country text, people bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.staff_role() is distinct from 'admin' then
    raise exception 'admins_only' using errcode = '42501';
  end if;
  return query
    with opens as (
      select device, case when props->>'country' ~ '^[A-Za-z]{2}$' then upper(props->>'country') end as c
      from app_events
      where name = 'app_open' and device is not null
        and created_at > now() - make_interval(days => least(greatest(p_days, 1), 120))
    ), known as (
      select o.c, count(distinct o.device) as n from opens o where o.c is not null group by o.c
    ), unknown as (
      -- only devices never seen with a country in the period
      select count(distinct o.device) as n from opens o
      where o.c is null and not exists (select 1 from opens k where k.device = o.device and k.c is not null)
    )
    select k.c, k.n from known k
    union all
    select null, u.n from unknown u where u.n > 0
    order by 2 desc;
end;
$$;
revoke all on function public.admin_countries(integer) from public;
grant execute on function public.admin_countries(integer) to authenticated;
