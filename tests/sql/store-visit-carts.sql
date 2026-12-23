\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('aaaaaaaa-1111-4000-8000-000000000001'),('bbbbbbbb-1111-4000-8000-000000000002') on conflict do nothing;
delete from public.ecommerce_stores where owner_id in ('aaaaaaaa-1111-4000-8000-000000000001','bbbbbbbb-1111-4000-8000-000000000002');
insert into public.ecommerce_stores(id,owner_id,name,slug,status) values
 ('aaaaaaaa-2222-4000-8000-000000000001','aaaaaaaa-1111-4000-8000-000000000001','QA A','qa-carts-a','published'),
 ('bbbbbbbb-2222-4000-8000-000000000002','bbbbbbbb-1111-4000-8000-000000000002','QA B','qa-carts-b','published');
insert into public.ecommerce_products(id,owner_id,store_id,name,price,sale_price,stock,is_active,variants) values
 ('aaaaaaaa-3333-4000-8000-000000000001','aaaaaaaa-1111-4000-8000-000000000001','aaaaaaaa-2222-4000-8000-000000000001','Ring',100,80,5,true,'[]'),
 ('aaaaaaaa-3333-4000-8000-000000000003','aaaaaaaa-1111-4000-8000-000000000001','aaaaaaaa-2222-4000-8000-000000000001','Shirt',50,null,5,true,'[{"name":"L","price":60}]'),
 ('bbbbbbbb-3333-4000-8000-000000000002','bbbbbbbb-1111-4000-8000-000000000002','bbbbbbbb-2222-4000-8000-000000000002','Foreign',9,null,5,true,'[]');
create temp table ids(k text,id bigint); grant all on ids to anon, authenticated;
set local role anon;
insert into ids select 'a1', public.start_store_visit('qa-carts-a',repeat('a',64));
insert into ids select 'a2', public.start_store_visit('qa-carts-a',repeat('a',64));
insert into ids select 'c', public.start_store_visit('qa-carts-a',repeat('c',64));
-- Forged name and price, a product from another store and a bad quantity must all be ignored.
select public.set_store_visit_cart(id,repeat('a',64),'[{"id":"aaaaaaaa-3333-4000-8000-000000000001","qty":2,"price":1,"name":"Forged"},{"id":"bbbbbbbb-3333-4000-8000-000000000002","qty":1},{"id":"aaaaaaaa-3333-4000-8000-000000000003","qty":-4}]') from ids where k='a1';
select public.set_store_visit_cart(id,repeat('a',64),'[{"id":"aaaaaaaa-3333-4000-8000-000000000001","qty":2},{"id":"aaaaaaaa-3333-4000-8000-000000000003","variant":"L","qty":1}]') from ids where k='a2';
select public.set_store_visit_cart(id,repeat('b',64),'[]') from ids where k='a2';
select public.set_store_visit_cart(id,repeat('c',64),'[{"id":"aaaaaaaa-3333-4000-8000-000000000001","qty":1}]') from ids where k='c';
select public.update_store_visit(id,repeat('c',64),'order',5) from ids where k='c';
select public.set_store_visit_cart(id,repeat('c',64),'[]') from ids where k='c';
do $$begin
 if has_table_privilege('public.store_visits','SELECT') or has_function_privilege('public.get_my_store_carts(integer)','EXECUTE') then raise exception 'anon can read carts';end if;
end$$;
reset role;
do $$begin
 if (select cart_total from public.store_visits where id=(select id from ids where k='a1')) <> 160 then raise exception 'forged data accepted';end if;
 if (select cart_total from public.store_visits where id=(select id from ids where k='a2')) <> 220 then raise exception 'variant price or visitor check wrong';end if;
 if (select jsonb_array_length(cart) from public.store_visits where id=(select id from ids where k='c')) <> 1 then raise exception 'ordered cart was changed';end if;
end$$;
update public.store_visits set last_seen_at = now() - interval '2 hours', left_at = now() - interval '2 hours' where visitor_hash = repeat('a',64);
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-1111-4000-8000-000000000001',true);
do $$declare r jsonb := public.get_my_store_carts(30)->'qa-carts-a'; begin
 -- Two visits by one shopper are one cart.
 if (r->>'carts')::int <> 2 or (r->>'abandoned')::int <> 1 or (r->>'abandoned_value')::numeric <> 220 then raise exception 'wrong totals %',r;end if;
 if jsonb_array_length(r->'recent') <> 2 or r->'top_abandoned'->0->>'name' <> 'Ring' then raise exception 'wrong details %',r;end if;
end$$;
select set_config('request.jwt.claim.sub','bbbbbbbb-1111-4000-8000-000000000002',true);
do $$declare r jsonb := public.get_my_store_carts(30); begin
 if r ? 'qa-carts-a' or (r->'qa-carts-b'->>'carts')::int <> 0 then raise exception 'cross-tenant leak %',r;end if;end$$;
rollback;
