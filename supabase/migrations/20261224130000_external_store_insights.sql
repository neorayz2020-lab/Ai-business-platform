-- Connected stores: today, this week, in the store now, order clicks and a list of recent visits. No new data is collected or stored.
begin;
create or replace function public.external_shop_overview(p_id uuid,p_owner uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 with visits as (
  select s.*,(s.exited_at is not null or s.last_seen<now()-interval '90 seconds') as gone,
   exists(select 1 from public.external_shop_events e where e.site_id=s.site_id and e.session_id=s.session_id and e.kind='checkout') as checkout,
   exists(select 1 from public.external_shop_events e where e.site_id=s.site_id and e.session_id=s.session_id and e.kind='whatsapp_click') as ordered,
   greatest(0,least(extract(epoch from coalesce(s.exited_at,s.last_seen)-s.entered_at),7200))::integer as seconds
  from public.external_shop_sessions s join public.external_sites t on t.id=s.site_id and t.user_id=p_owner
  where s.site_id=p_id and s.entered_at>=now()-interval '30 days'
 ), carts as (
  select c.*,case when v.ordered then 'ordered' when v.checkout then 'checkout' when c.emptied_at is not null then 'emptied' when v.last_seen>now()-interval '30 minutes' then 'active' else 'abandoned' end as state
  from public.external_shop_carts c join visits v on v.site_id=c.site_id and v.session_id=c.session_id
 ), main as (select currency from carts group by currency order by count(*) desc,currency limit 1)
 select case when exists(select 1 from public.external_sites where id=p_id and user_id=p_owner) then jsonb_build_object(
  'entries',(select count(*) from visits),
  'today',(select count(*) from visits where entered_at>=date_trunc('day',now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem'),
  'week',(select count(*) from visits where entered_at>=now()-interval '7 days'),
  'now',(select count(*) from visits where not gone),
  'orders',(select count(*) from visits where ordered),
  'visits',(select coalesce(jsonb_agg(jsonb_build_object('at',r.entered_at,'seconds',r.seconds,'here',not r.gone,'checkout',r.checkout,'ordered',r.ordered,'cart_minor',c.total_minor,'currency',c.currency) order by r.entered_at desc),'[]'::jsonb) from (select * from visits order by entered_at desc limit 15) r left join public.external_shop_carts c on c.site_id=r.site_id and c.session_id=r.session_id),
  'exits',(select count(*) from visits where gone),
  'avg_seconds',(select coalesce(round(avg(extract(epoch from least(coalesce(exited_at,last_seen),entered_at+interval '2 hours')-entered_at))),0)::integer from visits where gone),
  'carts',(select count(*) from carts),
  'checkouts',(select count(*) from visits where checkout),
  'abandoned',(select count(*) from carts where state='abandoned'),
  'currency',coalesce((select currency from main),'ILS'),
  'abandoned_minor',(select coalesce(sum(total_minor),0) from carts where state='abandoned' and currency=(select currency from main)),
  'top_abandoned',(select coalesce(jsonb_agg(t order by t.qty desc,t.name),'[]'::jsonb) from (select i->>'name' as name,sum((i->>'qty')::integer) as qty from carts,jsonb_array_elements(items) i where state='abandoned' group by 1 order by 2 desc,1 limit 5) t),
  'recent',(select coalesce(jsonb_agg(jsonb_build_object('at',r.updated_at,'items',r.items,'total_minor',r.total_minor,'currency',r.currency,'state',r.state) order by r.updated_at desc),'[]'::jsonb) from (select * from carts order by updated_at desc limit 20) r)
 ) end;
$$;
revoke all on function public.external_shop_overview(uuid,uuid) from public,anon,authenticated;
grant execute on function public.external_shop_overview(uuid,uuid) to service_role;
commit;
