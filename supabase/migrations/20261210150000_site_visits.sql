-- NovaBuild AI: visit tracking for published customer sites (/s/<slug>).
-- Additive only. The Worker records one row per page view through record_site_visit() (publishable key).
-- Privacy: no IP address or user-agent is stored. The Worker sends a SHA-256 hash of (IP + user agent + day + slug),
-- so a visitor can be counted once per day per site but cannot be identified or followed across days or sites.
-- Owners read only aggregated numbers for their own sites through get_my_site_stats(); the table itself has no
-- policies, so neither anon nor authenticated users can read or write rows directly.
begin;

create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  site_id uuid not null references public.published_sites(id) on delete cascade,
  visited_at timestamptz not null default now(),
  day date not null default ((now() at time zone 'Asia/Jerusalem')::date),
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  referrer_host text not null default '' check (char_length(referrer_host) <= 120),
  device text not null default 'desktop' check (device in ('mobile','tablet','desktop')),
  country text not null default '' check (country ~ '^([A-Z]{2})?$')
);
create index if not exists site_visits_site_day_idx on public.site_visits(site_id, day);
create index if not exists site_visits_site_hash_day_idx on public.site_visits(site_id, visitor_hash, day);

alter table public.site_visits enable row level security;
revoke all on public.site_visits from anon, authenticated;

-- Called by the Worker for every real page view (bots and link previews are filtered in the Worker).
-- Caps: one visitor counts at most 30 views a day on a site, and a site at most 20,000 views a day,
-- so a script hammering the public endpoint cannot blow up the table.
create or replace function public.record_site_visit(p_slug text, p_visitor text, p_referrer text default '', p_device text default 'desktop', p_country text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_site uuid; v_day date := (now() at time zone 'Asia/Jerusalem')::date;
  v_ref text := lower(left(coalesce(p_referrer,''),120));
  v_dev text := case when p_device in ('mobile','tablet','desktop') then p_device else 'desktop' end;
  v_cty text := case when upper(coalesce(p_country,'')) ~ '^[A-Z]{2}$' then upper(p_country) else '' end;
begin
  if coalesce(p_slug,'') !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or coalesce(p_visitor,'') !~ '^[0-9a-f]{64}$' then return; end if;
  if v_ref !~ '^[a-z0-9.-]*$' then v_ref := ''; end if;
  select id into v_site from public.published_sites where slug = p_slug and published = true;
  if v_site is null then return; end if;
  if (select count(*) from public.site_visits where site_id = v_site and visitor_hash = p_visitor and day = v_day) >= 30 then return; end if;
  if (select count(*) from public.site_visits where site_id = v_site and day = v_day) >= 20000 then return; end if;
  insert into public.site_visits(site_id, day, visitor_hash, referrer_host, device, country)
  values (v_site, v_day, p_visitor, v_ref, v_dev, v_cty);
end; $$;
revoke all on function public.record_site_visit(text,text,text,text,text) from public;
grant execute on function public.record_site_visit(text,text,text,text,text) to anon, authenticated;

-- Aggregated stats for the signed-in owner's sites only.
create or replace function public.get_my_site_stats(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_days integer := least(greatest(coalesce(p_days,30),1),90);
  v_today date := (now() at time zone 'Asia/Jerusalem')::date; v_from date; v_out jsonb;
begin
  if v_uid is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  v_from := v_today - (v_days - 1);
  select coalesce(jsonb_agg(site order by (site->>'views')::int desc, site->>'slug'), '[]'::jsonb) into v_out from (
    select jsonb_build_object(
      'slug', s.slug, 'title', s.title,
      'views', (select count(*) from public.site_visits v where v.site_id = s.id and v.day >= v_from),
      'visitors', (select count(distinct (v.visitor_hash, v.day)) from public.site_visits v where v.site_id = s.id and v.day >= v_from),
      'views_today', (select count(*) from public.site_visits v where v.site_id = s.id and v.day = v_today),
      'visitors_today', (select count(distinct v.visitor_hash) from public.site_visits v where v.site_id = s.id and v.day = v_today),
      'views_7d', (select count(*) from public.site_visits v where v.site_id = s.id and v.day > v_today - 7),
      'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'views', coalesce(x.views,0), 'visitors', coalesce(x.visitors,0)) order by d), '[]'::jsonb)
                from generate_series(v_from, v_today, interval '1 day') d
                left join (select v.day, count(*) views, count(distinct v.visitor_hash) visitors from public.site_visits v
                           where v.site_id = s.id and v.day >= v_from group by v.day) x on x.day = d::date),
      'referrers', (select coalesce(jsonb_agg(jsonb_build_object('host', r.host, 'views', r.views) order by r.views desc), '[]'::jsonb)
                    from (select case when v.referrer_host = '' then 'direct' else v.referrer_host end host, count(*) views
                          from public.site_visits v where v.site_id = s.id and v.day >= v_from group by 1 order by 2 desc limit 5) r),
      'devices', (select coalesce(jsonb_object_agg(dv.device, dv.views), '{}'::jsonb)
                  from (select v.device, count(*) views from public.site_visits v where v.site_id = s.id and v.day >= v_from group by 1) dv)
    ) site
    from public.published_sites s where s.user_id = v_uid
  ) q;
  return jsonb_build_object('days', v_days, 'from', v_from, 'to', v_today, 'sites', v_out);
end; $$;
revoke all on function public.get_my_site_stats(integer) from public, anon;
grant execute on function public.get_my_site_stats(integer) to authenticated;

commit;
