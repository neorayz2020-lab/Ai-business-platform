-- NovaBuild AI ecommerce foundation (safe-by-default; payments remain disabled).
create extension if not exists pgcrypto;

create table if not exists public.ecommerce_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  name text not null check (char_length(name) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  currency text not null default 'ILS' check (currency in ('ILS','USD','EUR','GBP')),
  shipping_fee numeric(12,2) not null default 0 check (shipping_fee >= 0),
  free_shipping_threshold numeric(12,2) not null default 0 check (free_shipping_threshold >= 0),
  return_policy text not null default '' check (char_length(return_policy) <= 3000),
  status text not null default 'draft' check (status in ('draft','published','paused')),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ecommerce_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ecommerce_stores(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 180),
  description text not null default '' check (char_length(description) <= 5000),
  category text not null default '' check (char_length(category) <= 100),
  price numeric(12,2) not null check (price >= 0),
  currency text not null default 'ILS' check (currency in ('ILS','USD','EUR','GBP')),
  image_url text not null default '' check (char_length(image_url) <= 2000),
  sku text not null default '' check (char_length(sku) <= 100),
  stock integer not null default 0 check (stock >= 0),
  variants jsonb not null default '[]'::jsonb check (jsonb_typeof(variants) = 'array' and pg_column_size(variants) < 20000),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ecommerce_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ecommerce_stores(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  order_number text not null unique,
  customer_name text not null check (char_length(customer_name) between 1 and 160),
  customer_email text not null default '' check (char_length(customer_email) <= 254),
  customer_phone text not null default '' check (char_length(customer_phone) <= 40),
  shipping_address jsonb not null default '{}'::jsonb check (jsonb_typeof(shipping_address) = 'object' and pg_column_size(shipping_address) < 10000),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  shipping_total numeric(12,2) not null default 0 check (shipping_total >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  total numeric(12,2) not null check (total >= 0),
  currency text not null default 'ILS' check (currency in ('ILS','USD','EUR','GBP')),
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','completed','cancelled','refunded')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','failed','refunded')),
  customer_note text not null default '' check (char_length(customer_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ecommerce_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ecommerce_orders(id) on delete cascade,
  store_id uuid not null references public.ecommerce_stores(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.ecommerce_products(id) on delete set null,
  product_name text not null check (char_length(product_name) between 1 and 180),
  sku text not null default '' check (char_length(sku) <= 100),
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);
create unique index if not exists ecommerce_products_store_sku_unique on public.ecommerce_products(store_id, sku) where sku <> '';
create index if not exists ecommerce_stores_owner_idx on public.ecommerce_stores(owner_id);
create index if not exists ecommerce_products_store_active_idx on public.ecommerce_products(store_id, is_active);
create index if not exists ecommerce_orders_owner_created_idx on public.ecommerce_orders(owner_id, created_at desc);
create index if not exists ecommerce_orders_store_status_idx on public.ecommerce_orders(store_id, status);
create index if not exists ecommerce_order_items_order_idx on public.ecommerce_order_items(order_id);
alter table public.ecommerce_stores enable row level security;
alter table public.ecommerce_products enable row level security;
alter table public.ecommerce_orders enable row level security;
alter table public.ecommerce_order_items enable row level security;
drop policy if exists "store owner manages own stores" on public.ecommerce_stores;
create policy "store owner manages own stores" on public.ecommerce_stores for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "public can view published stores" on public.ecommerce_stores;
create policy "public can view published stores" on public.ecommerce_stores for select to anon, authenticated using (status = 'published');
drop policy if exists "store owner manages own products" on public.ecommerce_products;
create policy "store owner manages own products" on public.ecommerce_products for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and exists (select 1 from public.ecommerce_stores s where s.id = store_id and s.owner_id = auth.uid()));
drop policy if exists "public can view active products in published stores" on public.ecommerce_products;
create policy "public can view active products in published stores" on public.ecommerce_products for select to anon, authenticated using (is_active = true and exists (select 1 from public.ecommerce_stores s where s.id = store_id and s.status = 'published'));
drop policy if exists "store owner can view and manage own orders" on public.ecommerce_orders;
drop policy if exists "store owner can view own orders" on public.ecommerce_orders;
create policy "store owner can view own orders" on public.ecommerce_orders for select to authenticated using (owner_id = auth.uid());
drop policy if exists "store owner can view and manage own order items" on public.ecommerce_order_items;
drop policy if exists "store owner can view own order items" on public.ecommerce_order_items;
create policy "store owner can view own order items" on public.ecommerce_order_items for select to authenticated using (owner_id = auth.uid());
revoke insert, update, delete on public.ecommerce_orders from authenticated;
revoke insert, update, delete on public.ecommerce_order_items from authenticated;
grant select on public.ecommerce_orders, public.ecommerce_order_items to authenticated;

create or replace function public.update_owned_store_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_order public.ecommerce_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  if p_status not in ('pending','confirmed','processing','shipped','completed','cancelled','refunded') then raise exception 'Invalid order status' using errcode = '22023'; end if;
  update public.ecommerce_orders set status = p_status, updated_at = now()
    where id = p_order_id and owner_id = auth.uid() returning * into v_order;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('id',v_order.id,'status',v_order.status,'updated_at',v_order.updated_at);
end; $$;
revoke all on function public.update_owned_store_order_status(uuid,text) from public, anon;
grant execute on function public.update_owned_store_order_status(uuid,text) to authenticated;

-- Public checkout creates a pending order only. Server prices come from the DB; it never marks an order paid.
create or replace function public.create_public_store_order(p_store_slug text, p_customer jsonb, p_items jsonb, p_shipping numeric default 0, p_customer_note text default '')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_store public.ecommerce_stores%rowtype; v_order_id uuid; v_order_number text;
  v_customer_name text; v_email text; v_phone text; v_address jsonb;
  v_subtotal numeric(12,2) := 0; v_shipping numeric(12,2) := 0; v_shipping_fee numeric(12,2) := 0;
  v_free_threshold numeric(12,2) := 0; v_item jsonb; v_product public.ecommerce_products%rowtype;
  v_qty integer; v_count integer := 0;
begin
  if p_customer is null or jsonb_typeof(p_customer) <> 'object' then raise exception 'Invalid customer details' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then raise exception 'Cart must contain between 1 and 30 items' using errcode = '22023'; end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct value->>'product_id') from jsonb_array_elements(p_items)) then raise exception 'Duplicate product lines are not allowed' using errcode = '22023'; end if;
  v_customer_name := left(trim(coalesce(p_customer->>'name','')),160);
  v_email := left(trim(coalesce(p_customer->>'email','')),254); v_phone := left(trim(coalesce(p_customer->>'phone','')),40);
  v_address := case when jsonb_typeof(p_customer->'address') = 'object' then p_customer->'address' else '{}'::jsonb end;
  if v_customer_name = '' then raise exception 'Customer name is required' using errcode = '22023'; end if;
  if length(v_email) > 0 and v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email address' using errcode = '22023'; end if;
  select * into v_store from public.ecommerce_stores where slug = p_store_slug and status = 'published';
  if not found then raise exception 'Store not found or not published' using errcode = 'P0002'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if coalesce(v_item->>'product_id','') !~* '^[0-9a-f-]{36}$' then raise exception 'Invalid product in cart' using errcode = '22023'; end if;
    v_qty := case when coalesce(v_item->>'quantity','') ~ '^[0-9]{1,2}$' then (v_item->>'quantity')::integer else 0 end;
    if v_qty < 1 or v_qty > 99 then raise exception 'Invalid item quantity' using errcode = '22023'; end if;
    select * into v_product from public.ecommerce_products where id = (v_item->>'product_id')::uuid and store_id = v_store.id and is_active = true;
    if not found then raise exception 'Product unavailable' using errcode = 'P0002'; end if;
    if v_product.stock < v_qty then raise exception 'Insufficient stock for product: %', v_product.name using errcode = 'P0001'; end if;
    v_subtotal := v_subtotal + (v_product.price * v_qty); v_count := v_count + 1;
    if v_count > 30 then raise exception 'Too many cart items' using errcode = '22023'; end if;
  end loop;
  v_shipping_fee := greatest(0,coalesce(v_store.shipping_fee,0));
  v_free_threshold := greatest(0,coalesce(v_store.free_shipping_threshold,0));
  v_shipping := case when v_free_threshold > 0 and v_subtotal >= v_free_threshold then 0 else v_shipping_fee end;
  v_order_number := 'NB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.ecommerce_orders(store_id,owner_id,order_number,customer_name,customer_email,customer_phone,shipping_address,subtotal,shipping_total,discount_total,total,currency,customer_note)
  values (v_store.id,v_store.owner_id,v_order_number,v_customer_name,v_email,v_phone,v_address,round(v_subtotal,2),round(v_shipping,2),0,round(v_subtotal+v_shipping,2),v_store.currency,left(coalesce(p_customer_note,''),2000))
  returning id into v_order_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.ecommerce_products where id = (v_item->>'product_id')::uuid and store_id = v_store.id and is_active = true;
    insert into public.ecommerce_order_items(order_id,store_id,owner_id,product_id,product_name,sku,quantity,unit_price,line_total)
    values (v_order_id,v_store.id,v_store.owner_id,v_product.id,v_product.name,v_product.sku,v_qty,v_product.price,round(v_product.price*v_qty,2));
  end loop;
  return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',round(v_subtotal,2),'shipping',round(v_shipping,2),'total',round(v_subtotal+v_shipping,2),'currency',v_store.currency,'payment_status','unpaid');
