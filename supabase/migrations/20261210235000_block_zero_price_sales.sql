-- Stage 2 safety fix: a product with no price (0) must never be sold.
-- Non-destructive: no data is changed or deleted, existing rows stay as they are.
--
-- 1) Orders: any order line with a unit price of 0 or less is rejected. The trigger runs inside
--    create_public_store_order, so the whole order (including the stock decrement and coupon use) rolls back.
--    This also covers products that are already active with price 0 and variant prices of 0.
create or replace function public.reject_zero_price_order_item()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $function$
begin
  if new.unit_price is null or new.unit_price <= 0 then
    raise exception 'Product price is not set: %', left(coalesce(new.product_name, ''), 120) using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

drop trigger if exists ecommerce_order_items_reject_zero_price on public.ecommerce_order_items;
create trigger ecommerce_order_items_reject_zero_price
  before insert on public.ecommerce_order_items
  for each row execute function public.reject_zero_price_order_item();

-- 2) Products: a product cannot be saved as active (visible in the store) with price 0.
--    NOT VALID = enforced for every new insert/update, existing rows are not checked or touched.
--    Drafts (is_active = false) may still have price 0 while the owner fills in the details.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ecommerce_products_active_needs_price') then
    alter table public.ecommerce_products
      add constraint ecommerce_products_active_needs_price check (is_active = false or price > 0) not valid;
  end if;
end $$;
