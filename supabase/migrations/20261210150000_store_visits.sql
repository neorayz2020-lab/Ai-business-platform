-- NovaBuild AI: visit tracking for published online stores (storefront.html / downloaded store file).
-- Additive only. storefront.js records a visit through record_store_visit() with the public key.
-- Privacy: nothing identifying is stored. The browser sends a SHA-256 of (random browser id + day + store slug),
-- so a visitor is counted once a day per store and cannot be followed across days or stores. No IP, no user agent.
-- Owners read only aggregated numbers for their own stores through get_my_store_stats(); the table has no policies,
-- so nobody can read or write rows directly.
begin;

create table if not exists public.store_visits (
  id bigint generated always as identity primary key,
  store_id uuid not null references public.ecommerce_stores(id) on delete cascade,
  visited_at timestamptz not null default now(),
  day date not null default ((now() at time zone 'Asia/Jerusalem')::date),
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  referrer_host text not null default '' check (char_length(referrer_host) <= 120),
  device text not null default 'desktop' check (device in ('mobile','tablet','desktop'))
);
create index if not exists store_visits_store_day_idx on public.store_visits(store_id, day);
create index if not exists store_visits_store_hash_day_idx on public.store_visits(store_id, visitor_hash, day);

alter table public.store_visits enable row level security;
revoke all on public.store_visits from anon, authenticated;

-- Caps: a visitor counts at most 20 visits a day in a store, a store at most 20,000 a day,
-- so a script hammering the public endpoint cannot blow up the table.
create or replace function public.record_store_visit(p_slug text, p_visitor text, p_referrer text default '', p_device text default 'desktop')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_store uuid; v_day date := (now() at time zone 'Asia/Jerusalem')::date;
  v_ref text := lower(left(coalesce(p_referrer,''),120));
  v_dev text := case when p_device in ('mobile','tablet','desktop') then p_device else 'desktop' end;
begin
  if coalesce(p_slug,'') !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' or coalesce(p_visitor,'') !~ '^[0-9a-f]{64}$' then return; end if;
  if v_ref !~ '^[a-z0-9.-]*$' then v_ref := ''; end if;
  select id into v_store from public.ecommerce_stores where slug = p_slug and status = 'published';
  if v_store is null then return; end if;
  if (select count(*) from public.store_visits where store_id = v_store and visitor_hash = p_visitor and day = v_day) >= 20 then return; end if;
  if (select count(*) from public.store_visits where store_id = v_store and day = v_day) >= 20000 then return; end if;
  insert into public.store_visits(store_id, day, visitor_hash, referrer_host, device) values (v_store, v_day, p_visitor, v_ref, v_dev);
end; $$;
revoke all on function public.record_store_visit(text,text,text,text) from public;
grant execute on function public.record_store_visit(text,text,text,text) to anon, authenticated;

-- Aggregated stats for the signed-in owner's stores only, with orders for a simple conversion view.
create or replace function public.get_my_store_stats(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_days integer := least(greatest(coalesce(p_days,30),1),90);
  v_today date := (now() at time zone 'Asia/Jerusalem')::date; v_from date; v_out jsonb;
begin
  if v_uid is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  v_from := v_today - (v_days - 1);
  select coalesce(jsonb_agg(st order by st->>'slug'), '[]'::jsonb) into v_out from (
    select jsonb_build_object(
      'slug', s.slug, 'name', s.name, 'status', s.status,
      'views', (select count(*) from public.store_visits v where v.store_id = s.id and v.day >= v_from),
      'visitors', (select count(distinct (v.visitor_hash, v.day)) from public.store_visits v where v.store_id = s.id and v.day >= v_from),
      'views_today', (select count(*) from public.store_visits v where v.store_id = s.id and v.day = v_today),
      'visitors_today', (select count(distinct v.visitor_hash) from public.store_visits v where v.store_id = s.id and v.day = v_today),
      'views_7d', (select count(*) from public.store_visits v where v.store_id = s.id and v.day > v_today - 7),
      'orders', (select count(*) from public.ecommerce_orders o where o.store_id = s.id and (o.created_at at time zone 'Asia/Jerusalem')::date >= v_from),
      'orders_today', (select count(*) from public.ecommerce_orders o where o.store_id = s.id and (o.created_at at time zone 'Asia/Jerusalem')::date = v_today),
      'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'views', coalesce(x.views,0), 'visitors', coalesce(x.visitors,0)) order by d), '[]'::jsonb)
                from generate_series(v_from, v_today, interval '1 day') d
                left join (select v.day, count(*) views, count(distinct v.visitor_hash) visitors from public.store_visits v
                           where v.store_id = s.id and v.day >= v_from group by v.day) x on x.day = d::date),
      'referrers', (select coalesce(jsonb_agg(jsonb_build_object('host', r.host, 'views', r.views) order by r.views desc), '[]'::jsonb)
                    from (select case when v.referrer_host = '' then 'direct' else v.referrer_host end host, count(*) views
                          from public.store_visits v where v.store_id = s.id and v.day >= v_from group by 1 order by 2 desc limit 5) r),
      'devices', (select coalesce(jsonb_object_agg(dv.device, dv.views), '{}'::jsonb)
                  from (select v.device, count(*) views from public.store_visits v where v.store_id = s.id and v.day >= v_from group by 1) dv)
    ) st
    from public.ecommerce_stores s where s.owner_id = v_uid
  ) q;
  return jsonb_build_object('days', v_days, 'from', v_from, 'to', v_today, 'stores', v_out);
end; $$;
revoke all on function public.get_my_store_stats(integer) from public, anon;
grant execute on function public.get_my_store_stats(integer) to authenticated;

commit;
