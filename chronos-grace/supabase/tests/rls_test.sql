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

-- Circle invites
do $$ begin
  if not is_milestone_day(20000) or not is_milestone_day(11111) or not is_milestone_day(12345) or not is_milestone_day(16384)
     or not is_milestone_day(20833) or is_milestone_day(18460) or is_milestone_day(999) then raise exception 'milestone rules'; end if;
end $$;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into circle_invites (id, inviter_name, invitee_name) values ('cccccccc-0000-0000-0000-000000000001', 'Rotimi', 'Ayo');
reset role;
set role anon;
set request.jwt.claim.sub = '';
do $$ declare tok uuid; begin
  if (select status from circle_invite_info('cccccccc-0000-0000-0000-000000000001')) <> 'open' then raise exception 'invite not open'; end if;
  tok := circle_invite_accept('cccccccc-0000-0000-0000-000000000001', date '1982-03-14');
  if tok is null then raise exception 'no token'; end if;
  begin perform circle_invite_accept('cccccccc-0000-0000-0000-000000000001', date '1982-03-14'); raise exception 'reused invite';
  exception when sqlstate 'P0001' then null; end;
  begin perform 1 from circle_shared; raise exception 'anon read shared';
  exception when insufficient_privilege then null; end;
  perform set_config('test.tok', tok::text, false);
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ declare r record; begin
  select * into r from circle_shared_for_me(date '1982-03-14' + 16384);
  if r.birth_month <> 3 or r.birth_day <> 14 or not r.milestone_today then raise exception 'owner view wrong %', r; end if;
  select * into r from circle_shared_for_me(date '2026-11-29');
  if r.milestone_today then raise exception 'false milestone'; end if;
  begin perform birth_date from circle_shared; raise exception 'owner read full date';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  if (select count(*) from circle_shared_for_me()) <> 0 then raise exception 'stranger sees shared'; end if;
end $$;
reset role;
set role anon;
do $$ begin
  if not circle_share_remove(current_setting('test.tok')::uuid) then raise exception 'remove failed'; end if;
end $$;
reset role;
do $$ begin if (select count(*) from circle_shared) <> 0 then raise exception 'not removed'; end if; end $$;
\echo CIRCLE INVITE TESTS PASSED

-- Admin content
insert into staff (email, role, display_name, credit_name) values
  ('admin@example.com', 'admin', 'Owner', null),
  ('ade@example.com', 'pastor', 'Ade', 'Pastor Ade, Lagos');
set role authenticated;
-- A pastor drafts and submits a verse pick
set request.jwt.claims = '{"email":"ade@example.com","is_anonymous":false}';
insert into content (id, kind, status, payload, starts_on, show_credit)
values ('eeeeeeee-0000-0000-0000-000000000001', 'verse_pick', 'submitted', '{"ref":"Luke 2:11"}', '2026-12-25', true);
do $$ begin
  -- cannot approve their own work
  begin update content set status = 'approved' where id = 'eeeeeeee-0000-0000-0000-000000000001'; raise exception 'pastor approved';
  exception when insufficient_privilege then null; end;
  -- cannot write blessing lines
  begin insert into content (kind, status, payload) values ('blessing_line', 'draft', '{"slot":"prayer","text":"x"}'); raise exception 'pastor wrote blessing';
  exception when insufficient_privilege then null; end;
  -- cannot invite staff
  begin insert into staff (email, role) values ('x@example.com', 'pastor'); raise exception 'pastor invited';
  exception when insufficient_privilege then null; end;
end $$;
-- An anonymous app user is not staff, even with an email claim
set request.jwt.claims = '{"email":"admin@example.com","is_anonymous":true}';
do $$ begin if (select count(*) from content) <> 0 then raise exception 'anonymous saw content'; end if; end $$;
-- The admin approves
set request.jwt.claims = '{"email":"admin@example.com","is_anonymous":false}';
update content set status = 'approved', review_note = 'Lovely' where id = 'eeeeeeee-0000-0000-0000-000000000001';
insert into content (kind, status, payload, starts_on, ends_on) values ('announcement', 'approved', '{"title":"Advent begins","ref":"Luke 1"}', '2026-11-29', '2026-12-24');
insert into content (kind, status, payload) values ('blessing_line', 'approved', '{"slot":"prayer","text":"May you rest in His peace."}');
do $$ begin
  if (select approved_by from content where id = 'eeeeeeee-0000-0000-0000-000000000001') <> 'admin@example.com' then raise exception 'approver not stamped'; end if;
end $$;
-- The pastor can no longer edit the approved item
set request.jwt.claims = '{"email":"ade@example.com","is_anonymous":false}';
update content set payload = '{"ref":"John 3:16"}' where id = 'eeeeeeee-0000-0000-0000-000000000001';
do $$ begin
  if (select payload->>'ref' from content where id = 'eeeeeeee-0000-0000-0000-000000000001') <> 'Luke 2:11' then raise exception 'pastor edited approved item'; end if;
end $$;
reset role;
-- The app sees only what applies today, with optional credit
set role anon;
do $$ declare n int; c text; begin
  select count(*) into n from published_content('2026-12-25');
  if n <> 2 then raise exception 'xmas should show verse + blessing line, got %', n; end if;
  select credit into c from published_content('2026-12-25') where kind = 'verse_pick';
  if c <> 'Pastor Ade, Lagos' then raise exception 'credit wrong %', c; end if;
  if (select count(*) from published_content('2026-12-01') where kind = 'announcement') <> 1 then raise exception 'announcement window'; end if;
  begin perform 1 from content; raise exception 'anon read content table';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin if (select count(*) from content_log) < 4 then raise exception 'not logged'; end if; end $$;
\echo ADMIN CONTENT TESTS PASSED
