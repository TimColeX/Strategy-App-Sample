-- A private backup of what the app keeps on the phone, for people signed in
-- with an email: the Circle, Bible highlights and bookmarks, and the Bible
-- journey. It follows them to Safari, a new phone or a second device. Only the
-- person themselves can read or change their row.
--
-- circle and marks: the newest change wins (each carries the time, in ms, of
-- the change on the device that made it). progress: chapters read and heard,
-- combined across devices by the app.

create table public.user_backup (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  circle jsonb not null default '[]'::jsonb check (jsonb_typeof(circle) = 'array' and pg_column_size(circle) <= 262144),
  circle_at bigint not null default 0,
  marks jsonb not null default '{}'::jsonb check (jsonb_typeof(marks) = 'object' and pg_column_size(marks) <= 524288),
  marks_at bigint not null default 0,
  progress jsonb not null default '{}'::jsonb check (jsonb_typeof(progress) = 'object' and pg_column_size(progress) <= 524288),
  updated_at timestamptz not null default now()
);
alter table public.user_backup enable row level security;
create policy "people read their own backup" on public.user_backup for select to authenticated using (user_id = auth.uid());
create policy "people add their own backup" on public.user_backup for insert to authenticated with check (user_id = auth.uid());
create policy "people change their own backup" on public.user_backup for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "people remove their own backup" on public.user_backup for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.user_backup to authenticated;

create or replace function public.user_backup_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger user_backup_touch before update on public.user_backup for each row execute function public.user_backup_touch();
