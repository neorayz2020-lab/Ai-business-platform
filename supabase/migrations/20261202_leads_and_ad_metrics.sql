-- NovaBuild AI: persistent leads and manually entered ad metrics (per user, protected by RLS).
-- Additive only. Safe to run more than once. Back up first (Dashboard -> Database -> Backups).
begin;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  contact text not null default '' check (char_length(contact) <= 200),
  source text not null default 'other' check (char_length(source) <= 60),
  stage text not null default 'new' check (stage in ('new','contacted','quote','won','lost')),
  value numeric(12,2) check (value is null or value >= 0),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_user_created_idx on public.leads(user_id, created_at desc);

create table if not exists public.ad_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  channel text not null check (char_length(channel) between 1 and 60),
  metric_date date not null default current_date,
  spend numeric(12,2) not null default 0 check (spend >= 0),
  impressions bigint not null default 0 check (impressions >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  leads integer not null default 0 check (leads >= 0),
  created_at timestamptz not null default now()
);
create index if not exists ad_metrics_user_date_idx on public.ad_metrics(user_id, metric_date desc);

alter table public.leads enable row level security;
alter table public.ad_metrics enable row level security;

drop policy if exists "Users manage own leads" on public.leads;
create policy "Users manage own leads" on public.leads
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own ad metrics" on public.ad_metrics;
create policy "Users manage own ad metrics" on public.ad_metrics
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.leads to authenticated;
grant select, insert, update, delete on public.ad_metrics to authenticated;
revoke all on public.leads from anon;
revoke all on public.ad_metrics from anon;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists leads_updated on public.leads;
create trigger leads_updated before update on public.leads
  for each row execute procedure public.set_updated_at();

commit;
