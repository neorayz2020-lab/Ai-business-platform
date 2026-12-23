begin;
create table public.external_sites (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 url text not null check(length(url)<=2000),
 origin text not null check(length(origin)<=500),
 platform text not null default 'Other',
 verified_at timestamptz,
 settings jsonb not null default '{}'::jsonb check(jsonb_typeof(settings)='object'),
 created_at timestamptz not null default now()
);
alter table public.external_sites enable row level security;
create policy external_sites_owner_read on public.external_sites for select to authenticated using(auth.uid()=user_id);
revoke all on public.external_sites from anon, authenticated;
grant select on public.external_sites to authenticated;
grant all on public.external_sites to service_role;
create table public.external_site_daily (
 site_id uuid not null references public.external_sites(id) on delete cascade,
 day date not null default current_date,
 visits integer not null default 0,
 leads integer not null default 0,
 primary key(site_id,day)
);
alter table public.external_site_daily enable row level security;
create policy external_site_daily_owner_read on public.external_site_daily for select to authenticated using(exists(select 1 from public.external_sites s where s.id=site_id and s.user_id=auth.uid()));
revoke all on public.external_site_daily from anon,authenticated;
grant select on public.external_site_daily to authenticated;
grant all on public.external_site_daily to service_role;
-- Public events only through server, bound to verified site and enabled settings. Absolute daily caps
-- avoid unlimited inserts from a forged visitor; no persistent IP, referrer, cookie or unique visitor id.
create function public.external_site_event(p_id uuid,p_origin text,p_kind text,p_name text,p_contact text,p_note text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare site public.external_sites%rowtype; changed integer;
begin
 select * into site from public.external_sites where id=p_id and origin=p_origin and verified_at is not null for share;
 if not found then return false; end if;
 if p_kind='visit' and site.settings->>'analytics'='true' then
  insert into public.external_site_daily(site_id) values(p_id) on conflict do nothing;
  update public.external_site_daily set visits=visits+1 where site_id=p_id and day=current_date and visits<50000;
  get diagnostics changed=row_count;return changed=1;
 elsif p_kind='lead' and site.settings->>'leads'='true' and length(p_name) between 1 and 160 and length(p_contact) between 3 and 200 and length(p_note)<=900 then
  insert into public.external_site_daily(site_id) values(p_id) on conflict do nothing;
  update public.external_site_daily set leads=leads+1 where site_id=p_id and day=current_date and leads<100;
  get diagnostics changed=row_count;if changed<>1 then return false;end if;
  insert into public.leads(user_id,name,contact,source,notes) values(site.user_id,p_name,p_contact,'external_site',p_note);
  return true;
 end if;
 return false;
end; $$;
revoke all on function public.external_site_event(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.external_site_event(uuid,text,text,text,text,text) to service_role;
create table public.external_site_revisions (
 id uuid primary key default gen_random_uuid(),
 site_id uuid not null references public.external_sites(id) on delete cascade,
 before_settings jsonb not null,
 after_settings jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.external_site_revisions enable row level security;
create policy external_site_revisions_owner on public.external_site_revisions for select to authenticated using(exists(select 1 from public.external_sites s where s.id=site_id and s.user_id=auth.uid()));
revoke all on public.external_site_revisions from anon,authenticated;
grant select on public.external_site_revisions to authenticated;
grant all on public.external_site_revisions to service_role;
create function public.external_site_settings(p_id uuid,p_owner uuid,p_settings jsonb,p_expected jsonb)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare prior jsonb;
begin
 select settings into prior from public.external_sites where id=p_id and user_id=p_owner and verified_at is not null for update;
 if not found or prior is distinct from p_expected then return false;end if;
 insert into public.external_site_revisions(site_id,before_settings,after_settings) values(p_id,prior,p_settings);
 update public.external_sites set settings=p_settings where id=p_id;
 return true;
end; $$;
revoke all on function public.external_site_settings(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.external_site_settings(uuid,uuid,jsonb,jsonb) to service_role;
create table public.external_shop_sessions (
 site_id uuid not null references public.external_sites(id) on delete cascade,
 session_id uuid not null,
 entered_at timestamptz not null default now(),
 last_seen timestamptz not null default now(),
 exited_at timestamptz,
 primary key(site_id,session_id)
);
create table public.external_shop_events (
 id bigint generated always as identity primary key,
 site_id uuid not null references public.external_sites(id) on delete cascade,
 session_id uuid not null,
 kind text not null check(kind in ('product_view','add','remove','cart_summary','checkout','whatsapp_click')),
 product_id text not null default '' check(length(product_id)<=80),
 quantity integer not null default 0 check(quantity between 0 and 10000),
 amount_minor integer not null default 0 check(amount_minor between 0 and 100000000),
 currency text not null default 'ILS' check(currency in ('ILS','USD','EUR','GBP')),
 created_at timestamptz not null default now(),
 foreign key(site_id,session_id) references public.external_shop_sessions(site_id,session_id) on delete cascade
);
alter table public.external_shop_sessions enable row level security;
alter table public.external_shop_events enable row level security;
create policy external_shop_sessions_owner on public.external_shop_sessions for select to authenticated using(exists(select 1 from public.external_sites s where s.id=site_id and s.user_id=auth.uid()));
create policy external_shop_events_owner on public.external_shop_events for select to authenticated using(exists(select 1 from public.external_sites s where s.id=site_id and s.user_id=auth.uid()));
revoke all on public.external_shop_sessions,public.external_shop_events from anon,authenticated;
grant select on public.external_shop_sessions,public.external_shop_events to authenticated;
grant all on public.external_shop_sessions,public.external_shop_events to service_role;
create function public.external_shop_event(p_id uuid,p_origin text,p_session uuid,p_kind text,p_product text,p_quantity integer,p_amount integer,p_currency text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare site public.external_sites%rowtype;
begin
 select * into site from public.external_sites where id=p_id and origin=p_origin and verified_at is not null for update;
 if not found or site.settings->>'analytics' is distinct from 'true' then return false; end if;
 -- Bound storage and allow explicit deletion. Purge old events lazily; a scheduled purge is still a deployment prerequisite.
 delete from public.external_shop_sessions where site_id=p_id and last_seen < now()-interval '30 days';
 if p_kind='entry' then
  if (select count(*) from public.external_shop_sessions where site_id=p_id and entered_at>now()-interval '1 day')>=2000 then return false;end if;
  insert into public.external_shop_sessions(site_id,session_id) values(p_id,p_session) on conflict(site_id,session_id) do nothing;
 elsif p_kind in ('heartbeat','exit') then
  update public.external_shop_sessions set last_seen=now(),exited_at=case when p_kind='exit' then now() else null end where site_id=p_id and session_id=p_session;
 elsif p_kind in ('product_view','add','remove','cart_summary','checkout','whatsapp_click') and site.settings->>'commerce'='true' then
  if not exists(select 1 from public.external_shop_sessions where site_id=p_id and session_id=p_session) then return false;end if;
  if (select count(*) from public.external_shop_events where site_id=p_id and session_id=p_session)>=200 then return false;end if;
  insert into public.external_shop_events(site_id,session_id,kind,product_id,quantity,amount_minor,currency)
   values(p_id,p_session,p_kind,p_product,p_quantity,p_amount,p_currency);
 else return false;
 end if;
 return true;
end; $$;
revoke all on function public.external_shop_event(uuid,text,uuid,text,text,integer,integer,text) from public,anon,authenticated;
grant execute on function public.external_shop_event(uuid,text,uuid,text,text,integer,integer,text) to service_role;
create function public.external_shop_funnel(p_id uuid,p_owner uuid)
returns jsonb language sql security definer set search_path=pg_catalog,public as $$
 with flags as (
  select s.session_id,s.exited_at is not null or s.last_seen < now()-interval '90 seconds' as inactive,
   coalesce(bool_or(e.kind in ('add','cart_summary') and e.quantity>0),false) as had_cart,
   coalesce(bool_or(e.kind='checkout'),false) as checkout,
   coalesce(bool_or(e.kind='whatsapp_click'),false) as whatsapp
  from public.external_shop_sessions s
  join public.external_sites t on t.id=s.site_id and t.user_id=p_owner
  left join public.external_shop_events e on e.site_id=s.site_id and e.session_id=s.session_id
  where s.site_id=p_id and s.entered_at>=now()-interval '30 days'
  group by s.session_id,s.exited_at,s.last_seen
 )
 select jsonb_build_object('sessions',count(*),'cart_sessions',count(*) filter(where had_cart),
  'inactive_cart_no_handoff',count(*) filter(where had_cart and inactive and not checkout and not whatsapp),
  'checkout_click_sessions',count(*) filter(where checkout),
  'whatsapp_click_sessions',count(*) filter(where whatsapp),'confirmed_orders',null)
 from flags;
$$;
revoke all on function public.external_shop_funnel(uuid,uuid) from public,anon,authenticated;
grant execute on function public.external_shop_funnel(uuid,uuid) to service_role;
commit;
