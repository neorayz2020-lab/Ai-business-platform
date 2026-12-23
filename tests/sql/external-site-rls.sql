-- Run only on an empty disposable database after supabase-stubs.sql, leads migration,
-- service_role setup and the external_sites migration.
insert into public.external_sites(id,user_id,url,origin,verified_at,settings) values
('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','https://a.example.com','https://a.example.com',now(),'{"leads":true,"analytics":true,"commerce":true}'),
('22222222-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000002','https://b.example.com','https://b.example.com',null,'{}');
do $$ begin
 if not public.external_site_event('11111111-0000-0000-0000-000000000001','https://a.example.com','lead','QA','qa@example.test','') then raise exception 'lead failed';end if;
 if public.external_site_event('11111111-0000-0000-0000-000000000001','https://evil.example.com','lead','QA','qa@example.test','') then raise exception 'origin bypass';end if;
 if not public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','33333333-0000-0000-0000-000000000003','entry','',0,0,'ILS') then raise exception 'entry failed';end if;
 if not public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','33333333-0000-0000-0000-000000000003','add','SKU1',2,900,'ILS') then raise exception 'cart failed';end if;
 if public.external_shop_event('22222222-0000-0000-0000-000000000002','https://b.example.com','33333333-0000-0000-0000-000000000003','entry','',0,0,'ILS') then raise exception 'unverified event accepted';end if;
 if not public.external_site_settings('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','{"leads":true,"analytics":true,"commerce":true,"banner":"test"}','{"leads":true,"analytics":true,"commerce":true}') then raise exception 'revision failed';end if;
 if public.external_site_settings('11111111-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','{}','{}') then raise exception 'owner bypass';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
do $$ begin
 if (select count(*) from public.external_sites)<>1 or (select count(*) from public.external_shop_events)<>1 or (select count(*) from public.external_shop_sessions)<>1 or (select count(*) from public.external_site_revisions)<>1 or (select count(*) from public.leads)<>1 then raise exception 'owner rows missing';end if;
 begin update public.external_sites set verified_at=now();raise exception 'direct write allowed';exception when insufficient_privilege then null;end;
 begin perform public.external_site_event('11111111-0000-0000-0000-000000000001','https://a.example.com','lead','QA','qa@example.test','');raise exception 'direct RPC allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin
 if (select count(*) from public.external_sites)<>1 or (select count(*) from public.external_shop_events)<>0 or (select count(*) from public.external_shop_sessions)<>0 or (select count(*) from public.external_site_revisions)<>0 or (select count(*) from public.leads)<>0 then raise exception 'tenant leak';end if;
end $$;
reset role;
insert into public.external_wordpress_credentials(site_id,owner_id,cipher,identity) values('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','test-cipher','{}');
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
do $$ begin
 begin perform cipher from public.external_wordpress_credentials;raise exception 'credential read allowed';exception when insufficient_privilege then null;end;
 begin perform review from public.external_wordpress_reviews;raise exception 'review read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into public.external_shopify_connections(site_id,owner_id,shop,cipher) values('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','fixture.myshopify.com','encrypted-fixture');
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
do $$ begin
 begin perform cipher from public.external_shopify_connections;raise exception 'Shopify token read allowed';exception when insufficient_privilege then null;end;
 begin perform state_hash from public.external_shopify_states;raise exception 'OAuth state read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Funnel: one completed/inactive cart without observed handoff, another with WhatsApp click.
do $$ declare f jsonb; begin
 if not public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','33333333-0000-0000-0000-000000000003','exit','',0,0,'ILS') then raise exception 'exit failed';end if;
 perform public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','44444444-0000-0000-0000-000000000004','entry','',0,0,'ILS');
 perform public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','44444444-0000-0000-0000-000000000004','add','SKU2',1,900,'ILS');
 perform public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','44444444-0000-0000-0000-000000000004','whatsapp_click','',0,0,'ILS');
 perform public.external_shop_event('11111111-0000-0000-0000-000000000001','https://a.example.com','44444444-0000-0000-0000-000000000004','exit','',0,0,'ILS');
 f:=public.external_shop_funnel('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001');
 if (f->>'cart_sessions')::integer<>2 or (f->>'inactive_cart_no_handoff')::integer<>1 or (f->>'whatsapp_click_sessions')::integer<>1 or f->>'confirmed_orders' is not null then raise exception 'Funnel misclassified: %',f;end if;
 f:=public.external_shop_funnel('11111111-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002');
 if (f->>'sessions')::integer<>0 then raise exception 'Funnel tenant leak';end if;
end $$;
