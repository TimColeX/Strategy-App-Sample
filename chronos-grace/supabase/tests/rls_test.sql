-- Run after stub_supabase.sql + the migration. Raises on any failure.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');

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
  -- dates relative to today (the function only keeps upcoming ones)
  if circle_reminders_replace(jsonb_build_array(jsonb_build_object('date', current_date + 1, 'title', 'Bisi''s birthday is tomorrow'), jsonb_build_object('date', current_date + 20, 'title', 'Later'))) <> 2 then raise exception 'reminders not saved'; end if;
  if circle_reminders_replace(jsonb_build_array(jsonb_build_object('date', current_date + 1, 'title', 'Bisi''s birthday is tomorrow'))) <> 1 then raise exception 'reminders not replaced'; end if;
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
  if (select count(*) from push_take_due((current_date::text || ' 17:00Z')::timestamptz)) <> 0 then raise exception 'sent too early'; end if;
  -- 20:00 Lagos today: tomorrow's lines (own reminder; Ayo's birthday is 14 March, so none from the invite)
  select * into r from push_take_due((current_date::text || ' 19:00Z')::timestamptz);
  if r.for_date <> current_date + 1 or r.lines <> array['Bisi''s birthday is tomorrow'] then raise exception 'due wrong %', r; end if;
  if (select count(*) from push_take_due((current_date::text || ' 21:00Z')::timestamptz)) <> 0 then raise exception 'sent twice'; end if;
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
\echo CIRCLE PART 2 TESTS PASSED
reset role;
set role anon;
do $$ declare r record; begin
  select * into r from circle_share_info(current_setting('test.tok')::uuid);
  if r.inviter_name is null or r.birth_date is null then raise exception 'share info missing %', r; end if;
  if exists (select 1 from circle_share_info(gen_random_uuid())) then raise exception 'share info for a wrong token'; end if;
  if not circle_share_remove(current_setting('test.tok')::uuid) then raise exception 'remove failed'; end if;
  if exists (select 1 from circle_share_info(current_setting('test.tok')::uuid)) then raise exception 'share info after removal'; end if;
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

-- Signed cards: name-only signatures, organiser control, honoree link, closing a week after the day
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into cards (id, gift_token, member_key, honoree_name, organizer_name, occasion, title, occasion_date, verse_ref, verse_text)
values ('cccccccc-1111-0000-0000-000000000001', 'dddddddd-1111-0000-0000-000000000001', 'm-liz', 'Liz', 'Rotimi', 'birthday', 'Happy birthday, Liz', current_date, 'Numbers 6:24-25', 'The LORD bless thee, and keep thee');
insert into card_signatures (card_id, name) values ('cccccccc-1111-0000-0000-000000000001', 'Rotimi');
do $$ begin
  if (select closes_at from cards) <> (current_date + 8)::timestamptz then raise exception 'closes_at not set'; end if;
  begin insert into cards (honoree_name, organizer_name, occasion, title, occasion_date, verse_ref, verse_text) values ('X', 'Y', 'birthday', 'T', current_date - 30, 'R', 'V'); raise exception 'past day accepted';
  exception when sqlstate '22023' then null; end;
end $$;
reset role;
set role anon;
set request.jwt.claim.sub = '';
do $$ declare r record; n text[]; begin
  begin perform 1 from cards; raise exception 'anon read cards'; exception when insufficient_privilege then null; end;
  begin perform 1 from card_signatures; raise exception 'anon read names'; exception when insufficient_privilege then null; end;
  select * into r from card_invite('cccccccc-1111-0000-0000-000000000001');
  if r.signed <> 1 or not r.is_open or r.honoree_name <> 'Liz' then raise exception 'invite %', r; end if;
  n := card_sign('cccccccc-1111-0000-0000-000000000001', '  Ruth   A. ');
  if n <> array['Rotimi', 'Ruth A.'] then raise exception 'names after signing %', n; end if;
  begin perform card_sign('cccccccc-1111-0000-0000-000000000001', '   '); raise exception 'blank name accepted'; exception when sqlstate '22023' then null; end;
  begin perform card_sign(gen_random_uuid(), 'X'); raise exception 'unknown card signed'; exception when sqlstate 'P0002' then null; end;
  select * into r from card_gift('dddddddd-1111-0000-0000-000000000001');
  if r.names <> array['Rotimi', 'Ruth A.'] or r.verse_ref <> 'Numbers 6:24-25' then raise exception 'gift %', r; end if;
  if (select count(*) from card_gift(gen_random_uuid())) <> 0 then raise exception 'guessed gift link'; end if;
