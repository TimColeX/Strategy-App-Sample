-- Following a church from the app (step 1: built, switched on per phone for testing).
-- People follow up to 3 churches. A church only ever sees how many follow, never who.

-- Erasing an account removes its follows; "muted" keeps a church's posts off Home.
alter table public.church_follows
  add column if not exists muted boolean not null default false;
do $$ begin
  alter table public.church_follows
    add constraint church_follows_user_fk foreign key (user_id) references auth.users (id) on delete cascade;
exception when duplicate_object then null; end $$;
create index if not exists church_follows_user on public.church_follows (user_id);

-- Only active churches, at most 3 each, and always for yourself.
create or replace function public.church_follow_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  new.user_id := auth.uid();
  if tg_op = 'UPDATE' then
    new.church_id := old.church_id; new.created_at := old.created_at;
    return new;
  end if;
  if not exists (select 1 from churches where id = new.church_id and status = 'active') then
    raise exception 'church_unavailable';
  end if;
  if (select count(*) from church_follows where user_id = new.user_id) >= 3 then
    raise exception 'follow_limit';
  end if;
  return new;
end;
$$;
drop trigger if exists church_follow_guard on public.church_follows;
create trigger church_follow_guard before insert or update on public.church_follows
  for each row execute function public.church_follow_guard();

-- What anyone may see about an active church (the follow page, search, About).
create or replace function public.church_card(c public.churches)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'city', c.city, 'sign_as', c.sign_as,
    'word', c.word, 'word_updated_at', c.word_updated_at, 'address', c.address, 'website', c.website, 'service_times', c.service_times);
$$;

-- The page behind astarinus.com/c/<slug>: works before sign-in.
create or replace function public.church_public(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.church_card(c) from churches c where c.slug = lower(btrim(p_slug)) and c.status = 'active';
$$;

-- Search by name or city (only churches added in the admin, and active).
create or replace function public.church_search(p_q text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := btrim(coalesce(p_q, ''));
begin
  if char_length(q) < 2 then return '[]'::jsonb; end if;
  q := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((
    select jsonb_agg(public.church_card(c) || jsonb_build_object('following',
             exists (select 1 from church_follows f where f.church_id = c.id and f.user_id = auth.uid())) order by c.name)
    from (select * from churches where status = 'active' and (name ilike q or city ilike q) order by name limit 20) c), '[]'::jsonb);
end;
$$;

-- The caller's churches, with their recent posts (newest first; the app decides what shows today).
create or replace function public.my_church_feed()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.church_card(c) || jsonb_build_object(
      'muted', f.muted, 'followed_at', f.created_at, 'active', c.status = 'active',
      'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'body', p.body,
                  'refs', case when cardinality(p.refs) > 0 then to_jsonb(p.refs) when p.ref is not null then jsonb_build_array(p.ref) else '[]'::jsonb end,
                  'starts_on', p.starts_on, 'ends_on', p.ends_on, 'ended', p.status = 'ended', 'created_at', p.created_at) order by p.starts_on desc, p.created_at desc)
                from (select * from church_posts p where p.church_id = c.id and p.status <> 'taken_down'
                        and p.starts_on <= current_date + 1 and p.ends_on >= current_date - 30
                      order by p.starts_on desc, p.created_at desc limit 10) p), '[]'::jsonb))
    order by f.created_at), '[]'::jsonb)
  from church_follows f join churches c on c.id = f.church_id
  where f.user_id = auth.uid();
$$;

revoke all on function public.church_public(text), public.church_search(text), public.my_church_feed() from public;
grant execute on function public.church_public(text) to anon, authenticated;
grant execute on function public.church_search(text), public.my_church_feed() to authenticated;
