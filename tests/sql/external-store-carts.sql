-- Runs after external-site-rls.sql on a disposable database. Leaves nothing behind.
begin;
do $$
declare a uuid:='11111111-0000-0000-0000-000000000001'; b uuid:='22222222-0000-0000-0000-000000000002'; owner_a uuid:='aaaaaaaa-0000-0000-0000-000000000001'; owner_b uuid:='bbbbbbbb-0000-0000-0000-000000000002';
 s1 uuid:='44444444-0000-0000-0000-000000000001'; s2 uuid:='44444444-0000-0000-0000-000000000002'; o text:='https://a.example.com'; cart jsonb:='[{"name":"Ring","variant":"Gold","qty":2,"price":5000}]'; v jsonb; base integer;
begin
 update public.external_sites set settings='{"analytics":true,"commerce":true}' where id=a;
 base:=(public.external_shop_overview(a,owner_a)->>'entries')::integer;
 if public.external_shop_cart(a,o,s1,cart,10000,'ILS') then raise exception 'cart without a visit accepted';end if;
 perform public.external_shop_event(a,o,s1,'entry','',0,0,'ILS');perform public.external_shop_event(a,o,s2,'entry','',0,0,'ILS');
 if public.external_shop_cart(a,'https://evil.example.com',s1,cart,10000,'ILS') then raise exception 'origin bypass';end if;
 if public.external_shop_cart(b,'https://b.example.com',s1,cart,10000,'ILS') then raise exception 'unverified store accepted';end if;
 if not public.external_shop_cart(a,o,s1,cart,10000,'ILS') or not public.external_shop_cart(a,o,s1,cart,12000,'ILS') or not public.external_shop_cart(a,o,s2,cart,5000,'ILS') then raise exception 'cart refused';end if;
 v:=public.external_shop_overview(a,owner_a);
 if (v->>'entries')::integer<>base+2 or v->>'carts'<>'2' or v->>'abandoned'<>'0' or v#>>'{recent,0,state}'<>'active' then raise exception 'active carts wrong: %',v;end if;
 update public.external_shop_sessions set last_seen=now()-interval '2 hours' where session_id in(s1,s2);
 perform public.external_shop_event(a,o,s2,'checkout','',0,0,'ILS');
 v:=public.external_shop_overview(a,owner_a);
 if v->>'abandoned'<>'1' or v->>'abandoned_minor'<>'12000' or v#>>'{top_abandoned,0,name}'<>'Ring' or v->>'checkouts'<>'1' then raise exception 'abandoned carts wrong: %',v;end if;
 perform public.external_shop_event(a,o,s2,'whatsapp_click','',0,0,'ILS');
 v:=public.external_shop_overview(a,owner_a);
 if (v->>'orders')::integer<1 or (v->>'now')::integer<>0 or (v->>'week')::integer<base+2 or jsonb_array_length(v->'visits')<2 or v#>>'{visits,0,seconds}' is null or not (v->'recent') @> '[{"state":"ordered"}]' or v::text like '%'||s1||'%' then raise exception 'insights wrong: %',v;end if;
 if not public.external_shop_cart(a,o,s1,'[]',0,'ILS') then raise exception 'emptying refused';end if;
 v:=public.external_shop_overview(a,owner_a);
 if v->>'abandoned'<>'0' or v->>'carts'<>'2' then raise exception 'emptied cart wrong: %',v;end if;
 if public.external_shop_overview(a,owner_b) is not null then raise exception 'tenant leak';end if;
 update public.external_sites set settings='{"analytics":true}' where id=a;
 if public.external_shop_cart(a,o,s1,cart,1,'ILS') then raise exception 'cart stored although tracking is off';end if;
 update public.external_shop_sessions set last_seen=now()-interval '31 days' where session_id=s1;perform public.purge_old_visits();
 if exists(select 1 from public.external_shop_carts where session_id=s1) or not exists(select 1 from public.external_shop_carts where session_id=s2) then raise exception 'purge wrong';end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform 1 from public.external_shop_carts;raise exception 'direct cart read allowed';exception when insufficient_privilege then null;end;
 begin perform public.external_shop_overview('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001');raise exception 'direct overview allowed';exception when insufficient_privilege then null;end;
 begin perform public.purge_old_visits();raise exception 'direct purge allowed';exception when insufficient_privilege then null;end;
end $$;
rollback;
