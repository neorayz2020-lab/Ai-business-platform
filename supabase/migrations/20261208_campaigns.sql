-- Paid campaigns prepared in "קידום ומימון": one row per network campaign, owned by the signed-in user.
-- The money is never handled here: every campaign is paid from the business's own ad account on that network.
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  network text not null check (char_length(network) between 1 and 40),
  name text not null default '' check (char_length(name) <= 160),
  objective text not null default '' check (char_length(objective) <= 120),
  budget_monthly numeric not null default 0 check (budget_monthly >= 0),
  status text not null default 'draft' check (status in ('draft', 'approved', 'launched', 'paused', 'done')),
  plan jsonb not null default '{}'::jsonb check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 60000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists campaigns_user_created on public.campaigns (user_id, created_at desc);
alter table public.campaigns enable row level security;
drop policy if exists "Campaigns: owners manage own" on public.campaigns;
create policy "Campaigns: owners manage own" on public.campaigns for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.campaigns from anon;
grant select, insert, update, delete on public.campaigns to authenticated;
