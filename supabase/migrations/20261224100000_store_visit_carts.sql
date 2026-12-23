-- Cart contents for consented store visits. Additive: existing visit functions are unchanged.
-- The browser sends only product id, variant and quantity. Names and prices come from the catalogue, so they cannot be forged.
begin;
alter table public.store_visits add column if not exists cart jsonb check (cart is null or (jsonb_typeof(cart) = 'array' and pg_column_size(cart) < 20000));
alter table public.store_visits add column if not exists cart_total numeric(12,2) not null default 0;
alter table public.store_visits add column if not exists cart_at timestamptz;

create or replace function public.set_store_visit_cart(p_id bigint, p_visitor text, p_items jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_store uuid; v_cart jsonb; v_total numeric;
begin
  if p_id is null or coalesce(p_visitor,'') !~ '^[0-9a-f]{64}$' or p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) > 30 or pg_column_size(p_items) > 12000 then return; end if;
  select store_id into v_store from public.store_visits
    where id = p_id and visitor_hash = p_visitor and visited_at > now() - interval '12 hours' and not ordered for update;
  if v_store is null then return; end if;
  select coalesce(jsonb_agg(jsonb_build_object('product_id', l.id, 'name', l.name, 'variant', l.variant, 'qty', l.qty, 'price', l.price) order by l.name), '[]'::jsonb),
         least(coalesce(sum(l.price * l.qty),0), 9999999999)
    into v_cart, v_total
  from (
    select p.id, left(p.name,160) as name, coalesce(vr.name,'') as variant, i.qty,
           coalesce(vr.price, case when p.sale_price is not null and p.sale_price < p.price then p.sale_price else p.price end) as price
    from (select e->>'id' as pid, left(coalesce(e->>'variant',''),120) as variant,
                 case when e->>'qty' ~ '^[1-9][0-9]?$' then (e->>'qty')::integer end as qty
          from jsonb_array_elements(p_items) e where jsonb_typeof(e) = 'object') i
    join public.ecommerce_products p on p.id::text = i.pid and p.store_id = v_store and p.is_active
    left join lateral (
      select coalesce(v->>'name', v#>>'{}') as name, case when jsonb_typeof(v->'price') = 'number' then (v->>'price')::numeric end as price
      from jsonb_array_elements(p.variants) v where coalesce(v->>'name', v#>>'{}') = i.variant limit 1) vr on true
    where i.qty is not null
  ) l;
  update public.store_visits set cart = v_cart, cart_total = v_total, cart_at = now(), last_seen_at = now() where id = p_id;
end; $$;
revoke all on function public.set_store_visit_cart(bigint,text,jsonb) from public;
grant execute on function public.set_store_visit_cart(bigint,text,jsonb) to anon, authenticated;

-- A shopper can create several visits in a day (one per page), so only the latest cart of each visitor and day counts.
create or replace function public.get_my_store_carts(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_from date := (now() at time zone 'Asia/Jerusalem')::date - (least(greatest(coalesce(p_days,30),1),90) - 1); v_out jsonb;
begin
  if v_uid is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  with carts as (
    select distinct on (v.store_id, v.visitor_hash, v.day) v.store_id, v.cart, v.cart_total, v.cart_at, v.device,
      exists(select 1 from public.store_visits o where o.store_id = v.store_id and o.visitor_hash = v.visitor_hash and o.day = v.day and o.ordered) as ordered,
      exists(select 1 from public.store_visits o where o.store_id = v.store_id and o.visitor_hash = v.visitor_hash and o.day = v.day
             and o.last_seen_at > now() - interval '30 minutes') as recent_activity
    from public.store_visits v join public.ecommerce_stores s on s.id = v.store_id and s.owner_id = v_uid
    where v.day >= v_from and v.cart is not null
    order by v.store_id, v.visitor_hash, v.day, v.cart_at desc, v.id desc
  ), full_carts as (
    select *, case when ordered then 'ordered' when recent_activity then 'active' else 'abandoned' end as state
    from carts where jsonb_array_length(cart) > 0
  )
  select coalesce(jsonb_object_agg(s.slug, jsonb_build_object(
    'currency', s.currency,
    'carts', (select count(*) from full_carts c where c.store_id = s.id),
    'abandoned', (select count(*) from full_carts c where c.store_id = s.id and c.state = 'abandoned'),
    'abandoned_value', (select coalesce(sum(c.cart_total),0) from full_carts c where c.store_id = s.id and c.state = 'abandoned'),
    'top_abandoned', (select coalesce(jsonb_agg(t order by t.qty desc, t.name), '[]'::jsonb) from (
        select i->>'name' as name, sum((i->>'qty')::integer) as qty from full_carts c, jsonb_array_elements(c.cart) i
        where c.store_id = s.id and c.state = 'abandoned' group by 1 order by 2 desc, 1 limit 5) t),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('at', r.cart_at, 'items', r.cart, 'total', r.cart_total, 'state', r.state, 'device', r.device) order by r.cart_at desc), '[]'::jsonb)
        from (select * from full_carts c where c.store_id = s.id order by c.cart_at desc limit 20) r)
  )), '{}'::jsonb) into v_out from public.ecommerce_stores s where s.owner_id = v_uid;
  return v_out;
end; $$;
revoke all on function public.get_my_store_carts(integer) from public, anon;
grant execute on function public.get_my_store_carts(integer) to authenticated;
commit;
