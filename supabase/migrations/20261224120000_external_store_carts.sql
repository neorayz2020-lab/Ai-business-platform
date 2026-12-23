begin;
-- What a consenting shopper has in the cart of a connected external store. Product facts only, no shopper details.
create table public.external_shop_carts (
 site_id uuid not null,
 session_id uuid not null,
 items jsonb not null check(jsonb_typeof(items)='array' and pg_column_size(items)<20000),
 total_minor integer not null default 0 check(total_minor between 0 and 100000000),
 currency text not null default 'ILS' check(currency ~ '^[A-Z]{3}$'),
 changes integer not null default 1,
 updated_at timestamptz not null default now(),
 emptied_at timestamptz,
 primary key(site_id,session_id),
 foreign key(site_id,session_id) references public.external_shop_sessions(site_id,session_id) on delete cascade
);
create index if not exists external_shop_sessions_recent on public.external_shop_sessions(site_id,entered_at desc);
alter table public.external_shop_carts enable row level security;
revoke all on public.external_shop_carts from public,anon,authenticated;
grant all on public.external_shop_carts to service_role;

create function public.external_shop_cart(p_id uuid,p_origin text,p_session uuid,p_items jsonb,p_total integer,p_currency text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_new boolean;
begin
 perform 1 from public.external_sites where id=p_id and origin=p_origin and verified_at is not null
  and settings->>'analytics'='true' and settings->>'commerce'='true' for share;
 if not found then return false;end if;
 perform 1 from public.external_shop_sessions where site_id=p_id and session_id=p_session for update;
 if not found or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>30 then return false;end if;
 if jsonb_array_length(p_items)=0 then
  -- Keep what was in the cart; remember only that it is empty now.
  update public.external_shop_carts set emptied_at=now() where site_id=p_id and session_id=p_session and emptied_at is null;
  return true;
 end if;
 insert into public.external_shop_carts as c(site_id,session_id,items,total_minor,currency) values(p_id,p_session,p_items,p_total,p_currency)
  on conflict(site_id,session_id) do update set items=excluded.items,total_minor=excluded.total_minor,currency=excluded.currency,changes=c.changes+1,updated_at=now(),emptied_at=null where c.changes<300
  returning (c.changes=1) into v_new;
 if v_new is null then return false;end if;
 update public.external_shop_sessions set last_seen=now(),exited_at=null where site_id=p_id and session_id=p_session;
 return true;
end; $$;
revoke all on function public.external_shop_cart(uuid,text,uuid,jsonb,integer,text) from public,anon,authenticated;
grant execute on function public.external_shop_cart(uuid,text,uuid,jsonb,integer,text) to service_role;

create function public.external_shop_overview(p_id uuid,p_owner uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 with visits as (
  select s.*,(s.exited_at is not null or s.last_seen<now()-interval '90 seconds') as gone,
   exists(select 1 from public.external_shop_events e where e.site_id=s.site_id and e.session_id=s.session_id and e.kind='checkout') as checkout
  from public.external_shop_sessions s join public.external_sites t on t.id=s.site_id and t.user_id=p_owner
  where s.site_id=p_id and s.entered_at>=now()-interval '30 days'
 ), carts as (
  select c.*,case when v.checkout then 'checkout' when c.emptied_at is not null then 'emptied' when v.last_seen>now()-interval '30 minutes' then 'active' else 'abandoned' end as state
  from public.external_shop_carts c join visits v on v.site_id=c.site_id and v.session_id=c.session_id
 ), main as (select currency from carts group by currency order by count(*) desc,currency limit 1)
 select case when exists(select 1 from public.external_sites where id=p_id and user_id=p_owner) then jsonb_build_object(
  'entries',(select count(*) from visits),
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

-- Visit and cart data is kept for 30 days, also for sites nobody visits any more.
create function public.purge_old_visits() returns void language sql security definer set search_path=pg_catalog,public as $$
 delete from public.external_shop_sessions where last_seen<now()-interval '30 days';
 delete from public.site_measurement_visits where started_at<now()-interval '30 days';
$$;
revoke all on function public.purge_old_visits() from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_cron;
  perform cron.schedule('purge-old-visits','17 1 * * *','select public.purge_old_visits()');
 end if;
end $$;
commit;
