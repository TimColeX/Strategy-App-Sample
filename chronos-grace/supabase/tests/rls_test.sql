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
-- Circle part 2: push subscriptions, reminders, join notices
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  perform push_subscribe('https://push.example.com/a', 'k1', 'a1', 'Africa/Lagos');
  perform push_subscribe('https://push.example.com/a', 'k2', 'a2', 'Africa/Lagos'); -- refresh, no duplicate
  begin perform push_subscribe('https://push.example.com/b', 'k', 'a', 'Mars/Olympus'); raise exception 'bad tz accepted';
  exception when others then if sqlerrm = 'bad tz accepted' then raise; end if; end;
  if (select count(*) from push_subscriptions) <> 1 then raise exception 'subscription count'; end if;
  if circle_reminders_replace('[{"date":"2026-11-30","title":"Bisi''s birthday is tomorrow"},{"date":"2026-12-25","title":"Later"}]') <> 2 then raise exception 'reminders not saved'; end if;
  if circle_reminders_replace('[{"date":"2026-11-30","title":"Bisi''s birthday is tomorrow"}]') <> 1 then raise exception 'reminders not replaced'; end if;
  begin perform 1 from circle_reminders; raise exception 'reminders readable';
  exception when insufficient_privilege then null; end;
  begin perform * from push_take_due(); raise exception 'app may not run the job';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin if (select count(*) from push_subscriptions) <> 0 then raise exception 'saw another subscription'; end if; end $$;
reset role;
set role service_role;
do $$ declare r record; n int; begin
  -- 18:00 in Lagos: too early
  if (select count(*) from push_take_due('2026-11-29 17:00Z')) <> 0 then raise exception 'sent too early'; end if;
  -- 20:00 Lagos on 29 Nov: tomorrow's lines (own reminder; Ayo's birthday is 14 March, so none from the invite)
  select * into r from push_take_due('2026-11-29 19:00Z');
  if r.for_date <> '2026-11-30' or r.lines <> array['Bisi''s birthday is tomorrow'] then raise exception 'due wrong %', r; end if;
  if (select count(*) from push_take_due('2026-11-29 21:00Z')) <> 0 then raise exception 'sent twice'; end if;
  -- the evening before Ayo's birthday and before a milestone day (day 16,384)
  select * into r from push_take_due(((date '1982-03-14' + 16383)::text || ' 19:30Z')::timestamptz);
  if r.lines is null or not ('Ayo has a milestone day tomorrow' = any(r.lines)) then raise exception 'shared milestone missing %', r; end if;
  select * into r from push_take_due('2027-03-13 19:30Z');
  if r.lines is null or not ('Ayo''s birthday is tomorrow' = any(r.lines)) then raise exception 'shared birthday missing %', r; end if;
  -- join notice: told once
  select count(*) into n from push_take_joins();
  if n <> 1 then raise exception 'join notice %', n; end if;
  if (select count(*) from push_take_joins()) <> 0 then raise exception 'join told twice'; end if;
end $$;
reset role;
-- Group blessing for a Circle member, opened with a gift link
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into mosaics (id, honoree_name, day_number, milestone_title, unlock_at, organizer_name, member_key, gift_token)
values ('aaaaaaaa-0000-0000-0000-000000000009', 'Ayo', null, 'Birthday', now() + interval '3 days', 'Rotimi', 'm-ayo', 'dddddddd-0000-0000-0000-000000000009');
reset role;
set role anon;
do $$ declare r record; begin
  select * into r from mosaic_invite('aaaaaaaa-0000-0000-0000-000000000009');
  if r.organizer_name <> 'Rotimi' or r.day_number is not null or not r.is_open then raise exception 'gift invite %', r; end if;
  select * into r from mosaic_gift_info('dddddddd-0000-0000-0000-000000000009');
  if r.honoree_name <> 'Ayo' then raise exception 'gift info %', r; end if;
  if (select count(*) from mosaic_gift_info(gen_random_uuid())) <> 0 then raise exception 'guessed gift'; end if;
end $$;
insert into mosaic_entries (mosaic_id, author_name, message) values ('aaaaaaaa-0000-0000-0000-000000000009', 'Bisi', 'Happy birthday!');
\echo CIRCLE PART 2 TESTS PASSED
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

