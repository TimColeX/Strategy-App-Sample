-- Bible Scroll: likes on verses, shared across everyone on aSTARinUS.
--
-- Each like is one row (who, which verse); a running total per verse is kept by
-- the like functions, so showing a chapter's totals is one small read. Only the
-- totals are public: nobody can see who liked a verse. One like per person per
-- verse, and a cap of 300 new likes a day per account keeps the totals honest.

create table if not exists public.verse_likes (
  user_id uuid not null references auth.users (id) on delete cascade,
  b smallint not null check (b between 1 and 66),
  c smallint not null check (c between 1 and 150),
  v smallint not null check (v between 1 and 176),
  created_at timestamptz not null default now(),
  primary key (user_id, b, c, v)
);
create index if not exists verse_likes_recent on public.verse_likes (user_id, created_at);
alter table public.verse_likes enable row level security; -- only through the functions below

create table if not exists public.verse_like_counts (
  b smallint not null,
  c smallint not null,
  v smallint not null,
  n integer not null default 0 check (n >= 0),
  primary key (b, c, v)
);
alter table public.verse_like_counts enable row level security;

-- A chapter's totals, and which of them are yours.
create or replace function public.chapter_likes(p_b int, p_c int)
returns table (v int, n int, mine boolean)
language sql stable security definer set search_path = public as $$
  select k.v::int, k.n, exists (select 1 from verse_likes l where l.user_id = auth.uid() and l.b = k.b and l.c = k.c and l.v = k.v)
  from verse_like_counts k
  where k.b = p_b and k.c = p_c and k.n > 0
$$;
revoke all on function public.chapter_likes(int, int) from public;
grant execute on function public.chapter_likes(int, int) to anon, authenticated;

-- Like or unlike a verse. Returns the verse's new total.
create or replace function public.like_verse(p_b int, p_c int, p_v int, p_on boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare total integer; changed integer;
begin
  if auth.uid() is null then raise exception 'sign_in_needed' using errcode = 'P0001'; end if;
  if p_b not between 1 and 66 or p_c not between 1 and 150 or p_v not between 1 and 176 then
    raise exception 'bad_verse' using errcode = '22023';
  end if;
  if p_on then
    if (select count(*) from verse_likes where user_id = auth.uid() and created_at > now() - interval '1 day') >= 300 then
      raise exception 'too_many_likes' using errcode = 'P0001';
    end if;
    insert into verse_likes (user_id, b, c, v) values (auth.uid(), p_b, p_c, p_v) on conflict do nothing;
    get diagnostics changed = row_count;
    if changed > 0 then
      insert into verse_like_counts (b, c, v, n) values (p_b, p_c, p_v, 1)
      on conflict (b, c, v) do update set n = verse_like_counts.n + 1;
    end if;
  else
    -- the verse_likes_forget trigger takes it off the total
    delete from verse_likes where user_id = auth.uid() and b = p_b and c = p_c and v = p_v;
  end if;
  select coalesce((select n from verse_like_counts where b = p_b and c = p_c and v = p_v), 0) into total;
  return total;
end;
$$;
revoke all on function public.like_verse(int, int, int, boolean) from public, anon;
grant execute on function public.like_verse(int, int, int, boolean) to authenticated;

-- Any like that goes (an unlike, or a deleted account's likes by cascade) comes off the total.
create or replace function public.verse_likes_forget()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update verse_like_counts set n = greatest(0, n - 1) where b = old.b and c = old.c and v = old.v;
  return old;
end;
$$;
drop trigger if exists verse_likes_forget on public.verse_likes;
create trigger verse_likes_forget after delete on public.verse_likes for each row execute function public.verse_likes_forget();
