-- Admin panel v2: actions + statistics for the owner admin screen (admin.js). Safe to run more than once.
-- Needs 20261205_admin_and_error_log.sql (app_admins, client_errors) and 20261205_ai_daily_quota.sql (ai_usage) first.
--
-- 1) ai_provider_usage + log_ai_provider(): daily count of which AI provider answered (gemini / cloudflare / claude).
--    Written only by the Edge Functions with the service-role key. No content, no user ids.
-- 2) admin_actions: an audit log of every admin action (who did what to whom, when).
-- 3) admin_overview(): replaced with a richer read-only summary (block status, plans, bots, usage charts,
--    subscriptions, lead COUNTS per business — never lead names or contact details).
-- 4) admin_set_site_published(), admin_reset_quota(), admin_set_subscription(): admin-only actions.
--    Blocking a user is done by the admin-user Edge Function (it needs the service-role key for Supabase Auth).
-- Every admin function checks public.app_admins on the server; the browser cannot bypass it.

-- 1) AI provider statistics -----------------------------------------------------------------------------
create table if not exists public.ai_provider_usage (
  day date not null default ((now() at time zone 'utc')::date),
  provider text not null check (provider in ('gemini', 'cloudflare', 'claude')),
  count integer not null default 0 check (count >= 0),
  primary key (day, provider)
);
alter table public.ai_provider_usage enable row level security;
revoke all on public.ai_provider_usage from anon, authenticated;

create or replace function public.log_ai_provider(p_provider text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_provider not in ('gemini', 'cloudflare', 'claude') then return; end if;
  insert into public.ai_provider_usage as u (day, provider, count)
  values ((now() at time zone 'utc')::date, p_provider, 1)
  on conflict (day, provider) do update set count = u.count + 1;
end;
$$;
revoke all on function public.log_ai_provider(text) from public, anon, authenticated;
grant execute on function public.log_ai_provider(text) to service_role;

-- 2) Audit log of admin actions -------------------------------------------------------------------------
create table if not exists public.admin_actions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) <= 40),
  target_user_id uuid,
  target text check (char_length(target) <= 200),
  details jsonb not null default '{}'::jsonb
);
create index if not exists admin_actions_created_at_idx on public.admin_actions (created_at desc);
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated;

-- Raises "not allowed" unless the caller is listed in app_admins.
create or replace function public.assert_app_admin()
returns void
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_admins where user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.assert_app_admin() from public, anon;
grant execute on function public.assert_app_admin() to authenticated;

-- 3) Overview -------------------------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  result jsonb;
  today date := (now() at time zone 'utc')::date;
