\set ON_ERROR_STOP on
begin;
insert into public.published_sites(user_id,slug,title,html,published,analytics_enabled) values
 ('aaaaaaaa-0000-0000-0000-000000000001','qa-enabled','QA enabled',repeat('x',80),true,true),
 ('bbbbbbbb-0000-0000-0000-000000000002','qa-disabled','QA disabled',repeat('x',80),true,false),
 ('bbbbbbbb-0000-0000-0000-000000000002','qa-draft','QA draft',repeat('x',80),false,true);
set local role anon;
do $$begin
 if not public.record_site_measurement('qa-enabled','c1123456-1111-4111-8111-111111111111','start',0,1) then raise exception 'start failed'; end if;
 if public.record_site_measurement('qa-enabled','c1123456-1111-4111-8111-111111111111','start',0,1) then raise exception 'replay incorrectly counted'; end if;
 if not public.record_site_measurement('qa-enabled','c1123456-1111-4111-8111-111111111111','exit',5,1) then raise exception 'exit failed'; end if;
 if public.record_site_measurement('qa-disabled','c1123456-1111-4111-8111-111111111111','start',0,1) then raise exception 'disabled site measured'; end if;
 if public.record_site_measurement('qa-draft','c1123456-1111-4111-8111-111111111111','start',0,1) then raise exception 'draft measured'; end if;
 if public.record_site_measurement('qa-enabled','c1123456-1111-4111-8111-111111111111','start',0,0) then raise exception 'wrong version accepted'; end if;
 if public.record_site_measurement('qa-enabled','c1123456-1111-4111-8111-111111111112','start',0,null) then raise exception 'missing consent version accepted';end if;
 if has_table_privilege('public.site_measurement_visits','SELECT') or has_function_privilege('public.get_my_site_measurement()','EXECUTE') then raise exception 'anon read privileges';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',true);
do $$begin if exists(select 1 from public.get_my_site_measurement() where slug='qa-enabled') then raise exception 'cross-tenant leak';end if;end$$;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',true);
do $$begin if not exists(select 1 from public.get_my_site_measurement() where slug='qa-enabled' and entries=1 and exits=1) then raise exception 'owner aggregate incorrect';end if;end$$;
rollback;
