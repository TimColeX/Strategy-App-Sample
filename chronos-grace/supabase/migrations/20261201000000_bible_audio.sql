-- Bible narration with Fish Audio: each verse is generated once (per
-- translation and voice), stored in a public bucket, and then served to every
-- user straight from storage. Spending is capped globally and per user per day.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bible-audio', 'bible-audio', true, 2097152, array['audio/mpeg'])
on conflict (id) do nothing;
-- Public bucket: anyone can read; only the edge function (service role) writes.

-- Total bytes of text sent to Fish for the Bible, ever.
create table public.tts_budget (
  key text primary key,
  bytes bigint not null default 0
);
alter table public.tts_budget enable row level security; -- no policies: service role only

-- Reserve budget atomically; refuses once the cap would be exceeded.
create or replace function public.tts_take_budget(p_key text, p_bytes integer, p_cap bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  insert into tts_budget (key, bytes) values (p_key, 0) on conflict (key) do nothing;
  update tts_budget set bytes = bytes + p_bytes
  where key = p_key and bytes + p_bytes <= p_cap
  returning true into ok;
  return coalesce(ok, false);
end;
$$;
revoke all on function public.tts_take_budget(text, integer, bigint) from public, anon, authenticated;

-- New verses generated per user per day (cached verses never count).
create table public.bible_audio_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  verses integer not null default 0,
  primary key (user_id, day)
);
alter table public.bible_audio_usage enable row level security;

create or replace function public.bible_audio_take_quota(p_user uuid, p_limit integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare used integer;
begin
  insert into bible_audio_usage (user_id, day, verses) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set verses = bible_audio_usage.verses + 1
  returning verses into used;
  return used <= p_limit;
end;
$$;
revoke all on function public.bible_audio_take_quota(uuid, integer) from public, anon, authenticated;
