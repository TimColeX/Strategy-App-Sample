-- Churches: each church has leaders who post announcements to the people who
-- follow it, on the church site (astarinus.com/church). The main admin adds
-- churches, can pause one and can take a post down. Text only: no recordings.
--
-- Following from the app is not switched on yet; church_follows exists so the
-- counts work from day one.

create table public.churches (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  city text not null default '' check (char_length(city) <= 40),
  sign_as text not null default '' check (char_length(sign_as) <= 60),   -- e.g. "Pastor Ade · Grace Chapel"
  word text not null default '' check (char_length(word) <= 200),        -- "A word from your pastor"
  word_updated_at timestamptz,
  status text not null default 'active' check (status in ('active', 'paused')),
  created_by text default public.staff_email(),
  created_at timestamptz not null default now()
);

create table public.church_leaders (
  church_id uuid not null references public.churches (id) on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%' and char_length(email) <= 120),
  name text not null default '' check (char_length(name) <= 60),
  added_by text,
  added_at timestamptz not null default now(),
  last_seen_at timestamptz,   -- first and latest sign-in on the church site; null = invited, not in yet
  primary key (church_id, email)
);
create index church_leaders_email_idx on public.church_leaders (email);

create table public.church_posts (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  body text not null default '' check (char_length(body) <= 160),
  ref text check (char_length(ref) <= 40),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'live' check (status in ('live', 'ended', 'taken_down')),
  author_email text not null default public.staff_email(),
  taken_down_by text,
  taken_down_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 60)
);
create index church_posts_church_idx on public.church_posts (church_id, starts_on desc);

create table public.church_follows (
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (church_id, user_id)
);

-- The churches the caller leads: a signed-in, email-verified (not anonymous) leader.
create or replace function public.my_churches()
returns setof uuid language sql stable security definer set search_path = public as $$
  select l.church_id from church_leaders l
  where l.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    and l.email <> ''
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;
revoke all on function public.my_churches() from public;
grant execute on function public.my_churches() to authenticated;

alter table public.churches enable row level security;
alter table public.church_leaders enable row level security;
alter table public.church_posts enable row level security;
alter table public.church_follows enable row level security;

-- Churches: leaders see and edit their own (name, city, signature, word); the admin does everything.
create policy "leaders and admin read churches" on public.churches for select to authenticated
  using (id in (select public.my_churches()) or public.staff_role() = 'admin');
create policy "leaders and admin edit churches" on public.churches for update to authenticated
  using (id in (select public.my_churches()) or public.staff_role() = 'admin')
  with check (id in (select public.my_churches()) or public.staff_role() = 'admin');
create policy "admin adds churches" on public.churches for insert to authenticated with check (public.staff_role() = 'admin');
create policy "admin removes churches" on public.churches for delete to authenticated using (public.staff_role() = 'admin');

-- Leaders: a church's leaders see each other and can invite or remove others (not themselves).
create policy "leaders and admin read leaders" on public.church_leaders for select to authenticated
  using (church_id in (select public.my_churches()) or public.staff_role() = 'admin');
create policy "leaders and admin add leaders" on public.church_leaders for insert to authenticated
  with check (church_id in (select public.my_churches()) or public.staff_role() = 'admin');
create policy "leaders and admin remove leaders" on public.church_leaders for delete to authenticated
  using (public.staff_role() = 'admin' or (church_id in (select public.my_churches()) and email <> public.staff_email()));

-- Posts: leaders write their church's posts; the admin reads all and can take one down.
create policy "leaders and admin read posts" on public.church_posts for select to authenticated
  using (church_id in (select public.my_churches()) or public.staff_role() = 'admin');
create policy "leaders post" on public.church_posts for insert to authenticated
  with check (church_id in (select public.my_churches()));
create policy "leaders and admin edit posts" on public.church_posts for update to authenticated
  using (church_id in (select public.my_churches()) or public.staff_role() = 'admin')
  with check (church_id in (select public.my_churches()) or public.staff_role() = 'admin');

-- Follows: each person manages only their own (used once following is switched on).
create policy "own follows" on public.church_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.churches, public.church_leaders, public.church_posts, public.church_follows to authenticated;

-- Guard rails ------------------------------------------------------------------
create or replace function public.church_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare actor text := public.staff_email();
begin
  if tg_op = 'UPDATE' then
    if public.staff_role() is distinct from 'admin' then
      new.slug := old.slug; new.status := old.status;
    end if;
    new.created_by := old.created_by; new.created_at := old.created_at;
    if new.word is distinct from old.word then new.word_updated_at := now(); end if;
    if new.status <> old.status then
      insert into content_log (content_id, actor, action, detail)
      values (new.id, actor, 'church:' || case when new.status = 'paused' then 'paused' else 'resumed' end, jsonb_build_object('kind', 'church', 'church', new.name));
    end if;
  else
    new.created_by := actor;
    insert into content_log (content_id, actor, action, detail)
    values (new.id, actor, 'church:added', jsonb_build_object('kind', 'church', 'church', new.name));
  end if;
  return new;
end;
$$;
create trigger church_guard before insert or update on public.churches
  for each row execute function public.church_guard();

create or replace function public.church_leader_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(btrim(new.email));
  new.added_by := public.staff_email();
  new.last_seen_at := null;
  return new;
end;
$$;
create trigger church_leader_guard before insert on public.church_leaders
  for each row execute function public.church_leader_guard();

