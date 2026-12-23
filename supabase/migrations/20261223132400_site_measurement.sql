-- Optional first-party counts. Old sites default to disabled. No IP, user agent, referrer or customer identity.
begin;
alter table public.published_sites add column if not exists analytics_enabled boolean not null default false;
grant select (analytics_enabled) on public.published_sites to anon;
create table if not exists public.site_measurement_visits(
 site_id uuid not null references public.published_sites(id) on delete cascade,
 visit_id uuid not null,
 started_at timestamptz not null default now(),
 exited_at timestamptz,
 seconds integer not null default 0 check(seconds between 0 and 7200),
 primary key(site_id,visit_id)
);
create index if not exists site_measurement_recent on public.site_measurement_visits(site_id,started_at);
alter table public.site_measurement_visits enable row level security;
revoke all on public.site_measurement_visits from public,anon,authenticated;
-- No direct reads; owners receive only aggregate figures through authenticated RPC.
create policy site_measurement_owner on public.site_measurement_visits for select to authenticated
 using(exists(select 1 from public.published_sites s where s.id=site_id and s.user_id=auth.uid()));
create or replace function public.record_site_measurement(p_slug text,p_visit uuid,p_event text,p_seconds integer,p_version integer)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare sid uuid;
begin
 if p_version is distinct from 1 or p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or p_event is null or p_event not in ('start','exit') or p_visit is null or p_seconds is null or p_seconds not between 0 and 7200 then return false;end if;
 -- Row lock serializes caps per site; recording possible only on actual enabled, published site.
 select id into sid from public.published_sites where slug=p_slug and published and analytics_enabled for update;
 if sid is null then return false;end if;
 if p_event='exit' then
   update public.site_measurement_visits set exited_at=now(),seconds=least(greatest(coalesce(p_seconds,0),0),7200,greatest(0,extract(epoch from now()-started_at)::integer))
     where site_id=sid and visit_id=p_visit and exited_at is null and started_at>now()-interval '2 hours';
   return found;
 end if;
 -- Bounded older-row cleanup upon activity. Retention job is still required for inactive sites.
 delete from public.site_measurement_visits where site_id=sid and started_at<now()-interval '30 days';
 if (select count(*) from public.site_measurement_visits where site_id=sid and started_at>=date_trunc('day',now()))>=10000 then return false;end if;
 insert into public.site_measurement_visits(site_id,visit_id) values(sid,p_visit) on conflict do nothing;
 return found;
end;$$;
revoke all on function public.record_site_measurement(text,uuid,text,integer,integer) from public;
grant execute on function public.record_site_measurement(text,uuid,text,integer,integer) to anon;
create or replace function public.get_my_site_measurement()
returns table(slug text,entries bigint,exits bigint,avg_seconds integer) language sql stable security definer set search_path=public,pg_temp as $$
 select s.slug,count(v.visit_id),count(v.exited_at),coalesce(round(avg(v.seconds) filter(where v.exited_at is not null)),0)::integer
 from public.published_sites s left join public.site_measurement_visits v on v.site_id=s.id and v.started_at>=now()-interval '30 days'
 where auth.uid() is not null and s.user_id=auth.uid() group by s.slug;
$$;
revoke all on function public.get_my_site_measurement() from public,anon;
grant execute on function public.get_my_site_measurement() to authenticated;
commit;
