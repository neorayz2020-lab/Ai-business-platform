-- Security hardening (December 2026 security review). Additive and reversible; no data is changed.
-- 1. Fake-order flood protection: the public checkout (create_public_store_order) is open to anyone, so a bot could
--    place thousands of fake orders and drain stock. A trigger caps new orders per store and per customer contact.
--    The checkout runs in one transaction, so a refused order also rolls back its stock change.
create index if not exists ecommerce_orders_store_created_idx on public.ecommerce_orders(store_id, created_at desc);

create or replace function public.nb_order_rate_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare n integer;
begin
  select count(*) into n from public.ecommerce_orders
   where store_id = new.store_id and created_at > now() - interval '10 minutes';
  if n >= 40 then
    raise exception 'Too many orders right now, please try again in a few minutes' using errcode = 'P0001';
  end if;
  if coalesce(new.customer_phone, '') <> '' or coalesce(new.customer_email, '') <> '' then
    select count(*) into n from public.ecommerce_orders
     where store_id = new.store_id and created_at > now() - interval '1 hour'
       and ((coalesce(new.customer_phone, '') <> '' and customer_phone = new.customer_phone)
         or (coalesce(new.customer_email, '') <> '' and customer_email = new.customer_email));
    if n >= 8 then
      raise exception 'Too many orders from the same customer, please try again later' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.nb_order_rate_guard() from public, anon, authenticated;

drop trigger if exists nb_order_rate_guard on public.ecommerce_orders;
create trigger nb_order_rate_guard before insert on public.ecommerce_orders
  for each row execute function public.nb_order_rate_guard();

-- 2. Least privilege: anonymous visitors only ever READ published stores/products (RLS already blocks writes;
--    this removes the unused write grants as a second layer).
revoke insert, update, delete, truncate, references, trigger on public.ecommerce_stores from anon;
revoke insert, update, delete, truncate, references, trigger on public.ecommerce_products from anon;
