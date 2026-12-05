-- Owner admin screen + browser error log. Safe to run more than once.
--
-- 1) app_admins: who may open the admin screen. Nobody can read or change it from the browser;
--    add the owner once from the SQL editor:  insert into public.app_admins(user_id) values ('<owner user id>');
-- 2) client_errors: JavaScript errors from the app, written only through log_client_error() (size- and rate-limited).
-- 3) admin_overview(): one read-only summary for admins (users, usage, sites, leads, errors). Everyone else gets an error.

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'error',
  message text not null,
  source text,
  page text,
  user_agent text
);
create index if not exists client_errors_created_at_idx on public.client_errors (created_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;

create or replace function public.log_client_error(p_kind text, p_message text, p_source text default null, p_page text default null, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Global brake: at most 300 reports a minute, so a broken page or a script cannot flood the table.
  if (select count(*) from public.client_errors where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  insert into public.client_errors (user_id, kind, message, source, page, user_agent)
  values (
    auth.uid(),
    left(coalesce(nullif(p_kind, ''), 'error'), 20),
    left(coalesce(p_message, ''), 600),
    left(p_source, 300),
    left(p_page, 300),
    left(p_user_agent, 200)
  );
  -- Keep 30 days only.
  delete from public.client_errors where created_at < now() - interval '30 days';
end;
$$;
revoke all on function public.log_client_error(text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text) to anon, authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$ select exists (select 1 from public.app_admins where user_id = (select auth.uid())) $$;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not exists (select 1 from public.app_admins where user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'generated_at', now(),
    'totals', jsonb_build_object(
      'users', (select count(*) from auth.users),
      'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'published_sites', (select count(*) from public.published_sites where published),
      'website_projects', (select count(*) from public.website_projects),
      'leads', (select count(*) from public.leads),
      'leads_7d', (select count(*) from public.leads where created_at > now() - interval '7 days'),
      'errors_24h', (select count(*) from public.client_errors where created_at > now() - interval '24 hours')
    ),
    'users', coalesce((select jsonb_agg(u order by u.created_at desc) from (
      select au.id, au.email, au.created_at, au.last_sign_in_at,
        (select count(*) from public.published_sites ps where ps.user_id = au.id and ps.published) as sites,
        (select count(*) from public.website_projects wp where wp.user_id = au.id) as projects,
        (select count(*) from public.leads l where l.user_id = au.id) as leads,
        (select coalesce(jsonb_object_agg(x.kind, x.count), '{}'::jsonb) from public.ai_usage x where x.user_id = au.id and x.day = (now() at time zone 'utc')::date) as usage_today,
        (select coalesce(sum(x.count), 0) from public.ai_usage x where x.user_id = au.id and x.day > (now() at time zone 'utc')::date - 30) as usage_30d
      from auth.users au order by au.created_at desc limit 200) u), '[]'::jsonb),
    'sites', coalesce((select jsonb_agg(s order by s.updated_at desc) from (
      select ps.slug, ps.title, ps.updated_at, au.email as owner
      from public.published_sites ps join auth.users au on au.id = ps.user_id
      where ps.published order by ps.updated_at desc limit 100) s), '[]'::jsonb),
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
