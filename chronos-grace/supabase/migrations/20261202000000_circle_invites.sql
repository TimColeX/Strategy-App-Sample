-- Circle of Blessings invites: a friend adds their own birth date through a
-- one-use link (valid 30 days). The inviter never receives the year or the
-- day count: only month, day, and whether today is one of the friend's
-- milestone days. The full date stays on the server; the friend can remove it.

create table public.circle_invites (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  inviter_name text not null check (char_length(inviter_name) between 1 and 40),
  invitee_name text not null check (char_length(invitee_name) between 1 and 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_at timestamptz
);
create index circle_invites_owner_idx on public.circle_invites (owner);

create table public.circle_shared (
  invite_id uuid primary key references public.circle_invites (id) on delete cascade,
  birth_date date not null check (birth_date between date '1900-01-01' and current_date),
  remove_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now()
);

alter table public.circle_invites enable row level security;
alter table public.circle_shared enable row level security; -- no policies: reached only through the functions below

create policy "owners create invites" on public.circle_invites
  for insert to authenticated with check (owner = auth.uid());
create policy "owners see own invites" on public.circle_invites
  for select to authenticated using (owner = auth.uid());
create policy "owners delete own invites" on public.circle_invites
  for delete to authenticated using (owner = auth.uid());
grant select, insert, delete on public.circle_invites to authenticated;

-- Same milestone rules as the app (src/lib/milestones.ts), counting days exclusively.
create or replace function public.is_milestone_day(n integer)
returns boolean language plpgsql immutable as $$
declare s text := n::text; up boolean := true; down boolean := true; i integer;
begin
  if n < 1000 then return false; end if;
  if n % 1000 = 0 or n in (11574, 20833, 23148) then return true; end if;
  if s ~ '^(\d)\1+$' then return true; end if;                       -- repeating digits
  for i in 2..length(s) loop
    if substr(s, i, 1)::int <> substr(s, i - 1, 1)::int + 1 then up := false; end if;
    if substr(s, i, 1)::int <> substr(s, i - 1, 1)::int - 1 then down := false; end if;
  end loop;
  if up or down then return true; end if;                             -- sequential digits
  return n >= 1024 and (n & (n - 1)) = 0;                              -- powers of two
end;
$$;

-- Guest (no sign-in): what the invite page shows.
create or replace function public.circle_invite_info(p_id uuid)
returns table (inviter_name text, invitee_name text, status text)
language sql stable security definer set search_path = public as $$
  select i.inviter_name, i.invitee_name,
         case when i.used_at is not null then 'used' when i.expires_at < now() then 'expired' else 'open' end
  from circle_invites i where i.id = p_id;
$$;

-- Guest: add their birth date. Returns the private removal token.
create or replace function public.circle_invite_accept(p_id uuid, p_birth date)
returns uuid language plpgsql security definer set search_path = public as $$
declare tok uuid;
begin
  update circle_invites set used_at = now()
  where id = p_id and used_at is null and expires_at > now();
  if not found then raise exception 'invite_unavailable' using errcode = 'P0001'; end if;
  insert into circle_shared (invite_id, birth_date) values (p_id, p_birth) returning remove_token into tok;
  return tok;
end;
$$;

-- Guest: take their date back at any time.
create or replace function public.circle_share_remove(p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from circle_shared where remove_token = p_token;
  return found;
end;
$$;

-- Owner: month, day and "milestone today" for each shared date. Never the year.
create or replace function public.circle_shared_for_me(p_today date default current_date)
returns table (invite_id uuid, birth_month integer, birth_day integer, milestone_today boolean)
language sql stable security definer set search_path = public as $$
  select s.invite_id,
         extract(month from s.birth_date)::int,
         extract(day from s.birth_date)::int,
         public.is_milestone_day((p_today - s.birth_date)::int)
  from circle_shared s join circle_invites i on i.id = s.invite_id
  where i.owner = auth.uid();
$$;

revoke all on function public.circle_invite_info(uuid), public.circle_invite_accept(uuid, date),
  public.circle_share_remove(uuid), public.circle_shared_for_me(date) from public;
grant execute on function public.circle_invite_info(uuid), public.circle_invite_accept(uuid, date),
  public.circle_share_remove(uuid) to anon, authenticated;
grant execute on function public.circle_shared_for_me(date) to authenticated;