-- Audio clips: claimed once, never recorded twice, daily cap, service role only
set role service_role;
do $$ declare fp text := repeat('a', 64); begin
  if audio_claim(fp, 'Hello beloved', 'm', 'v', 'female', 'batch') <> 'claimed' then raise exception 'first claim'; end if;
  if audio_claim(fp, 'Hello beloved', 'm', 'v', 'female', 'batch') <> 'busy' then raise exception 'double claim'; end if;
  perform audio_finish(fp, true, 'clips/' || fp || '.mp3', 12345, null);
  if audio_claim(fp, 'Hello beloved', 'm', 'v', 'female', 'batch') <> 'ready' then raise exception 'recorded twice'; end if;
  if audio_claim(repeat('b', 64), repeat('x', 500), 'm', 'v', 'male', 'batch', 300) <> 'capped' then raise exception 'cap ignored'; end if;
  if audio_claim(repeat('c', 64), 'x', 'm', 'v', 'male', 'batch') <> 'claimed' then raise exception 'claim c'; end if;
  perform audio_finish(repeat('c', 64), false, null, null, 'upstream_500');
  perform audio_claim(repeat('c', 64), 'x', 'm', 'v', 'male', 'batch'); perform audio_finish(repeat('c', 64), false, null, null, 'e');
  perform audio_claim(repeat('c', 64), 'x', 'm', 'v', 'male', 'batch'); perform audio_finish(repeat('c', 64), false, null, null, 'e');
  if audio_claim(repeat('c', 64), 'x', 'm', 'v', 'male', 'batch') <> 'failed' then raise exception 'retries unbounded'; end if;
  if (select count(*) from audio_log) <> 4 then raise exception 'log count %', (select count(*) from audio_log); end if;
end $$;
reset role;
set role authenticated;
do $$ begin
  begin perform audio_claim(repeat('d', 64), 'x', 'm', 'v', 'male', 'batch'); raise exception 'app may claim';
  exception when insufficient_privilege then null; end;
  begin perform 1 from audio_clips; raise exception 'app read clips';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo AUDIO CLIP TESTS PASSED
-- The recorder can stamp recorded_at, and nothing else
set role service_role;
do $$ begin
  if not content_mark_recorded('eeeeeeee-0000-0000-0000-000000000001') then raise exception 'mark recorded'; end if;
end $$;
reset role;
do $$ begin
  if (select recorded_at from content where id = 'eeeeeeee-0000-0000-0000-000000000001') is null then raise exception 'not stamped'; end if;
  if (select status from content where id = 'eeeeeeee-0000-0000-0000-000000000001') <> 'approved' then raise exception 'status changed'; end if;
  if (select actor from content_log order by id desc limit 1) <> 'recorder' then raise exception 'not logged'; end if;
end $$;
set role authenticated;
do $$ begin
  begin perform content_mark_recorded('eeeeeeee-0000-0000-0000-000000000001'); raise exception 'app may mark recorded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo RECORDED STAMP TESTS PASSED

-- Profiles and email notifications
update auth.users set email = 'ayo@example.com', email_confirmed_at = now() where id = '11111111-1111-1111-1111-111111111111';
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
-- Born so that 2027-01-01 is day 20,000 (exclusive count); 2026-12-25 is a week before.
insert into profiles (name, birth_date, tz) values ('Ayo', date '2027-01-01' - 20000, 'Africa/Lagos');
do $$ begin
  begin insert into profiles (user_id, name, birth_date) values ('22222222-2222-2222-2222-222222222222', 'X', '1990-01-01'); raise exception 'wrote another profile';
  exception when insufficient_privilege or check_violation then null; end;
  begin update profiles set tz = 'Mars/Olympus'; raise exception 'bad tz accepted';
  exception when others then if sqlerrm = 'bad tz accepted' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin if (select count(*) from profiles) <> 0 then raise exception 'saw another profile'; end if; end $$;
reset role;
set role service_role;
do $$ declare r record; n int; begin
  -- 06:00 Lagos on 25 Dec: too early
  if (select count(*) from email_due('2026-12-25 05:00Z')) <> 0 then raise exception 'sent before 7am'; end if;
  -- 08:00 Lagos on 25 Dec (a Friday): the week-before milestone email
  select * into r from email_due('2026-12-25 07:00Z') where kind = 'milestone';
  if r.key <> 'milestone:20000:week' or (r.data->>'day')::int <> 20000 or r.email <> 'ayo@example.com' then raise exception 'week email %', r; end if;
  insert into email_log (user_id, kind, key) values (r.user_id, r.kind, r.key);
  if exists (select 1 from email_due('2026-12-25 09:00Z') where key = 'milestone:20000:week') then raise exception 'sent twice'; end if;
  -- On the day
  if not exists (select 1 from email_due('2027-01-01 08:00Z') where key = 'milestone:20000:day') then raise exception 'day email missing'; end if;
  -- Sunday letter (27 Dec 2026 is a Sunday)
  if not exists (select 1 from email_due('2026-12-27 08:00Z') where kind = 'weekly') then raise exception 'weekly missing'; end if;
  if exists (select 1 from email_due('2026-12-28 08:00Z') where kind = 'weekly') then raise exception 'weekly on monday'; end if;
  -- Miss you only after 14 quiet days
  if exists (select 1 from email_due(date_trunc('day', now()) + interval '10 days 9 hours') where kind = 'missyou') then raise exception 'missyou too soon'; end if;
  if not exists (select 1 from email_due(date_trunc('day', now()) + interval '15 days 9 hours') where kind = 'missyou') then raise exception 'missyou missing'; end if;
