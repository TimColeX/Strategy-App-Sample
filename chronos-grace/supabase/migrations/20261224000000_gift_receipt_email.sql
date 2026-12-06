-- The email the giver typed for their Stripe receipt, so the thank-you screen
-- can offer it back ("Keep your violet heart") to someone who hasn't added an
-- email in the app yet. Only the giver can read it, and only for a day.
alter table public.gifts add column if not exists receipt_email text;

create or replace function public.gift_receipt_email()
returns text language sql stable security definer set search_path = public as $$
  select receipt_email from gifts
   where auth.uid() is not null and user_id = auth.uid()
     and receipt_email is not null and created_at > now() - interval '1 day'
   order by created_at desc limit 1;
$$;
revoke all on function public.gift_receipt_email() from public, anon;
grant execute on function public.gift_receipt_email() to authenticated;