end $$;
reset role;
-- The organiser removes a name; a stranger can't see or remove anything
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  if (select count(*) from cards) + (select count(*) from card_signatures) <> 0 then raise exception 'stranger sees cards'; end if;
  delete from card_signatures; -- removes nothing (not theirs)
end $$;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
delete from card_signatures where name = 'Ruth A.';
do $$ begin if (select count(*) from card_signatures) <> 1 then raise exception 'organiser could not remove a name'; end if; end $$;
reset role;
-- A week after the day the card closes: no signing, and the honoree's page shows no names
update cards set occasion_date = current_date - 9;
set role anon;
do $$ declare r record; begin
  begin perform card_sign('cccccccc-1111-0000-0000-000000000001', 'Late'); raise exception 'signed a closed card'; exception when sqlstate 'P0001' then null; end;
  select * into r from card_gift('dddddddd-1111-0000-0000-000000000001');
  if r.is_open or cardinality(r.names) <> 0 then raise exception 'closed card still shows names'; end if;
end $$;
reset role;
\echo SIGNED CARD TESTS PASSED

-- Morning verse and separate evening reminders
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  perform push_subscribe('https://push.example.com/m', 'km', 'am', 'UTC');
  perform push_settings('https://push.example.com/m', false, '07:00',
    '[{"date":"2027-01-05","title":"Day 100 ✦","body":"“Blessed is the man” Psalm 1:1"},{"date":"bad","title":"x"}]');
  if (select jsonb_array_length(morning_lines) from push_subscriptions where endpoint = 'https://push.example.com/m') <> 1 then raise exception 'morning lines not cleaned'; end if;
end $$;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  begin perform push_settings('https://push.example.com/m', true, null); raise exception 'changed someone else''s device';
  exception when others then if sqlerrm like 'changed%' then raise; end if; end;
  begin perform * from push_take_morning(); raise exception 'app may not run the morning job';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into content (kind, status, author_email, payload, starts_on) values ('verse_pick', 'approved', 'admin@example.com', '{"ref":"Psalm 23:1","translation":"kjv"}', '2027-01-08');
do $$ declare r record; n int; begin
  if exists (select 1 from push_take_morning('2027-01-05 06:30Z') where endpoint = 'https://push.example.com/m') then raise exception 'sent before the chosen time'; end if;
  select * into r from push_take_morning('2027-01-05 07:10Z') where endpoint = 'https://push.example.com/m';
  if r.title is distinct from 'Day 100 ✦' or r.body not like '%Psalm 1:1' then raise exception 'morning line wrong %', r; end if;
  if exists (select 1 from push_take_morning('2027-01-05 08:00Z') where endpoint = 'https://push.example.com/m') then raise exception 'morning sent twice'; end if;
  select * into r from push_take_morning('2027-01-06 07:10Z') where endpoint = 'https://push.example.com/m';
  if r.title is distinct from 'Today''s verse ✦' then raise exception 'fallback missing %', r; end if;
  if exists (select 1 from push_take_morning('2027-01-07 11:00Z') where endpoint = 'https://push.example.com/m') then raise exception 'sent too late in the day'; end if;
  select * into r from push_take_morning('2027-01-08 07:05Z') where endpoint = 'https://push.example.com/m';
  if r.body not like 'Today''s verse is Psalm 23:1%' then raise exception 'published pick ignored %', r; end if;
  if exists (select 1 from push_take_due('2027-01-05 19:30Z') where endpoint = 'https://push.example.com/m') then raise exception 'evening reminder sent with reminders off'; end if;
end $$;
\echo MORNING VERSE TESTS PASSED

-- People per country (admin only)
insert into app_events (name, props, device) values
  ('app_open', '{"country":"CA"}', 'dev-country-1'), ('app_open', '{"country":"ca"}', 'dev-country-2'),
  ('app_open', '{"country":"NG"}', 'dev-country-3'), ('app_open', '{}', 'dev-country-4'),
  ('app_open', '{}', 'dev-country-1'), ('app_open', '{"country":"<x>"}', 'dev-country-5');
set role authenticated;
set request.jwt.claims = '{"email":"ade@example.com","is_anonymous":false}';
do $$ begin
  begin perform * from admin_countries(); raise exception 'non-admin saw countries';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"email":"admin@example.com","is_anonymous":false}';