begin
  perform public.assert_app_admin();
  select jsonb_build_object(
    'generated_at', now(),
    'totals', jsonb_build_object(
      'users', (select count(*) from auth.users),
      'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'blocked', (select count(*) from auth.users where banned_until > now()),
      'published_sites', (select count(*) from public.published_sites where published),
      'website_projects', (select count(*) from public.website_projects),
      'agents', (select count(*) from public.agent_runs),
      'agents_active', (select count(*) from public.agent_runs where status in ('queued', 'running')),
      'leads', (select count(*) from public.leads),
      'leads_7d', (select count(*) from public.leads where created_at > now() - interval '7 days'),
      'subscriptions_active', (select count(*) from public.billing_subscriptions
        where status = 'active' and (current_period_end is null or current_period_end > now())),
      'ai_today', (select coalesce(sum(count), 0) from public.ai_usage where day = today),
      'errors_24h', (select count(*) from public.client_errors where created_at > now() - interval '24 hours')
    ),
    'users', coalesce((select jsonb_agg(u order by u.created_at desc) from (
      select au.id, au.email, au.created_at, au.last_sign_in_at,
        (au.banned_until is not null and au.banned_until > now()) as blocked,
        exists (select 1 from public.app_admins a where a.user_id = au.id) as is_admin,
        (select bs.plan_key from public.billing_subscriptions bs where bs.user_id = au.id and bs.status = 'active'
           and (bs.current_period_end is null or bs.current_period_end > now())
           order by bs.current_period_end desc nulls first limit 1) as plan,
        (select count(*) from public.published_sites ps where ps.user_id = au.id and ps.published) as sites,
        (select count(*) from public.website_projects wp where wp.user_id = au.id) as projects,
        (select count(*) from public.agent_runs ar where ar.user_id = au.id) as agents,
        (select count(*) from public.leads l where l.user_id = au.id) as leads,
        (select coalesce(jsonb_object_agg(x.kind, x.count), '{}'::jsonb) from public.ai_usage x where x.user_id = au.id and x.day = today) as usage_today,
        (select coalesce(sum(x.count), 0) from public.ai_usage x where x.user_id = au.id and x.day > today - 30) as usage_30d
      from auth.users au order by au.created_at desc limit 500) u), '[]'::jsonb),
    'sites', coalesce((select jsonb_agg(s order by s.updated_at desc) from (
      select ps.id, ps.slug, ps.title, ps.published, ps.updated_at, au.email as owner
      from public.published_sites ps join auth.users au on au.id = ps.user_id
      order by ps.updated_at desc limit 200) s), '[]'::jsonb),
    'agents', coalesce((select jsonb_agg(a order by a.created_at desc) from (
      select ar.id, left(ar.goal, 140) as goal, ar.status, ar.created_at, au.email as owner
      from public.agent_runs ar join auth.users au on au.id = ar.user_id
      order by ar.created_at desc limit 100) a), '[]'::jsonb),
    'usage_daily', coalesce((select jsonb_agg(d order by d.day) from (
      select x.day, jsonb_object_agg(x.kind, x.total) as kinds
      from (select day, kind, sum(count) as total from public.ai_usage where day > today - 30 group by day, kind) x
      group by x.day) d), '[]'::jsonb),
    'providers_30d', coalesce((select jsonb_object_agg(provider, total) from (
      select provider, sum(count) as total from public.ai_provider_usage where day > today - 30 group by provider) p), '{}'::jsonb),
    'subscriptions', coalesce((select jsonb_agg(s order by s.created_at desc) from (
      select bs.id, au.email, bs.user_id, bs.plan_key, bs.status, bs.current_period_end, coalesce(bs.provider, '') as provider, bs.created_at
      from public.billing_subscriptions bs join auth.users au on au.id = bs.user_id
      order by bs.created_at desc limit 200) s), '[]'::jsonb),
    -- Lead COUNTS per business only. Lead names and contact details stay private to each business.
    'leads_by_business', coalesce((select jsonb_agg(l order by l.total desc) from (
      select au.email, count(*) as total,
        count(*) filter (where le.stage = 'new') as new,
        count(*) filter (where le.stage in ('contacted', 'quote')) as in_progress,
        count(*) filter (where le.stage = 'won') as won,
        count(*) filter (where le.stage = 'lost') as lost,
        max(le.created_at) as last_lead_at
      from public.leads le join auth.users au on au.id = le.user_id
      group by au.email order by count(*) desc limit 100) l), '[]'::jsonb),
    'actions', coalesce((select jsonb_agg(a order by a.created_at desc) from (
      select aa.created_at, aa.action, aa.target, adm.email as admin_email
      from public.admin_actions aa left join auth.users adm on adm.id = aa.admin_id
      order by aa.created_at desc limit 30) a), '[]'::jsonb),
    'errors', coalesce((select jsonb_agg(e order by e.created_at desc) from (
      select ce.created_at, ce.kind, ce.message, ce.source, ce.page, au.email as user_email
      from public.client_errors ce left join auth.users au on au.id = ce.user_id
      order by ce.created_at desc limit 50) e), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- 4) Actions --------------------------------------------------------------------------------------------
-- Take a customer's site offline (or put it back). Note: the owner can publish again from their account;
-- to stop that, block the user as well.
create or replace function public.admin_set_site_published(p_site_id uuid, p_published boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
begin
  perform public.assert_app_admin();
  update public.published_sites set published = coalesce(p_published, false), updated_at = now()
    where id = p_site_id returning id, slug, user_id into s;
  if not found then raise exception 'site not found' using errcode = 'P0002'; end if;
  insert into public.admin_actions (admin_id, action, target_user_id, target)
    values ((select auth.uid()), case when p_published then 'site_publish' else 'site_unpublish' end, s.user_id, '/s/' || s.slug);
  return jsonb_build_object('ok', true, 'slug', s.slug, 'published', coalesce(p_published, false));
end;
$$;
revoke all on function public.admin_set_site_published(uuid, boolean) from public, anon;
grant execute on function public.admin_set_site_published(uuid, boolean) to authenticated;

-- Give a user a fresh daily AI allowance (deletes today's counters).
create or replace function public.admin_reset_quota(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  email text;
begin
  perform public.assert_app_admin();
  select au.email into email from auth.users au where au.id = p_user_id;
  if email is null then raise exception 'user not found' using errcode = 'P0002'; end if;
  delete from public.ai_usage where user_id = p_user_id and day = (now() at time zone 'utc')::date;
  insert into public.admin_actions (admin_id, action, target_user_id, target)
    values ((select auth.uid()), 'quota_reset', p_user_id, email);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_reset_quota(uuid) from public, anon;
grant execute on function public.admin_reset_quota(uuid) to authenticated;

-- Grant a plan by hand (e.g. pilot customers), or remove a hand-granted plan.
-- p_plan_key: 'pro' | 'business_ai' | null (null = cancel the user's manual plans).
-- Only plans with provider = 'manual' are ever cancelled here; paid subscriptions are never touched.
create or replace function public.admin_set_subscription(p_user_id uuid, p_plan_key text, p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  email text;
  days integer := greatest(1, least(coalesce(p_days, 30), 366));
begin
  perform public.assert_app_admin();
  select au.email into email from auth.users au where au.id = p_user_id;
  if email is null then raise exception 'user not found' using errcode = 'P0002'; end if;
  if p_plan_key is not null and p_plan_key not in ('pro', 'business_ai') then
    raise exception 'unknown plan %', p_plan_key using errcode = '22023';
  end if;

  update public.billing_subscriptions set status = 'cancelled', updated_at = now()
    where user_id = p_user_id and provider = 'manual' and status = 'active';

  if p_plan_key is not null then
    insert into public.billing_subscriptions (user_id, plan_key, status, current_period_end, provider)
      values (p_user_id, p_plan_key, 'active', now() + make_interval(days => days), 'manual');
  end if;
  insert into public.admin_actions (admin_id, action, target_user_id, target, details)
    values ((select auth.uid()), case when p_plan_key is null then 'plan_remove' else 'plan_grant' end, p_user_id, email,
            jsonb_build_object('plan', p_plan_key, 'days', case when p_plan_key is null then null else days end));
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_set_subscription(uuid, text, integer) from public, anon;
grant execute on function public.admin_set_subscription(uuid, text, integer) to authenticated;
