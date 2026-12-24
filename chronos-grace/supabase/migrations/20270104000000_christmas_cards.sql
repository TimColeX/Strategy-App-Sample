-- Christmas cards: short links like astarinus.com/christmas/K7Q2XAB.
--
-- A card is only a sender's first name and a short message. They are stored so the
-- link can be short; nobody can list cards, only open one by its code. The table is
-- reached only through the two functions below (called by the site's server code).

create table if not exists public.christmas_cards (
  code text primary key check (code ~ '^[A-Za-z0-9]{7}$'),
  sender text not null default '' check (char_length(sender) <= 30),
  message text not null default '' check (char_length(message) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists christmas_cards_same on public.christmas_cards (sender, message);
create index if not exists christmas_cards_recent on public.christmas_cards (created_at);
alter table public.christmas_cards enable row level security; -- no policies: functions only

-- Make a card (or return the code of an identical one). Returns its code, or null
-- when nothing was given or too many cards are being made at once.
create or replace function public.create_christmas_card(p_from text, p_msg text)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  s text := left(btrim(regexp_replace(coalesce(p_from, ''), '[<>[:cntrl:]]|\s+', ' ', 'g')), 30);
  m text := left(btrim(regexp_replace(coalesce(p_msg, ''), '[<>{}\[\]\\[:cntrl:]]|\s+', ' ', 'g')), 120);
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  c text;
begin
  s := btrim(regexp_replace(s, '\s+', ' ', 'g')); m := btrim(regexp_replace(m, '\s+', ' ', 'g'));
  if s = '' and m = '' then return null; end if;
  select code into c from christmas_cards where sender = s and message = m limit 1;
  if c is not null then return c; end if;
  -- A brake on floods: at most 3,000 new cards a minute across everyone.
  if (select count(*) from christmas_cards where created_at > now() - interval '1 minute') >= 3000 then return null; end if;
  for attempt in 1..6 loop
    c := '';
    for i in 1..7 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    begin
      insert into christmas_cards (code, sender, message) values (c, s, m);
      return c;
    exception when unique_violation then null;
    end;
  end loop;
  return null;
end $$;
revoke all on function public.create_christmas_card(text, text) from public;
grant execute on function public.create_christmas_card(text, text) to anon, authenticated;

-- Open a card by its code.
create or replace function public.christmas_card(p_code text)
returns table (sender text, message text)
language sql stable security definer set search_path = public as $$
  select k.sender, k.message from christmas_cards k where k.code = p_code
$$;
revoke all on function public.christmas_card(text) from public;
grant execute on function public.christmas_card(text) to anon, authenticated;
