-- Recorded blessing clips (Fish Audio → Cloudflare R2), paid for at most once.
--
-- Every clip is named by a fingerprint: sha256 of [words, model, voice, settings].
-- The same words in the same voice are never recorded twice, by anyone.
-- Before recording, the recorder claims the fingerprint here; the claim fails if
-- it is already recorded, being recorded right now, or today's limit is reached.
-- Every attempt (success or error) is logged. Only the service role (the
-- recording function and the batch script) touches these tables.

create table public.audio_clips (
  fingerprint text primary key check (fingerprint ~ '^[0-9a-f]{64}$'),
  text text not null check (char_length(text) between 1 and 2000),
  model text not null,
  voice text not null,
  gender text not null check (gender in ('female', 'male')),
  status text not null check (status in ('claimed', 'ready', 'failed')),
  source text not null default 'batch', -- 'batch' or 'admin:<content id>'
  r2_key text,
  audio_bytes integer,
  attempts integer not null default 0,
  error text,
  claimed_at timestamptz not null default now(),
  recorded_at timestamptz
);

create table public.audio_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  fingerprint text not null,
  source text not null,
  ok boolean not null,
  text_bytes integer not null,
  audio_bytes integer,
  error text
);
create index audio_log_at_idx on public.audio_log (at);

alter table public.audio_clips enable row level security; -- no policies: service role only
alter table public.audio_log enable row level security;

-- Claim a clip before recording it. Returns:
--   'claimed' go ahead and record · 'ready' already recorded (skip)
--   'busy'    someone else claimed it in the last 10 minutes
--   'capped'  today's limit of text sent to Fish is reached
--   'failed'  it failed 3 times; fix the cause, then reset it by hand
create or replace function public.audio_claim(
  p_fingerprint text, p_text text, p_model text, p_voice text, p_gender text, p_source text,
  p_daily_cap_bytes integer default 200000
) returns text language plpgsql security definer set search_path = public as $$
declare cur audio_clips; used bigint;
begin
  select * into cur from audio_clips where fingerprint = p_fingerprint for update;
  if found then
    if cur.status = 'ready' then return 'ready'; end if;
    if cur.status = 'claimed' and cur.claimed_at > now() - interval '10 minutes' then return 'busy'; end if;
    if cur.status = 'failed' and cur.attempts >= 3 then return 'failed'; end if;
  end if;
  select coalesce(sum(text_bytes), 0) into used from audio_log where at >= date_trunc('day', now());
  if used + octet_length(p_text) > p_daily_cap_bytes then return 'capped'; end if;
  insert into audio_clips (fingerprint, text, model, voice, gender, status, source)
  values (p_fingerprint, p_text, p_model, p_voice, p_gender, 'claimed', p_source)
  on conflict (fingerprint) do update set status = 'claimed', claimed_at = now(), source = excluded.source, error = null;
  return 'claimed';
end;
$$;

-- Record the outcome of a claimed clip and log it.
create or replace function public.audio_finish(
  p_fingerprint text, p_ok boolean, p_r2_key text, p_audio_bytes integer, p_error text
) returns void language plpgsql security definer set search_path = public as $$
declare c audio_clips;
begin
  update audio_clips set
    status = case when p_ok then 'ready' else 'failed' end,
    r2_key = coalesce(p_r2_key, r2_key),
    audio_bytes = coalesce(p_audio_bytes, audio_bytes),
    attempts = attempts + 1,
    error = case when p_ok then null else left(p_error, 500) end,
    recorded_at = case when p_ok then now() else recorded_at end
  where fingerprint = p_fingerprint
  returning * into c;
  if not found then raise exception 'not_claimed'; end if;
  insert into audio_log (fingerprint, source, ok, text_bytes, audio_bytes, error)
  values (p_fingerprint, c.source, p_ok, octet_length(c.text), p_audio_bytes, left(p_error, 500));
end;
$$;

-- Mark a clip that was found already in R2 (e.g. recorded before this table existed).
create or replace function public.audio_mark_ready(
  p_fingerprint text, p_text text, p_model text, p_voice text, p_gender text, p_r2_key text
) returns void language sql security definer set search_path = public as $$
  insert into audio_clips (fingerprint, text, model, voice, gender, status, r2_key, recorded_at)
  values (p_fingerprint, p_text, p_model, p_voice, p_gender, 'ready', p_r2_key, now())
  on conflict (fingerprint) do update set status = 'ready', r2_key = excluded.r2_key;
$$;

revoke all on function public.audio_claim(text, text, text, text, text, text, integer),
  public.audio_finish(text, boolean, text, integer, text),
  public.audio_mark_ready(text, text, text, text, text, text) from public;
grant execute on function public.audio_claim(text, text, text, text, text, text, integer),
  public.audio_finish(text, boolean, text, integer, text),
  public.audio_mark_ready(text, text, text, text, text, text) to service_role;
grant select, insert, update, delete on public.audio_clips, public.audio_log to service_role;
grant usage on sequence public.audio_log_id_seq to service_role;

-- Approved admin content is recorded by the record-content function, which then
-- marks it recorded. The content guard lets only this path change recorded_at.
create or replace function public.content_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare actor text := public.staff_email(); is_admin boolean := public.staff_role() = 'admin';
begin
  -- The recorder (service role, through content_mark_recorded) may only stamp recorded_at.
  if tg_op = 'UPDATE' and current_setting('daystarius.recording', true) = '1' then
    new := old;
    new.recorded_at := now();
    insert into content_log (content_id, actor, action, detail) values (new.id, 'recorder', 'recorded', jsonb_build_object('kind', new.kind));
    return new;
  end if;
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

create or replace function public.content_mark_recorded(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform set_config('daystarius.recording', '1', true);
  update content set recorded_at = now() where id = p_id and status = 'approved';
  perform set_config('daystarius.recording', '', true);
  return found;
end;
$$;
revoke all on function public.content_mark_recorded(uuid) from public;
grant execute on function public.content_mark_recorded(uuid) to service_role;
