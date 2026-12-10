-- NovaBuild AI: universal product model for every kind of store (additive only; existing rows keep working).
-- Products: sale price, brand, image gallery, product type, flexible attributes (specs that fit the category:
-- ingredients, warranty, material, dimensions...). Variants may carry their own price: {"name":"XL","price":129}.
-- Stores: a category that drives the storefront design and the AI. Prices are still decided only on the server.
begin;

alter table public.ecommerce_products add column if not exists sale_price numeric(12,2) check (sale_price is null or sale_price >= 0);
alter table public.ecommerce_products add column if not exists brand text not null default '' check (char_length(brand) <= 120);
alter table public.ecommerce_products add column if not exists images jsonb not null default '[]'::jsonb
  check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 12 and pg_column_size(images) < 12000);
alter table public.ecommerce_products add column if not exists product_type text not null default 'physical'
  check (product_type in ('physical','custom','bundle','preorder','digital'));
alter table public.ecommerce_products add column if not exists attributes jsonb not null default '{}'::jsonb
  check (jsonb_typeof(attributes) = 'object' and pg_column_size(attributes) < 12000);

alter table public.ecommerce_stores add column if not exists category text not null default ''
  check (category in ('','jewelry','fashion','food','home','electronics','beauty','sports','pets','kids','auto','special','custom'));

-- The public storefront may read the new display columns (never cost, owner or private settings).
grant select (sale_price, brand, images, product_type, attributes) on public.ecommerce_products to anon;
grant select (category) on public.ecommerce_stores to anon;

-- Checkout: same rules as before, plus the effective unit price:
--   variant price (if that option has one) -> otherwise sale price (only if lower than the price) -> otherwise price.
create or replace function public.create_public_store_order(p_store_slug text, p_customer jsonb, p_items jsonb, p_shipping numeric default 0, p_customer_note text default '', p_coupon_code text default '')
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_store public.ecommerce_stores%rowtype; v_order_id uuid; v_order_number text;
  v_customer_name text; v_email text; v_phone text; v_address jsonb;
  v_subtotal numeric(12,2) := 0; v_shipping numeric(12,2) := 0; v_discount numeric(12,2) := 0;
  v_coupon_code text := ''; v_coupon public.ecommerce_coupons%rowtype;
  v_item jsonb; v_product public.ecommerce_products%rowtype; v_qty integer; v_variant text; v_unit numeric(12,2); v_vprice numeric(12,2);
  v_lines jsonb := '[]'::jsonb; v_line jsonb; v_existing public.ecommerce_orders%rowtype;
  v_signature text;
