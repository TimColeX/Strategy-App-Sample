-- Church details shown to people deciding to follow (address, website, service
-- times), and up to three Bible passages per church post (was one).

alter table public.churches
  add column if not exists address text not null default '' check (char_length(address) <= 120),
  add column if not exists website text not null default '' check (char_length(website) <= 120),
  add column if not exists service_times text not null default '' check (char_length(service_times) <= 80);

alter table public.church_posts
  add column if not exists refs text[] not null default '{}'
    check (cardinality(refs) <= 3 and array_position(refs, null) is null and char_length(array_to_string(refs, '|')) <= 130);

-- Posts written with the single passage field keep their passage.
update public.church_posts set refs = array[ref] where ref is not null and ref <> '' and cardinality(refs) = 0;

-- The admin still only changes whether a post is taken down (now including its passages).
create or replace function public.church_post_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor text := public.staff_email();
  is_admin boolean := coalesce(public.staff_role() = 'admin', false);
  active boolean;
begin
  if tg_op = 'INSERT' then
    new.author_email := actor; new.status := 'live'; new.taken_down_by := null; new.taken_down_at := null;
    new.created_at := now(); new.updated_at := now();
  else
    new.church_id := old.church_id; new.author_email := old.author_email; new.created_at := old.created_at; new.updated_at := now();
    if is_admin and new.church_id not in (select public.my_churches()) then
      -- The admin only changes whether a post is taken down.
      new.title := old.title; new.body := old.body; new.ref := old.ref; new.refs := old.refs; new.starts_on := old.starts_on; new.ends_on := old.ends_on;
      if new.status not in ('taken_down') then new.status := case when old.status = 'taken_down' then 'live' else old.status end; end if;
    else
      if old.status = 'taken_down' then raise exception 'taken_down'; end if;
      if new.status = 'taken_down' then new.status := old.status; end if;
    end if;
    if new.status = 'taken_down' and old.status <> 'taken_down' then new.taken_down_by := actor; new.taken_down_at := now();
    elsif new.status <> 'taken_down' then new.taken_down_by := null; new.taken_down_at := null;
    else new.taken_down_by := old.taken_down_by; new.taken_down_at := old.taken_down_at; end if;
  end if;
  if not is_admin then
    select c.status = 'active' into active from churches c where c.id = new.church_id;
    if not coalesce(active, false) then raise exception 'church_paused'; end if;
  end if;
  insert into content_log (content_id, actor, action, detail)
  values (new.id, actor, 'church_post:' || case when tg_op = 'INSERT' then 'posted' else
      case when new.status = 'taken_down' and old.status <> 'taken_down' then 'taken_down'
           when new.status <> 'taken_down' and old.status = 'taken_down' then 'restored'
           when new.status = 'ended' and old.status <> 'ended' then 'ended' else 'edited' end end,
    jsonb_build_object('kind', 'church_post', 'church', (select name from churches where id = new.church_id), 'payload', jsonb_build_object('title', new.title)));
  return new;
end;
$$;

-- The admin sees the details a church added.
create or replace function public.admin_churches()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.staff_role() is distinct from 'admin' then raise exception 'admins_only'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'slug', c.slug, 'name', c.name, 'city', c.city, 'status', c.status, 'created_at', c.created_at, 'sign_as', c.sign_as,
      'address', c.address, 'website', c.website, 'service_times', c.service_times,
      'followers', (select count(*) from church_follows f where f.church_id = c.id),
      'posts_7', (select count(*) from church_posts p where p.church_id = c.id and p.created_at > now() - interval '7 days'),
      'leaders', coalesce((select jsonb_agg(jsonb_build_object('email', l.email, 'name', l.name, 'last_seen_at', l.last_seen_at) order by l.added_at)
                          from church_leaders l where l.church_id = c.id), '[]'::jsonb)
    ) order by c.status, c.name)
    from churches c), '[]'::jsonb);
end;
$$;

