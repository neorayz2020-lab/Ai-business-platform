-- NovaBuild AI: entries and exits for store visits (time in store, exit, ordered or not, who is in the store now).
-- Additive only: new columns on store_visits and new functions. record_store_visit() stays for older store files.
-- Privacy unchanged: no IP, user agent or personal data; a visit is only an anonymous daily hash.
begin;

alter table public.store_visits add column if not exists left_at timestamptz;
alter table public.store_visits add column if not exists duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 86400);
alter table public.store_visits add column if not exists last_seen_at timestamptz;
alter table public.store_visits add column if not exists ordered boolean not null default false;
alter table public.store_visits add column if not exists page_views integer not null default 1 check (page_views between 0 and 10000);

-- Starts a visit and returns its id. Same caps as record_store_visit.
create or replace function public.start_store_visit(p_slug text, p_visitor text, p_referrer text default '', p_device text default 'desktop')
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_store uuid; v_id bigint; v_day date := (now() at time zone 'Asia/Jerusalem')::date;
  v_ref text := lower(left(coalesce(p_referrer,''),120));
  v_dev text := case when p_device in ('mobile','tablet','desktop') then p_device else 'desktop' end;
begin
  if coalesce(p_slug,'') !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' or coalesce(p_visitor,'') !~ '^[0-9a-f]{64}$' then return null; end if;
  if v_ref !~ '^[a-z0-9.-]*$' then v_ref := ''; end if;
  select id into v_store from public.ecommerce_stores where slug = p_slug and status = 'published';
  if v_store is null then return null; end if;
  if (select count(*) from public.store_visits where store_id = v_store and visitor_hash = p_visitor and day = v_day) >= 20 then return null; end if;
  if (select count(*) from public.store_visits where store_id = v_store and day = v_day) >= 20000 then return null; end if;
  insert into public.store_visits(store_id, day, visitor_hash, referrer_host, device, last_seen_at)
  values (v_store, v_day, p_visitor, v_ref, v_dev, now()) returning id into v_id;
  return v_id;
end; $$;

-- Heartbeat / exit / order for a visit. The caller must know both the visit id and its visitor hash,
-- so nobody can change visits they did not start. Only open visits from the last 12 hours can change.
create or replace function public.update_store_visit(p_id bigint, p_visitor text, p_event text, p_seconds integer default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_secs integer := least(greatest(coalesce(p_seconds,0),0),86400);
begin
  if p_id is null or coalesce(p_visitor,'') !~ '^[0-9a-f]{64}$' or p_event not in ('ping','exit','order','page') then return; end if;
  update public.store_visits set
    last_seen_at = now(),
    duration_seconds = greatest(coalesce(duration_seconds,0), v_secs),
    left_at = case when p_event = 'exit' then now() else left_at end,
    ordered = ordered or p_event = 'order',
    page_views = least(page_views + case when p_event = 'page' then 1 else 0 end, 10000)
  where id = p_id and visitor_hash = p_visitor and visited_at > now() - interval '12 hours'
    and (p_event = 'order' or left_at is null);
end; $$;

revoke all on function public.start_store_visit(text,text,text,text) from public;
grant execute on function public.start_store_visit(text,text,text,text) to anon, authenticated;
revoke all on function public.update_store_visit(bigint,text,text,integer) from public;
grant execute on function public.update_store_visit(bigint,text,text,integer) to anon, authenticated;

-- Stats now include entries/exits: who is in the store now, average time, left without ordering, recent visits.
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
      'live_now', (select count(*) from public.store_visits v where v.store_id = s.id and v.left_at is null and v.last_seen_at > now() - interval '90 seconds'),
      'avg_seconds', (select coalesce(round(avg(v.duration_seconds)),0) from public.store_visits v where v.store_id = s.id and v.day >= v_from and v.duration_seconds > 0),
      'exits_no_order', (select count(*) from public.store_visits v where v.store_id = s.id and v.day >= v_from and not v.ordered and (v.left_at is not null or v.last_seen_at < now() - interval '30 minutes')),
      'ordered_visits', (select count(*) from public.store_visits v where v.store_id = s.id and v.day >= v_from and v.ordered),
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
                  from (select v.device, count(*) views from public.store_visits v where v.store_id = s.id and v.day >= v_from group by 1) dv),
      'recent', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.visited_at, 'left_at', r.left_at, 'seconds', r.duration_seconds, 'source', r.src, 'device', r.device, 'ordered', r.ordered,
                    'pages', r.page_views, 'live', (r.left_at is null and r.last_seen_at > now() - interval '90 seconds')) order by r.visited_at desc), '[]'::jsonb)
                 from (select v.visited_at, v.left_at, v.duration_seconds, case when v.referrer_host = '' then 'direct' else v.referrer_host end src,
                              v.device, v.ordered, v.page_views, v.last_seen_at
                       from public.store_visits v where v.store_id = s.id order by v.visited_at desc limit 30) r)
    ) st
    from public.ecommerce_stores s where s.owner_id = v_uid
  ) q;
  return jsonb_build_object('days', v_days, 'from', v_from, 'to', v_today, 'stores', v_out);
end; $$;
revoke all on function public.get_my_store_stats(integer) from public, anon;
grant execute on function public.get_my_store_stats(integer) to authenticated;

commit;
