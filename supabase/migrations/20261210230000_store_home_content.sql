-- NovaBuild AI: full store home page and information pages (additive only).
-- 1) ecommerce_stores.content: public texts for the home page sections and the information pages
--    (brand story, why us, newsletter texts, about, shipping, warranty, FAQ, privacy, terms, contact).
-- 2) ecommerce_products.tags: collections / tags (e.g. "נשים", "גברים") for the menu and filters.
-- 3) store_subscribers + subscribe_to_store(): newsletter sign-up with explicit consent; only the owner reads it.
-- 4) store_bestsellers(): best sellers from real order quantities (no customer data), for the public home page.
begin;

alter table public.ecommerce_stores add column if not exists content jsonb not null default '{}'::jsonb
  check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 60000);
grant select (content) on public.ecommerce_stores to anon;

alter table public.ecommerce_products add column if not exists tags jsonb not null default '[]'::jsonb
  check (jsonb_typeof(tags) = 'array' and jsonb_array_length(tags) <= 20 and pg_column_size(tags) < 3000);
grant select (tags) on public.ecommerce_products to anon;

create table if not exists public.store_subscribers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.ecommerce_stores(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  email text not null check (char_length(email) <= 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  consent_text text not null check (char_length(consent_text) between 5 and 300),
  created_at timestamptz not null default now(),
  unique (store_id, email)
);
alter table public.store_subscribers enable row level security;
revoke all on public.store_subscribers from anon, authenticated;
grant select, delete on public.store_subscribers to authenticated;
drop policy if exists "owner reads own subscribers" on public.store_subscribers;
create policy "owner reads own subscribers" on public.store_subscribers for select to authenticated using (owner_id = auth.uid());
drop policy if exists "owner deletes own subscribers" on public.store_subscribers;
create policy "owner deletes own subscribers" on public.store_subscribers for delete to authenticated using (owner_id = auth.uid());

-- Public sign-up: published stores only, consent required, at most 300 new sign-ups a day per store.
create or replace function public.subscribe_to_store(p_slug text, p_email text, p_consent boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_store public.ecommerce_stores%rowtype; v_email text := lower(trim(coalesce(p_email,'')));
begin
  if p_consent is not true then raise exception 'Consent is required' using errcode = '22023'; end if;
  if char_length(v_email) > 254 or v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email address' using errcode = '22023'; end if;
  select * into v_store from public.ecommerce_stores where slug = p_slug and status = 'published';
  if not found then raise exception 'Store not found or not published' using errcode = 'P0002'; end if;
  if (select count(*) from public.store_subscribers where store_id = v_store.id and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Too many sign-ups today' using errcode = 'P0001';
  end if;
  insert into public.store_subscribers(store_id, owner_id, email, consent_text)
  values (v_store.id, v_store.owner_id, v_email, 'הסכמה לקבלת עדכונים והטבות מ' || left(v_store.name, 120))
  on conflict (store_id, email) do nothing;
  return jsonb_build_object('ok', true);
end; $$;
revoke all on function public.subscribe_to_store(text,text,boolean) from public;
grant execute on function public.subscribe_to_store(text,text,boolean) to anon, authenticated;

-- Best sellers: product ids ranked by units sold in non-cancelled orders. Returns ids and counts only.
create or replace function public.store_bestsellers(p_slug text, p_limit integer default 6)
returns table(product_id uuid, sold integer) language sql stable security definer set search_path = public, pg_temp as $$
  select i.product_id, sum(i.quantity)::integer as sold
  from public.ecommerce_stores s
  join public.ecommerce_orders o on o.store_id = s.id and o.status not in ('cancelled','refunded')
  join public.ecommerce_order_items i on i.order_id = o.id
  join public.ecommerce_products p on p.id = i.product_id and p.is_active
  where s.slug = p_slug and s.status = 'published'
  group by i.product_id order by sold desc limit least(greatest(coalesce(p_limit,6),1),24);
$$;
revoke all on function public.store_bestsellers(text,integer) from public;
grant execute on function public.store_bestsellers(text,integer) to anon, authenticated;

commit;
