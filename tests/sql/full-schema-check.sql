-- No production records or providers. Verify representative structures and new-account trigger.
do $$
declare t text;
begin
 foreach t in array array['profiles','business_profiles','website_projects','published_sites','ecommerce_stores','ecommerce_products','ecommerce_orders','leads','external_sites'] loop
  if not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then
   raise exception 'missing table or RLS: %',t;
  end if;
 end loop;
end $$;
insert into auth.users(id,email,raw_user_meta_data) values ('12345678-1234-1234-1234-123456789012','fixture@example.invalid','{"name":"QA"}');
do $$ begin
 if not exists (select 1 from public.profiles where id='12345678-1234-1234-1234-123456789012' and display_name='QA') then
  raise exception 'new account profile trigger did not run';
 end if;
end $$;
delete from auth.users where id='12345678-1234-1234-1234-123456789012';
