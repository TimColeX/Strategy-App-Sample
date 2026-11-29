-- Run after stub_supabase.sql + the migration. Raises on any failure.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');

-- Owner creates a sealed mosaic and an already-unlocked one.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into mosaics (id, honoree_name, day_number, milestone_title, unlock_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Rotimi', 20000, 'Twenty Thousand Days of Grace', now() + interval '10 days'),
       ('aaaaaaaa-0000-0000-0000-000000000002', 'Rotimi', 19000, 'Nineteen Thousand Days of Grace', now() + interval '10 days');
reset role;

-- Guest (anon) can read the invite and add entries + audio while sealed.
set role anon;
set request.jwt.claim.sub = '';
do $$ begin
  if (select count(*) from mosaic_invite('aaaaaaaa-0000-0000-0000-000000000001')) <> 1 then raise exception 'invite not visible'; end if;
end $$;
insert into mosaic_entries (mosaic_id, author_name, message) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Ayo', 'Happy day!');
insert into mosaic_entries (mosaic_id, author_name, audio_path) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Ayo', 'aaaaaaaa-0000-0000-0000-000000000002/a.webm');
insert into storage.objects (bucket_id, name) values ('mosaic-audio', 'aaaaaaaa-0000-0000-0000-000000000002/a.webm');
do $$ begin
  begin
    perform 1 from mosaics; raise exception 'anon must not read mosaics table';
  exception when insufficient_privilege then null; end;
  begin
    insert into mosaic_entries (mosaic_id, author_name, audio_path) values ('aaaaaaaa-0000-0000-0000-000000000001', 'X', 'bbbbbbbb-0000-0000-0000-000000000000/x.webm');
    raise exception 'audio_path outside mosaic folder accepted';
  exception when check_violation then null; end;
end $$;
reset role;

-- Owner: sees the count but cannot read entries early.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if mosaic_entry_count('aaaaaaaa-0000-0000-0000-000000000001') <> 1 then raise exception 'count wrong'; end if;
  if (select count(*) from mosaic_entries) <> 0 then raise exception 'entries readable before unlock'; end if;
  if (select count(*) from storage.objects) <> 0 then raise exception 'audio readable before unlock'; end if;
end $$;
reset role;

-- Time passes: mosaic 2 unlocks.
update mosaics set unlock_at = now() - interval '1 minute' where id = 'aaaaaaaa-0000-0000-0000-000000000002';

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if (select count(*) from mosaic_entries) <> 1 then raise exception 'owner cannot read unlocked entries'; end if;
  if (select count(*) from storage.objects) <> 1 then raise exception 'owner cannot read unlocked audio'; end if;
end $$;
-- A different signed-in user sees nothing.
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  if (select count(*) from mosaics) <> 0 then raise exception 'stranger sees mosaics'; end if;
  if (select count(*) from mosaic_entries) <> 0 then raise exception 'stranger sees entries'; end if;
  if mosaic_entry_count('aaaaaaaa-0000-0000-0000-000000000001') <> 0 then raise exception 'stranger sees count'; end if;
end $$;
reset role;

-- Guests can no longer add to an unlocked capsule.
set role anon;
set request.jwt.claim.sub = '';
do $$ begin
  begin
    insert into mosaic_entries (mosaic_id, author_name, message) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Late', 'hi');
    raise exception 'entry accepted after unlock';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- TTS quota.
do $$ begin
  if not tts_take_quota('11111111-1111-1111-1111-111111111111', 2) then raise exception 'quota 1'; end if;
  if not tts_take_quota('11111111-1111-1111-1111-111111111111', 2) then raise exception 'quota 2'; end if;
  if tts_take_quota('11111111-1111-1111-1111-111111111111', 2) then raise exception 'quota should be exhausted'; end if;
end $$;
\echo ALL RLS TESTS PASSED

-- Events: insert-only for clients.
set role anon;
insert into app_events (name, props) values ('tip_modal_opened', '{}');
do $$ begin
  begin
    perform 1 from app_events; raise exception 'anon must not read events';
  exception when insufficient_privilege then null; end;
  begin
    insert into app_events (name) values ('Bad Name!'); raise exception 'bad event name accepted';
  exception when check_violation then null; end;
end $$;
reset role;
\echo EVENT TESTS PASSED

-- Bible audio budget: stops at the cap; per-user daily limit.
do $$ begin
  if not tts_take_budget('bible', 600, 1000) then raise exception 'budget 1'; end if;
  if tts_take_budget('bible', 500, 1000) then raise exception 'budget should refuse past the cap'; end if;
  if not tts_take_budget('bible', 400, 1000) then raise exception 'budget up to the cap'; end if;
  if not bible_audio_take_quota('11111111-1111-1111-1111-111111111111', 2) then raise exception 'bq1'; end if;
  if not bible_audio_take_quota('11111111-1111-1111-1111-111111111111', 2) then raise exception 'bq2'; end if;
  if bible_audio_take_quota('11111111-1111-1111-1111-111111111111', 2) then raise exception 'bq3 should refuse'; end if;
end $$;
set role anon;
do $$ begin
  begin perform tts_take_budget('bible', 1, 10); raise exception 'anon must not spend budget';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo BIBLE AUDIO TESTS PASSED