create or replace function public.church_post_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor text := public.staff_email();
  is_admin boolean := coalesce(public.staff_role() = 'admin', false);
  active boolean;
begin
  if tg_op = 'INSERT' then
    new.author_email := actor; new.status := 'live'; new.taken_down_by := null; new.taken_down_at := null;
    new.created_at := now(); new.updated_at := now();
  else
    new.church_id := old.church_id; new.author_email := old.author_email; new.created_at := old.created_at; new.updated_at := now();
    if is_admin and new.church_id not in (select public.my_churches()) then
      -- The admin only changes whether a post is taken down.
      new.title := old.title; new.body := old.body; new.ref := old.ref; new.starts_on := old.starts_on; new.ends_on := old.ends_on;
      if new.status not in ('taken_down') then new.status := case when old.status = 'taken_down' then 'live' else old.status end; end if;
    else
      if old.status = 'taken_down' then raise exception 'taken_down'; end if;
      if new.status = 'taken_down' then new.status := old.status; end if;
    end if;
    if new.status = 'taken_down' and old.status <> 'taken_down' then new.taken_down_by := actor; new.taken_down_at := now();
    elsif new.status <> 'taken_down' then new.taken_down_by := null; new.taken_down_at := null;
    else new.taken_down_by := old.taken_down_by; new.taken_down_at := old.taken_down_at; end if;
  end if;
  if not is_admin then
    select c.status = 'active' into active from churches c where c.id = new.church_id;
    if not coalesce(active, false) then raise exception 'church_paused'; end if;
  end if;
  insert into content_log (content_id, actor, action, detail)
  values (new.id, actor, 'church_post:' || case when tg_op = 'INSERT' then 'posted' else
      case when new.status = 'taken_down' and old.status <> 'taken_down' then 'taken_down'
           when new.status <> 'taken_down' and old.status = 'taken_down' then 'restored'
           when new.status = 'ended' and old.status <> 'ended' then 'ended' else 'edited' end end,
    jsonb_build_object('kind', 'church_post', 'church', (select name from churches where id = new.church_id), 'payload', jsonb_build_object('title', new.title)));
  return new;
end;
$$;
create trigger church_post_guard before insert or update on public.church_posts
  for each row execute function public.church_post_guard();

-- Functions --------------------------------------------------------------------

-- Admin: add a church and its first leader in one step; the address is made from name and city.
create or replace function public.admin_add_church(p_name text, p_city text, p_leader_name text, p_leader_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare base text; s text; n int := 1; cid uuid; e text := lower(btrim(coalesce(p_leader_email, '')));
begin
  if public.staff_role() is distinct from 'admin' then raise exception 'admins_only'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'name_needed'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_needed'; end if;
  base := trim(both '-' from regexp_replace(lower(btrim(p_name) || ' ' || btrim(coalesce(p_city, ''))), '[^a-z0-9]+', '-', 'g'));
  base := left(coalesce(nullif(base, ''), 'church'), 50);
  if char_length(base) < 3 then base := base || '-church'; end if;
  s := base;
  while exists (select 1 from churches where slug = s) loop n := n + 1; s := base || '-' || n; end loop;
  insert into churches (slug, name, city, sign_as)
  values (s, btrim(p_name), btrim(coalesce(p_city, '')),
          left(concat_ws(' · ', nullif(btrim(coalesce(p_leader_name, '')), ''), btrim(p_name)), 60))
  returning id into cid;
  insert into church_leaders (church_id, email, name) values (cid, e, left(btrim(coalesce(p_leader_name, '')), 60));
  return jsonb_build_object('id', cid, 'slug', s);
end;
$$;

-- Admin: every church with its leaders, followers and posts this week.
create or replace function public.admin_churches()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.staff_role() is distinct from 'admin' then raise exception 'admins_only'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'slug', c.slug, 'name', c.name, 'city', c.city, 'status', c.status, 'created_at', c.created_at, 'sign_as', c.sign_as,
      'followers', (select count(*) from church_follows f where f.church_id = c.id),
      'posts_7', (select count(*) from church_posts p where p.church_id = c.id and p.created_at > now() - interval '7 days'),
      'leaders', coalesce((select jsonb_agg(jsonb_build_object('email', l.email, 'name', l.name, 'last_seen_at', l.last_seen_at) order by l.added_at)
                          from church_leaders l where l.church_id = c.id), '[]'::jsonb)
    ) order by c.status, c.name)
    from churches c), '[]'::jsonb);
end;
$$;

-- Church site: followers of one of the caller's churches (admin may ask too).
create or replace function public.church_stats(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (p_church in (select public.my_churches()) or public.staff_role() = 'admin') then raise exception 'not_a_leader'; end if;
  return jsonb_build_object(
    'followers', (select count(*) from church_follows where church_id = p_church),
    'new_7', (select count(*) from church_follows where church_id = p_church and created_at > now() - interval '7 days'));
end;
$$;

-- Church site: note that this leader has signed in (the admin sees Invited → Active).
create or replace function public.church_touch()
returns void language sql security definer set search_path = public as $$
  update church_leaders set last_seen_at = now()
  where email = lower(coalesce(auth.jwt() ->> 'email', '')) and email <> ''
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

revoke all on function public.admin_add_church(text, text, text, text), public.admin_churches(), public.church_stats(uuid), public.church_touch() from public, anon;
grant execute on function public.admin_add_church(text, text, text, text), public.admin_churches(), public.church_stats(uuid), public.church_touch() to authenticated;