end; $$;
revoke all on function public.create_public_store_order(text,jsonb,jsonb,numeric,text) from public;
grant execute on function public.create_public_store_order(text,jsonb,jsonb,numeric,text) to anon, authenticated;
grant select on public.ecommerce_stores, public.ecommerce_products to authenticated;
revoke select on public.ecommerce_stores from anon;
grant select (id, slug, name, description, currency, status, shipping_fee, free_shipping_threshold, return_policy) on public.ecommerce_stores to anon;
revoke select on public.ecommerce_products from anon;
grant select (id, store_id, name, description, category, price, currency, image_url, sku, stock, variants, is_active, is_featured, created_at) on public.ecommerce_products to anon;
grant select, insert, update, delete on public.ecommerce_stores, public.ecommerce_products to authenticated;
grant select on public.ecommerce_orders, public.ecommerce_order_items to authenticated;
revoke all on public.ecommerce_orders, public.ecommerce_order_items from anon;


-- Coupons and server-side discount validation for checkout.
create table if not exists public.ecommerce_coupons (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ecommerce_stores(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_type text not null check (discount_type in ('percent','fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  minimum_subtotal numeric(12,2) not null default 0 check (minimum_subtotal >= 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  starts_at timestamptz, expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(store_id, code),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (expires_at is null or starts_at is null or expires_at > starts_at)
);
alter table public.ecommerce_orders add column if not exists coupon_code text not null default '' check (char_length(coupon_code) <= 32);
alter table public.ecommerce_coupons enable row level security;
drop policy if exists "store owner manages own coupons" on public.ecommerce_coupons;
create policy "store owner manages own coupons" on public.ecommerce_coupons for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and exists (select 1 from public.ecommerce_stores s where s.id = store_id and s.owner_id = auth.uid()));
grant select, insert, update, delete on public.ecommerce_coupons to authenticated;
revoke all on public.ecommerce_coupons from anon;

drop function if exists public.create_public_store_order(text,jsonb,jsonb,numeric,text);
create function public.create_public_store_order(p_store_slug text, p_customer jsonb, p_items jsonb, p_shipping numeric default 0, p_customer_note text default '', p_coupon_code text default '')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_store public.ecommerce_stores%rowtype; v_order_id uuid; v_order_number text;
  v_customer_name text; v_email text; v_phone text; v_address jsonb;
  v_subtotal numeric(12,2) := 0; v_shipping numeric(12,2) := 0; v_shipping_fee numeric(12,2) := 0;
  v_free_threshold numeric(12,2) := 0; v_discount numeric(12,2) := 0; v_coupon_code text := '';
  v_coupon public.ecommerce_coupons%rowtype; v_item jsonb; v_product public.ecommerce_products%rowtype;
  v_qty integer; v_count integer := 0;
begin
  if p_customer is null or jsonb_typeof(p_customer) <> 'object' then raise exception 'Invalid customer details' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then raise exception 'Cart must contain between 1 and 30 items' using errcode = '22023'; end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct value->>'product_id') from jsonb_array_elements(p_items)) then raise exception 'Duplicate product lines are not allowed' using errcode = '22023'; end if;
  v_customer_name := left(trim(coalesce(p_customer->>'name','')),160);
  v_email := left(trim(coalesce(p_customer->>'email','')),254); v_phone := left(trim(coalesce(p_customer->>'phone','')),40);
  v_address := case when jsonb_typeof(p_customer->'address') = 'object' then p_customer->'address' else '{}'::jsonb end;
  if v_customer_name = '' then raise exception 'Customer name is required' using errcode = '22023'; end if;
  if length(v_email) > 0 and v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$' then raise exception 'Invalid email address' using errcode = '22023'; end if;
  select * into v_store from public.ecommerce_stores where slug = p_store_slug and status = 'published';
  if not found then raise exception 'Store not found or not published' using errcode = 'P0002'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if coalesce(v_item->>'product_id','') !~* '^[0-9a-f-]{36}$' then raise exception 'Invalid product in cart' using errcode = '22023'; end if;
    v_qty := case when coalesce(v_item->>'quantity','') ~ '^[0-9]{1,2}$' then (v_item->>'quantity')::integer else 0 end;
    if v_qty < 1 or v_qty > 99 then raise exception 'Invalid item quantity' using errcode = '22023'; end if;
    select * into v_product from public.ecommerce_products where id = (v_item->>'product_id')::uuid and store_id = v_store.id and is_active = true;
    if not found then raise exception 'Product unavailable' using errcode = 'P0002'; end if;
    if v_product.stock < v_qty then raise exception 'Insufficient stock for product: %', v_product.name using errcode = 'P0001'; end if;
    v_subtotal := v_subtotal + (v_product.price * v_qty); v_count := v_count + 1;
    if v_count > 30 then raise exception 'Too many cart items' using errcode = '22023'; end if;
  end loop;
  v_shipping_fee := greatest(0,coalesce(v_store.shipping_fee,0));
  v_free_threshold := greatest(0,coalesce(v_store.free_shipping_threshold,0));
  v_shipping := case when v_free_threshold > 0 and v_subtotal >= v_free_threshold then 0 else v_shipping_fee end;
  v_coupon_code := upper(left(trim(coalesce(p_coupon_code,'')),32));
  if v_coupon_code <> '' then
    select * into v_coupon from public.ecommerce_coupons where store_id = v_store.id and code = v_coupon_code and is_active = true
      and (starts_at is null or starts_at <= now()) and (expires_at is null or expires_at > now()) for update;
    if not found then raise exception 'Invalid or expired coupon code' using errcode = '22023'; end if;
    if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then raise exception 'Coupon usage limit reached' using errcode = '22023'; end if;
    if v_subtotal < v_coupon.minimum_subtotal then raise exception 'Cart does not meet coupon minimum' using errcode = '22023'; end if;
    v_discount := case when v_coupon.discount_type = 'percent' then round(v_subtotal * v_coupon.discount_value / 100,2) else v_coupon.discount_value end;
    v_discount := least(v_subtotal,greatest(0,v_discount));
  end if;
  v_order_number := 'NB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.ecommerce_orders(store_id,owner_id,order_number,customer_name,customer_email,customer_phone,shipping_address,subtotal,shipping_total,discount_total,total,currency,coupon_code,customer_note)
  values (v_store.id,v_store.owner_id,v_order_number,v_customer_name,v_email,v_phone,v_address,round(v_subtotal,2),round(v_shipping,2),round(v_discount,2),round(greatest(0,v_subtotal+v_shipping-v_discount),2),v_store.currency,v_coupon_code,left(coalesce(p_customer_note,''),2000))
  returning id into v_order_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.ecommerce_products where id = (v_item->>'product_id')::uuid and store_id = v_store.id and is_active = true;
    insert into public.ecommerce_order_items(order_id,store_id,owner_id,product_id,product_name,sku,quantity,unit_price,line_total)
    values (v_order_id,v_store.id,v_store.owner_id,v_product.id,v_product.name,v_product.sku,v_qty,v_product.price,round(v_product.price*v_qty,2));
  end loop;
  if v_coupon_code <> '' then update public.ecommerce_coupons set used_count = used_count + 1, updated_at = now() where id = v_coupon.id; end if;
  return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',round(v_subtotal,2),'shipping',round(v_shipping,2),'discount',round(v_discount,2),'total',round(greatest(0,v_subtotal+v_shipping-v_discount),2),'currency',v_store.currency,'coupon_code',v_coupon_code,'payment_status','unpaid');
end; $$;
revoke all on function public.create_public_store_order(text,jsonb,jsonb,numeric,text,text) from public;
grant execute on function public.create_public_store_order(text,jsonb,jsonb,numeric,text,text) to anon, authenticated;