do $$ declare ca bigint; ng bigint; unk bigint; begin
  select people into ca from admin_countries(30) where country = 'CA';
  select people into ng from admin_countries(30) where country = 'NG';
  select people into unk from admin_countries(30) where country is null;
  if ca is distinct from 2 or ng is distinct from 1 then raise exception 'country counts wrong ca=% ng=%', ca, ng; end if;
  if unk < 2 then raise exception 'unknown devices not counted %', unk; end if;            -- dev-country-4 and -5 (and older test opens)
  if exists (select 1 from admin_countries(30) where country = '<X>') then raise exception 'bad code accepted'; end if;
end $$;
reset role;
\echo COUNTRY TESTS PASSED

-- Sharing as someone who already uses the app: linked to their account
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into circle_invites (id, inviter_name, invitee_name) values ('eeeeeeee-0000-0000-0000-000000000001', 'Adam', 'Eve'), ('eeeeeeee-0000-0000-0000-000000000002', 'Adam', 'Guest');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ declare tok uuid; begin
  tok := circle_invite_accept('eeeeeeee-0000-0000-0000-000000000001', '1990-05-15');
  if (select count(*) from circle_my_shares()) <> 1 or (select inviter_name from circle_my_shares()) <> 'Adam' then raise exception 'my shares missing'; end if;
  if circle_my_shares_set_birth('1990-05-16') <> 1 then raise exception 'birth not updated'; end if;
  if circle_my_shares_set_birth('1990-05-16') <> 0 then raise exception 'birth updated twice'; end if;
  begin perform circle_my_shares_set_birth('2999-01-01'); raise exception 'future date accepted';
  exception when others then if sqlerrm like 'future%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if (select count(*) from circle_my_shares()) <> 0 then raise exception 'saw someone else''s shares'; end if;
  if circle_my_shares_set_birth('1980-01-01') <> 0 then raise exception 'changed someone else''s date'; end if;
end $$;
reset role;
set request.jwt.claim.sub = '';
set role anon;
do $$ begin perform circle_invite_accept('eeeeeeee-0000-0000-0000-000000000002', '1985-01-01'); end $$;
reset role;
do $$ begin
  if (select birth_date from circle_shared where invite_id = 'eeeeeeee-0000-0000-0000-000000000001') <> '1990-05-16' then raise exception 'linked date wrong'; end if;
  if (select sharer from circle_shared where invite_id = 'eeeeeeee-0000-0000-0000-000000000002') is not null then raise exception 'guest share linked'; end if;
end $$;
\echo LINKED SHARE TESTS PASSED

-- Private backup (Circle, Bible marks and journey)
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into user_backup (circle, circle_at) values ('[{"id":"a","name":"Ada"}]', 1000);
update user_backup set circle_at = 2000 where user_id = auth.uid();
do $$ begin
  if (select circle_at from user_backup) <> 2000 then raise exception 'backup not updated'; end if;
  begin insert into user_backup (user_id) values ('22222222-2222-2222-2222-222222222222'); raise exception 'wrote someone else''s backup';
  exception when insufficient_privilege or check_violation then null; when others then if sqlerrm like 'wrote%' then raise; end if; end;
  begin update user_backup set circle = '{"not":"a list"}' where user_id = auth.uid(); raise exception 'bad circle accepted';
  exception when check_violation then null; end;
end $$;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  if (select count(*) from user_backup) <> 0 then raise exception 'saw someone else''s backup'; end if;
  update user_backup set circle = '[]' where user_id = '11111111-1111-1111-1111-111111111111';
end $$;
reset role;
set request.jwt.claim.sub = '';
set role anon;
do $$ begin begin perform 1 from user_backup; raise exception 'anon read backups'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin if (select jsonb_array_length(circle) from user_backup where user_id = '11111111-1111-1111-1111-111111111111') <> 1 then raise exception 'backup changed by a stranger'; end if; end $$;
\echo BACKUP TESTS PASSED

