-- Signed cards replace the voice "time capsules".
--
-- An organiser starts a card for someone's birthday or milestone (a person in
-- their Circle, or themselves), picks a verse and signs first. Family and
-- friends open the invite (#/sign/<id>), type their name and sign; afterwards
-- they see every name. The organiser sends the person their own link
-- (#/card/<gift_token>) whenever they like. Signing and the card page stay
-- open until a week after the day, then close. Only names are stored: no
-- messages, no voice notes, no images (the phone draws the card).

create table public.cards (
  id uuid primary key default gen_random_uuid(),                -- the invite link
  gift_token uuid not null default gen_random_uuid() unique,    -- the honoree's link
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  member_key text check (char_length(member_key) <= 64),        -- Circle member (null = the owner's own day)
  honoree_name text not null check (char_length(honoree_name) between 1 and 40),
  organizer_name text not null check (char_length(organizer_name) between 1 and 40),
  occasion text not null check (occasion in ('birthday', 'milestone')),
  title text not null check (char_length(title) between 1 and 80),          -- "Happy birthday, Liz" · "Day 14,000"
  subtitle text check (char_length(subtitle) <= 80),                        -- "Fourteen Thousand Days of Grace"
  occasion_date date not null,
  verse_ref text not null check (char_length(verse_ref) <= 40),
  verse_text text not null check (char_length(verse_text) <= 600),
  closes_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index cards_owner_idx on public.cards (owner, member_key);

create table public.card_signatures (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create index card_signatures_card_idx on public.card_signatures (card_id, created_at);

alter table public.cards enable row level security;
alter table public.card_signatures enable row level security;
create policy "owners manage their cards" on public.cards for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy "owners see their cards' names" on public.card_signatures for select to authenticated
  using (exists (select 1 from cards c where c.id = card_id and c.owner = auth.uid()));
create policy "owners remove names from their cards" on public.card_signatures for delete to authenticated
  using (exists (select 1 from cards c where c.id = card_id and c.owner = auth.uid()));
-- The organiser's own first signature
create policy "owners sign their own cards" on public.card_signatures for insert to authenticated
  with check (exists (select 1 from cards c where c.id = card_id and c.owner = auth.uid()));
grant select, insert, update, delete on public.cards to authenticated;
grant select, insert, delete on public.card_signatures to authenticated;
grant select, insert, update, delete on public.cards, public.card_signatures to service_role;

-- Close a week after the day (set on insert; the day itself can't be moved into the past).
create or replace function public.cards_guard()
returns trigger language plpgsql as $$
begin
  new.closes_at := (new.occasion_date + 8)::timestamptz;
  if tg_op = 'INSERT' and new.occasion_date < current_date - 1 then
    raise exception 'day_has_passed' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger cards_guard before insert or update on public.cards for each row execute function public.cards_guard();

-- Anyone with the invite: what the signing page shows (no names until they sign).
create or replace function public.card_invite(p_id uuid)
returns table (honoree_name text, organizer_name text, title text, occasion text, occasion_date date, signed integer, is_open boolean)
language sql stable security definer set search_path = public as $$
  select c.honoree_name, c.organizer_name, c.title, c.occasion, c.occasion_date,
         (select count(*)::int from card_signatures s where s.card_id = c.id), now() < c.closes_at
  from cards c where c.id = p_id;
$$;

-- Sign (name only). Returns everyone's names, so signers see the card filling up.
create or replace function public.card_sign(p_id uuid, p_name text)
returns text[] language plpgsql security definer set search_path = public as $$
declare c cards; clean text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  select * into c from cards where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if now() >= c.closes_at then raise exception 'closed' using errcode = 'P0001'; end if;
  if char_length(clean) < 1 or char_length(clean) > 40 then raise exception 'bad_name' using errcode = '22023'; end if;
  if (select count(*) from card_signatures where card_id = p_id) >= 300 then raise exception 'full' using errcode = 'P0001'; end if;
  insert into card_signatures (card_id, name) values (p_id, clean);
  return array(select name from card_signatures where card_id = p_id order by created_at);
end;
$$;

-- The honoree's page (their private link): the card and every name, while it's open.
create or replace function public.card_gift(p_token uuid)
returns table (honoree_name text, organizer_name text, title text, subtitle text, occasion text, occasion_date date,
               verse_ref text, verse_text text, names text[], closes_at timestamptz, is_open boolean)
language sql stable security definer set search_path = public as $$
  select c.honoree_name, c.organizer_name, c.title, c.subtitle, c.occasion, c.occasion_date, c.verse_ref, c.verse_text,
         case when now() < c.closes_at then array(select s.name from card_signatures s where s.card_id = c.id order by s.created_at) else '{}' end,
         c.closes_at, now() < c.closes_at
  from cards c where c.gift_token = p_token;
$$;

revoke all on function public.card_invite(uuid), public.card_sign(uuid, text), public.card_gift(uuid) from public;
grant execute on function public.card_invite(uuid), public.card_sign(uuid, text), public.card_gift(uuid) to anon, authenticated;

-- Retire the voice time capsules (their storage policies go with the functions).
drop table if exists public.mosaic_entries cascade;
drop table if exists public.mosaics cascade;
drop function if exists public.mosaic_is_open(uuid) cascade;
drop function if exists public.mosaic_is_unlocked_for_me(uuid) cascade;
drop function if exists public.mosaic_invite(uuid) cascade;
drop function if exists public.mosaic_entry_count(uuid) cascade;
drop function if exists public.mosaic_gift_info(uuid) cascade;
drop function if exists public.mosaic_folder(text) cascade;
