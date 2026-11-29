-- DayStarius admin: staff (admin + invited pastors) write content; only the
-- admin approves. The app reads approved content through one function.
--
-- Bootstrap the first admin once, in the SQL editor:
--   insert into public.staff (email, role, display_name) values ('<your email>', 'admin', '<your name>');
-- Staff sign in with an email link (Supabase Auth, email provider enabled).

create table public.staff (
  email text primary key check (email = lower(email) and email like '%@%'),
  role text not null check (role in ('admin', 'pastor')),
  display_name text not null default '' check (char_length(display_name) <= 60),
  credit_name text check (char_length(credit_name) <= 60),   -- e.g. "Pastor Ade, Lagos"
  active boolean not null default true,
  invited_by text,
  created_at timestamptz not null default now()
);

-- Who is calling: a signed-in, email-verified (non-anonymous) staff member.
create or replace function public.staff_role()
returns text language sql stable security definer set search_path = public as $$
  select s.role from staff s
  where s.active
    and s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;
create or replace function public.staff_email()
returns text language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create table public.content (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('verse_pick', 'announcement', 'blessing_line')),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected', 'retired')),
  author_email text not null default public.staff_email(),
  payload jsonb not null,
  starts_on date,            -- verse pick: the day; announcement: first day
  ends_on date,              -- announcement: last day
  show_credit boolean not null default false,
  review_note text check (char_length(review_note) <= 500),
  approved_by text,
  approved_at timestamptz,
  recorded_at timestamptz,   -- audio generated (blessing lines, verse picks)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pg_column_size(payload) <= 4000),
  check (kind <> 'verse_pick' or (starts_on is not null and payload ? 'ref')),
  check (kind <> 'announcement' or (starts_on is not null and ends_on is not null and ends_on >= starts_on and payload ? 'title')),
  check (kind <> 'blessing_line' or (payload ? 'slot' and payload ? 'text'))
);
create index content_status_idx on public.content (status, kind);
create index content_dates_idx on public.content (starts_on, ends_on);

create table public.content_log (
  id bigint generated always as identity primary key,
  content_id uuid,
  actor text,
  action text not null,
  detail jsonb,
  at timestamptz not null default now()
);

alter table public.staff enable row level security;
alter table public.content enable row level security;
alter table public.content_log enable row level security;

-- Staff: everyone on staff sees the team; only the admin manages it.
create policy "staff see staff" on public.staff for select to authenticated using (public.staff_role() is not null);
create policy "admin manages staff" on public.staff for all to authenticated
  using (public.staff_role() = 'admin') with check (public.staff_role() = 'admin');

-- Content: all staff can read; pastors write verse picks and announcements as
-- drafts (never approve); the admin can do anything.
create policy "staff read content" on public.content for select to authenticated using (public.staff_role() is not null);
create policy "pastors create" on public.content for insert to authenticated
  with check (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'pastor' and kind in ('verse_pick', 'announcement')
        and status in ('draft', 'submitted') and author_email = public.staff_email())
  );
create policy "pastors edit own unapproved" on public.content for update to authenticated
  using (public.staff_role() = 'admin'
         or (public.staff_role() = 'pastor' and author_email = public.staff_email() and status in ('draft', 'submitted', 'rejected')))
  with check (public.staff_role() = 'admin'
         or (public.staff_role() = 'pastor' and author_email = public.staff_email() and status in ('draft', 'submitted') and kind in ('verse_pick', 'announcement')));
create policy "pastors delete own drafts" on public.content for delete to authenticated
  using (public.staff_role() = 'admin' or (author_email = public.staff_email() and status in ('draft', 'rejected')));
create policy "staff read log" on public.content_log for select to authenticated using (public.staff_role() is not null);

grant select, insert, update, delete on public.staff, public.content to authenticated;
grant select on public.content_log to authenticated;

-- Guard rails on every change: stamp who/when, block a pastor from approving
-- or touching approval fields, send edited approved items back for review
-- (unless the admin is editing), and log it.
create or replace function public.content_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare actor text := public.staff_email(); is_admin boolean := public.staff_role() = 'admin';
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    new.author_email := old.author_email;
    if not is_admin then
      new.approved_by := old.approved_by; new.approved_at := old.approved_at; new.recorded_at := old.recorded_at;
      new.review_note := old.review_note;
    end if;
    if new.status = 'approved' and old.status <> 'approved' then
      new.approved_by := actor; new.approved_at := now(); new.recorded_at := null;
    elsif old.status = 'approved' and (new.payload <> old.payload or new.starts_on is distinct from old.starts_on) and new.status = 'approved' then
      new.approved_by := actor; new.approved_at := now(); new.recorded_at := null;  -- admin re-approved by editing
    end if;
  else
    new.approved_by := case when new.status = 'approved' then actor end;
    new.approved_at := case when new.status = 'approved' then now() end;
  end if;
  insert into content_log (content_id, actor, action, detail)
  values (new.id, actor, lower(tg_op) || ':' || new.status, jsonb_build_object('kind', new.kind, 'payload', new.payload));
  return new;
end;
$$;
create trigger content_guard before insert or update on public.content
  for each row execute function public.content_guard();

create or replace function public.content_log_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into content_log (content_id, actor, action, detail) values (old.id, public.staff_email(), 'delete', jsonb_build_object('kind', old.kind));
  return old;
end;
$$;
create trigger content_log_delete after delete on public.content
  for each row execute function public.content_log_delete();

-- The app (anyone, no sign-in): approved content that applies on a given day.
create or replace function public.published_content(p_day date)
returns table (id uuid, kind text, payload jsonb, starts_on date, ends_on date, credit text, recorded boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.payload, c.starts_on, c.ends_on,
         case when c.show_credit then nullif(s.credit_name, '') end,
         c.recorded_at is not null
  from content c left join staff s on s.email = c.author_email
  where c.status = 'approved'
    and (
      (c.kind = 'verse_pick' and c.starts_on = p_day)
      or (c.kind = 'announcement' and p_day between c.starts_on and c.ends_on)
      or c.kind = 'blessing_line'
    );
$$;
revoke all on function public.published_content(date) from public;
grant execute on function public.published_content(date) to anon, authenticated;
grant execute on function public.staff_role(), public.staff_email() to authenticated;