begin
  if p_customer is null or jsonb_typeof(p_customer) <> 'object' then raise exception 'Invalid customer details' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'Cart must contain between 1 and 30 items' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <>
     (select count(distinct (coalesce(value->>'product_id','') || '|' || coalesce(value->>'variant',''))) from jsonb_array_elements(p_items)) then
    raise exception 'Duplicate product lines are not allowed' using errcode = '22023';
  end if;

  v_customer_name := left(trim(coalesce(p_customer->>'name','')),160);
  v_email := left(trim(coalesce(p_customer->>'email','')),254);
  v_phone := left(trim(coalesce(p_customer->>'phone','')),40);
  v_address := case when jsonb_typeof(p_customer->'address') = 'object' then p_customer->'address' else '{}'::jsonb end;
  if v_customer_name = '' then raise exception 'Customer name is required' using errcode = '22023'; end if;
  if v_phone = '' and v_email = '' then raise exception 'A phone number or email is required' using errcode = '22023'; end if;
  if v_phone <> '' and v_phone !~ '^[0-9+()\- ]{7,40}$' then raise exception 'Invalid phone number' using errcode = '22023'; end if;
  if v_email <> '' and v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email address' using errcode = '22023'; end if;

  select * into v_store from public.ecommerce_stores where slug = p_store_slug and status = 'published';
  if not found then raise exception 'Store not found or not published' using errcode = 'P0002'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid product in cart' using errcode = '22023';
    end if;
    v_qty := case when coalesce(v_item->>'quantity','') ~ '^[0-9]{1,2}$' then (v_item->>'quantity')::integer else 0 end;
    if v_qty < 1 or v_qty > 99 then raise exception 'Invalid item quantity' using errcode = '22023'; end if;
    v_variant := left(trim(coalesce(v_item->>'variant','')),100);
    select * into v_product from public.ecommerce_products
      where id = (v_item->>'product_id')::uuid and store_id = v_store.id and is_active = true;
    if not found then raise exception 'Product unavailable' using errcode = 'P0002'; end if;
    if jsonb_array_length(v_product.variants) > 0 then
      if not exists (select 1 from jsonb_array_elements(v_product.variants) e
                     where (case when jsonb_typeof(e) = 'string' then e #>> '{}' else e->>'name' end) = v_variant) then
        raise exception 'Please choose a valid option for product: %', v_product.name using errcode = '22023';
      end if;
    elsif v_variant <> '' then
      raise exception 'Invalid option for product: %', v_product.name using errcode = '22023';
    end if;
    v_vprice := (select (e->>'price')::numeric from jsonb_array_elements(v_product.variants) e
                 where jsonb_typeof(e) = 'object' and e->>'name' = v_variant and coalesce(e->>'price','') ~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' limit 1);
    v_unit := coalesce(v_vprice, case when v_product.sale_price is not null and v_product.sale_price < v_product.price then v_product.sale_price else v_product.price end);
    v_subtotal := v_subtotal + (v_unit * v_qty);
    v_lines := v_lines || jsonb_build_object('product_id', v_product.id, 'quantity', v_qty, 'variant', v_variant, 'unit', v_unit);
  end loop;

  v_signature := (select string_agg((l->>'product_id') || ':' || (l->>'variant') || ':' || (l->>'quantity'), ',' order by l->>'product_id', l->>'variant')
                  from jsonb_array_elements(v_lines) l);
  for v_existing in
    select o.* from public.ecommerce_orders o
    where o.store_id = v_store.id and o.customer_phone = v_phone and o.customer_email = v_email
      and o.subtotal = round(v_subtotal,2) and o.created_at > now() - interval '2 minutes' and o.status = 'pending'
    order by o.created_at desc
  loop
    if (select string_agg(i.product_id::text || ':' || i.variant || ':' || i.quantity, ',' order by i.product_id::text, i.variant)
        from public.ecommerce_order_items i where i.order_id = v_existing.id) = v_signature then
      return jsonb_build_object('order_id',v_existing.id,'order_number',v_existing.order_number,'subtotal',v_existing.subtotal,
        'shipping',v_existing.shipping_total,'discount',v_existing.discount_total,'total',v_existing.total,
        'currency',v_existing.currency,'coupon_code',v_existing.coupon_code,'payment_status',v_existing.payment_status,'duplicate',true);
    end if;
  end loop;

  for v_line in
    select jsonb_build_object('product_id', l->>'product_id', 'quantity', sum((l->>'quantity')::integer))
    from jsonb_array_elements(v_lines) l group by l->>'product_id' order by l->>'product_id'
  loop
    update public.ecommerce_products
      set stock = stock - (v_line->>'quantity')::integer, updated_at = now()
      where id = (v_line->>'product_id')::uuid and stock >= (v_line->>'quantity')::integer
      returning * into v_product;
    if not found then
      select name into v_customer_name from public.ecommerce_products where id = (v_line->>'product_id')::uuid;
      raise exception 'Insufficient stock for product: %', v_customer_name using errcode = 'P0001';
    end if;
  end loop;

  v_shipping := case when greatest(0,coalesce(v_store.free_shipping_threshold,0)) > 0
                      and v_subtotal >= v_store.free_shipping_threshold then 0
                     else greatest(0,coalesce(v_store.shipping_fee,0)) end;

  v_coupon_code := upper(left(trim(coalesce(p_coupon_code,'')),32));
  if v_coupon_code <> '' then
    select * into v_coupon from public.ecommerce_coupons
      where store_id = v_store.id and code = v_coupon_code and is_active = true
        and (starts_at is null or starts_at <= now()) and (expires_at is null or expires_at > now())
      for update;
    if not found then raise exception 'Invalid or expired coupon code' using errcode = '22023'; end if;
    if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then raise exception 'Coupon usage limit reached' using errcode = '22023'; end if;
    if v_subtotal < v_coupon.minimum_subtotal then raise exception 'Cart does not meet coupon minimum' using errcode = '22023'; end if;
    v_discount := case when v_coupon.discount_type = 'percent' then round(v_subtotal * v_coupon.discount_value / 100, 2) else v_coupon.discount_value end;
    v_discount := least(v_subtotal, greatest(0, v_discount));
  end if;

  v_order_number := 'NB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.ecommerce_orders(store_id,owner_id,order_number,customer_name,customer_email,customer_phone,shipping_address,
    subtotal,shipping_total,discount_total,total,currency,coupon_code,customer_note)
  values (v_store.id,v_store.owner_id,v_order_number,left(trim(coalesce(p_customer->>'name','')),160),v_email,v_phone,v_address,
    round(v_subtotal,2),round(v_shipping,2),round(v_discount,2),round(greatest(0,v_subtotal+v_shipping-v_discount),2),
    v_store.currency,v_coupon_code,left(coalesce(p_customer_note,''),2000))
  returning id into v_order_id;

  for v_line in select value from jsonb_array_elements(v_lines) loop
    select * into v_product from public.ecommerce_products where id = (v_line->>'product_id')::uuid;
    insert into public.ecommerce_order_items(order_id,store_id,owner_id,product_id,product_name,sku,quantity,unit_price,line_total,variant)
    values (v_order_id,v_store.id,v_store.owner_id,v_product.id,v_product.name,v_product.sku,(v_line->>'quantity')::integer,
      (v_line->>'unit')::numeric,round((v_line->>'unit')::numeric*(v_line->>'quantity')::integer,2),v_line->>'variant');
  end loop;

  if v_coupon_code <> '' then
    update public.ecommerce_coupons set used_count = used_count + 1, updated_at = now() where id = v_coupon.id;
  end if;

  return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',round(v_subtotal,2),
    'shipping',round(v_shipping,2),'discount',round(v_discount,2),'total',round(greatest(0,v_subtotal+v_shipping-v_discount),2),
    'currency',v_store.currency,'coupon_code',v_coupon_code,'payment_status','unpaid','duplicate',false);
end;
$function$;

commit;
