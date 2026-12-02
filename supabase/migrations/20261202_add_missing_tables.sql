-- NovaBuild AI: tables the browser/Edge Functions already use but schema.sql did not create.
-- Safe to run more than once. Run in Supabase Dashboard -> SQL Editor.
-- NOTE: "create table if not exists" does not change a table that already exists
-- (e.g. one you created by hand); check its columns match the ones below.
begin;

-- 1) Business profile (one row per user)
create table if not exists public.business_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default '' check (char_length(business_name) <= 500),
  industry text not null default '' check (char_length(industry) <= 500),
  description text not null default '' check (char_length(description) <= 1800),
  services text not null default '' check (char_length(services) <= 1800),
  target_audience text not null default '' check (char_length(target_audience) <= 500),
  service_area text not null default '' check (char_length(service_area) <= 240),
  communication_style text not null default '' check (char_length(communication_style) <= 500),
  preferred_language text not null default '' check (char_length(preferred_language) <= 500),
  website_url text not null default '' check (char_length(website_url) <= 500),
  public_phone text not null default '' check (char_length(public_phone) <= 500),
  whatsapp_phone text not null default '' check (char_length(whatsapp_phone) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Saved website drafts
create table if not exists public.website_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Untitled website' check (char_length(name) between 1 and 120),
  site_type text not null default 'Business website' check (char_length(site_type) <= 60),
  brief text not null default '' check (char_length(brief) <= 1800),
  contact_url text not null default '' check (char_length(contact_url) <= 500),
  settings jsonb not null default '{}'::jsonb,
  html text not null default '' check (char_length(html) <= 500000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists website_projects_user_created_idx on public.website_projects(user_id, created_at desc);

-- 3) Subscriptions. Users may only READ their own rows.
--    Only the server (service role / payment webhook) may write, so nobody can grant themselves Pro.
create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_key text not null check (plan_key in ('pro','business_ai')),
  status text not null default 'active' check (status in ('active','past_due','cancelled','expired')),
  current_period_end timestamptz,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists billing_subscriptions_user_idx on public.billing_subscriptions(user_id, status);

alter table public.business_profiles enable row level security;
alter table public.website_projects enable row level security;
alter table public.billing_subscriptions enable row level security;

drop policy if exists "Users manage own business profile" on public.business_profiles;
create policy "Users manage own business profile" on public.business_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own website projects" on public.website_projects;
create policy "Users manage own website projects" on public.website_projects
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own subscriptions" on public.billing_subscriptions;
create policy "Users read own subscriptions" on public.billing_subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.business_profiles to authenticated;
grant select, insert, update, delete on public.website_projects to authenticated;
grant select on public.billing_subscriptions to authenticated;
revoke all on public.business_profiles from anon;
revoke all on public.website_projects from anon;
revoke all on public.billing_subscriptions from anon;

-- keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists business_profiles_updated on public.business_profiles;
create trigger business_profiles_updated before update on public.business_profiles
  for each row execute procedure public.set_updated_at();
drop trigger if exists website_projects_updated on public.website_projects;
create trigger website_projects_updated before update on public.website_projects
  for each row execute procedure public.set_updated_at();

commit;