-- Both-ways matching by account
-- user 1 (Rotimi) invites user 2 (Adam); Adam accepts signed in. Adam invites Rotimi; Rotimi accepts signed in.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into circle_invites (id, inviter_name, invitee_name) values ('abababab-0000-0000-0000-000000000001', 'Rotimi', 'Adam K.');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into circle_invites (id, inviter_name, invitee_name) values ('abababab-0000-0000-0000-000000000002', 'Adam', 'Rotimi');
do $$ begin perform circle_invite_accept('abababab-0000-0000-0000-000000000001', '1990-03-03'); end $$;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ declare r record; begin
  if (select count(*) from circle_mutual() where invite_id = 'abababab-0000-0000-0000-000000000001') <> 0 then raise exception 'matched before Rotimi shared'; end if;
  perform circle_invite_accept('abababab-0000-0000-0000-000000000002', '1976-05-15');
  select * into r from circle_mutual() where invite_id = 'abababab-0000-0000-0000-000000000001';
  if r.remove_token is null then raise exception 'not matched by account (names differ: Adam K. / Adam)'; end if;
  if r.remove_token <> (select remove_token from circle_my_shares() where inviter_name = 'Adam') then raise exception 'matched the wrong share'; end if;
end $$;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  if (select count(*) from circle_mutual() where invite_id = 'abababab-0000-0000-0000-000000000002') <> 1 then raise exception 'Adam''s side not matched'; end if;
  if exists (select 1 from circle_mutual() where invite_id = 'abababab-0000-0000-0000-000000000001') then raise exception 'saw someone else''s invite'; end if;
end $$;
reset role;
\echo MUTUAL MATCH TESTS PASSED

-- Days that matter: in the backup, emailed a week before and on the day
reset role;
do $$ declare uid uuid; n int; begin
  insert into auth.users (id, email, email_confirmed_at) values ('d1d1d1d1-0000-0000-0000-000000000001', 'days@example.com', now()) returning id into uid;
  insert into profiles (user_id, name, birth_date, tz) values (uid, 'Rotimi', '1976-05-15', 'UTC');
  insert into user_backup (user_id, days, days_at) values (uid,
    jsonb_build_array(jsonb_build_object('id', 'w1', 'name', 'Our wedding', 'date', (current_date + 7)::text, 'why', 'The day we become one.'),
                      jsonb_build_object('id', 'b1', 'name', 'Baby is due', 'date', current_date::text),
                      jsonb_build_object('id', 'x', 'name', 'bad', 'date', 'soon')), 1);
  select count(*) into n from email_due(now() + interval '8 hours') where user_id = uid and key like 'myday:%';
  -- 07:00+ local is needed; check both kinds appear at a time after 7 am UTC
  select count(*) into n from email_due(date_trunc('day', now()) + interval '9 hours') where user_id = uid and key like 'myday:%';
  if n <> 2 then raise exception 'expected 2 day-that-matters emails, got %', n; end if;
  if not exists (select 1 from email_due(date_trunc('day', now()) + interval '9 hours') where user_id = uid and key = 'myday:w1:' || (current_date + 7) || ':week' and data->>'myday' = 'Our wedding') then raise exception 'week email missing'; end if;
  insert into email_log (user_id, kind, key) values (uid, 'milestone', 'myday:b1:' || current_date || ':day');
  if exists (select 1 from email_due(date_trunc('day', now()) + interval '9 hours') where user_id = uid and key like 'myday:b1:%') then raise exception 'sent twice'; end if;
end $$;
\echo DAYS THAT MATTER TESTS PASSED

-- Verse likes (Bible Scroll)
do $$ declare got int; begin
  perform set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
  if like_verse(19, 23, 1, true) <> 1 then raise exception 'first like'; end if;
  if like_verse(19, 23, 1, true) <> 1 then raise exception 'double like counted'; end if;
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  if like_verse(19, 23, 1, true) <> 2 then raise exception 'second person'; end if;
  select count(*) into got from chapter_likes(19, 23) x where x.v = 1 and x.n = 2 and x.mine;
  if got <> 1 then raise exception 'chapter_likes mine'; end if;
  if like_verse(19, 23, 1, false) <> 1 then raise exception 'unlike'; end if;
  if like_verse(19, 23, 1, false) <> 1 then raise exception 'double unlike'; end if;
  begin perform like_verse(67, 1, 1, true); raise exception 'bad verse accepted'; exception when invalid_parameter_value then null; end;
  delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
  if exists (select 1 from verse_like_counts where b = 19 and c = 23 and v = 1 and n <> 0) then raise exception 'deleted account still counted'; end if;
end $$;
set role anon;
do $$ begin
  begin perform 1 from verse_likes; raise exception 'anon read likes'; exception when insufficient_privilege then null; end;
  perform * from chapter_likes(19, 23);
  begin perform like_verse(1, 1, 1, true); raise exception 'anon liked'; exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo VERSE LIKE TESTS PASSED