end $$;
reset role;
-- One-tap unsubscribe (no sign-in), then nothing of that kind is due
set role anon;
do $$ begin
  if email_unsubscribe((select unsubscribe_token from profiles limit 1), 'weekly') is not null then raise exception 'anon read profile'; end if;
exception when insufficient_privilege then null; end $$;
reset role;
do $$ declare t uuid := (select unsubscribe_token from profiles where name = 'Ayo'); begin
  perform set_config('test.unsub', t::text, false);
end $$;
set role anon;
do $$ begin if email_unsubscribe(current_setting('test.unsub')::uuid, 'weekly') <> 'Ayo' then raise exception 'unsubscribe failed'; end if; end $$;
reset role;
set role service_role;
do $$ begin if exists (select 1 from email_due('2026-12-27 08:00Z') where kind = 'weekly') then raise exception 'weekly after unsubscribe'; end if; end $$;
reset role;
\echo PROFILE AND EMAIL TESTS PASSED

-- Admin dashboard: anonymous events in, an admin-only summary out
-- (past events inserted directly; the app's own events are always stamped "now")
insert into app_events (name, props, device, created_at) values
  ('app_open', '{}', 'dev-aaaa1111', now() - interval '10 days'),
  ('app_open', '{}', 'dev-aaaa1111', now() - interval '8 days'),   -- came back within 7 days
  ('app_open', '{}', 'dev-bbbb2222', now() - interval '2 days');
set role anon;
insert into app_events (name, props, device, created_at) values
  ('app_open', '{}', 'dev-aaaa1111', now()),
  ('app_open', '{}', 'dev-cccc3333', now()),
  ('blessing_played', '{"recorded":true}', 'dev-aaaa1111', now()),
  ('blessing_played', '{"recorded":false}', 'dev-cccc3333', now()),
  ('share', '{"kind":"day_card"}', 'dev-aaaa1111', now()),
  ('share', '{"kind":"verse_card"}', 'dev-cccc3333', now());
do $$ begin
  begin perform 1 from app_events; raise exception 'anon read events';
  exception when insufficient_privilege then null; end;
  insert into app_events (name, device, created_at) values ('test_backdate', 'dev-zzzz9999', now() - interval '300 days');
  begin insert into app_events (name, device) values ('app_open', 'BAD DEVICE!'); raise exception 'bad device id accepted';
  exception when check_violation then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"email":"ade@example.com","is_anonymous":false}';
do $$ begin
  begin perform admin_dashboard('Africa/Lagos'); raise exception 'pastor saw the dashboard';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"email":"admin@example.com","is_anonymous":false}';
do $$ declare j jsonb := admin_dashboard('Africa/Lagos'); begin
  if (j->>'total_people')::int <> 3 then raise exception 'total %', j->>'total_people'; end if;
  if (j->>'active_today')::int <> 2 then raise exception 'active today %', j->>'active_today'; end if;
  if (j->>'active_7')::int <> 3 then raise exception 'active 7 %', j->>'active_7'; end if;
  if (j->>'blessings_7')::int <> 2 then raise exception 'blessings %', j->>'blessings_7'; end if;
  if (j->'shares_7'->>'day_card')::int <> 1 then raise exception 'shares %', j->'shares_7'; end if;
  if jsonb_array_length(j->'active_by_day') <> 30 or jsonb_array_length(j->'new_by_week') <> 12 then raise exception 'series lengths'; end if;
  -- dev-aaaa1111 joined 10 days ago and came back 2 days later
  if not exists (select 1 from jsonb_array_elements(j->'back_by_week') x where (x->>1)::int = 1 and (x->>2)::int = 1) then raise exception 'coming back %', j->'back_by_week'; end if;
  if (j->'health'->>'db_bytes')::bigint <= 0 then raise exception 'health'; end if;
end $$;
reset role;
do $$ begin if (select created_at from app_events where name = 'test_backdate') < now() - interval '1 minute' then raise exception 'app backdated an event'; end if; end $$;
\echo ADMIN DASHBOARD TESTS PASSED
