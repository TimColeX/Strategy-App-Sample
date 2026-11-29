-- Chronos Grace: Group Audio Mosaic + TTS usage limits.
--
-- Identity: the app signs owners in with Supabase *anonymous auth* (no login
-- screen). Guests who open a /bless link never sign in; they act as `anon`.
--
-- Time capsule rule: entries can be written by anyone holding the link until
-- the unlock moment, and can be read only by the mosaic's owner from the
-- unlock moment onward. Postgres enforces this, not the client.

create table public.mosaics (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  honoree_name text not null check (char_length(honoree_name) between 1 and 40),
  day_number integer not null check (day_number between 1 and 60000),
  milestone_title text not null check (char_length(milestone_title) <= 80),
  unlock_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.mosaic_entries (
  id uuid primary key default gen_random_uuid(),
  mosaic_id uuid not null references public.mosaics (id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 40),
  message text check (char_length(message) <= 500),
  verse_ref text check (char_length(verse_ref) <= 60),
  verse_text text check (char_length(verse_text) <= 600),
  audio_path text check (audio_path is null or audio_path like mosaic_id::text || '/%'),
  created_at timestamptz not null default now(),
  check (audio_path is not null or message is not null or verse_text is not null)
);

create index mosaic_entries_mosaic_id_idx on public.mosaic_entries (mosaic_id);
create index mosaics_owner_idx on public.mosaics (owner);

alter table public.mosaics enable row level security;
alter table public.mosaic_entries enable row level security;

-- Owners manage their own mosaics.
create policy "owners read own mosaics" on public.mosaics
  for select to authenticated using (owner = auth.uid());
create policy "owners create mosaics" on public.mosaics
  for insert to authenticated with check (owner = auth.uid());
create policy "owners delete own mosaics" on public.mosaics
  for delete to authenticated using (owner = auth.uid());

-- Anyone with the link may add an entry while the capsule is still sealed.
create or replace function public.mosaic_is_open(p_mosaic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mosaics where id = p_mosaic and unlock_at > now());
$$;

create policy "guests add entries before unlock" on public.mosaic_entries
  for insert to anon, authenticated with check (public.mosaic_is_open(mosaic_id));

-- Only the owner reads entries, and only once unlocked.
create or replace function public.mosaic_is_unlocked_for_me(p_mosaic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from mosaics where id = p_mosaic and owner = auth.uid() and unlock_at <= now()
  );
$$;

create policy "owners read entries after unlock" on public.mosaic_entries
  for select to authenticated using (public.mosaic_is_unlocked_for_me(mosaic_id));

-- What a guest sees on the invite page (no table access needed).
create or replace function public.mosaic_invite(p_id uuid)
returns table (honoree_name text, day_number integer, milestone_title text, unlock_at timestamptz, is_open boolean)
language sql stable security definer set search_path = public as $$
  select m.honoree_name, m.day_number, m.milestone_title, m.unlock_at, m.unlock_at > now()
  from mosaics m where m.id = p_id;
$$;

-- Lets the owner see "5 blessings waiting" without reading them early.
create or replace function public.mosaic_entry_count(p_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from mosaic_entries e
  join mosaics m on m.id = e.mosaic_id
  where e.mosaic_id = p_id and m.owner = auth.uid();
$$;

revoke all on function public.mosaic_is_open(uuid), public.mosaic_is_unlocked_for_me(uuid),
  public.mosaic_invite(uuid), public.mosaic_entry_count(uuid) from public;
grant execute on function public.mosaic_is_open(uuid), public.mosaic_invite(uuid) to anon, authenticated;
grant execute on function public.mosaic_is_unlocked_for_me(uuid), public.mosaic_entry_count(uuid) to authenticated;

grant select, insert, delete on public.mosaics to authenticated;
grant insert on public.mosaic_entries to anon, authenticated;
grant select on public.mosaic_entries to authenticated;

-- Voice notes: private bucket, 2 MB cap, audio only. Path = <mosaic_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mosaic-audio', 'mosaic-audio', false, 2097152,
        array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do nothing;

create or replace function public.mosaic_folder(p_name text)
returns uuid language plpgsql immutable as $$
begin
  return (split_part(p_name, '/', 1))::uuid;
exception when others then
  return null;
end;
$$;

create policy "guests upload voice notes before unlock" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'mosaic-audio' and public.mosaic_is_open(public.mosaic_folder(name)));

create policy "owners play voice notes after unlock" on storage.objects
  for select to authenticated
  using (bucket_id = 'mosaic-audio' and public.mosaic_is_unlocked_for_me(public.mosaic_folder(name)));

-- Daily cap on paid TTS calls per user, written only by the edge function.
create table public.tts_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  calls integer not null default 0,
  primary key (user_id, day)
);
alter table public.tts_usage enable row level security; -- no policies: service role only

create or replace function public.tts_take_quota(p_user uuid, p_limit integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare used integer;
begin
  insert into tts_usage (user_id, day, calls) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set calls = tts_usage.calls + 1
  returning calls into used;
  return used <= p_limit;
end;
$$;
revoke all on function public.tts_take_quota(uuid, integer) from public, anon, authenticated;

-- Server-side cache for generated blessings (service role only; no policies).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tts-cache', 'tts-cache', false, 5242880, array['audio/mpeg'])
on conflict (id) do nothing;
