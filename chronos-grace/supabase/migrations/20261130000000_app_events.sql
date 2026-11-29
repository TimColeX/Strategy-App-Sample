-- Insert-only product events (tip_modal_opened, tip_completed, …).
-- Clients can write but never read; read them in the dashboard or with the service role.
create table public.app_events (
  id bigint generated always as identity primary key,
  name text not null check (name ~ '^[a-z_]{3,40}$'),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 2048),
  session text check (char_length(session) <= 16),
  created_at timestamptz not null default now()
);
alter table public.app_events enable row level security;
create policy "anyone can record an event" on public.app_events for insert to anon, authenticated with check (true);
grant insert on public.app_events to anon, authenticated;
