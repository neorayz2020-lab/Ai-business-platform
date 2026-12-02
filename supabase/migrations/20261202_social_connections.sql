-- Social connections (Meta: Facebook Pages + Instagram Business). Additive only: creates two NEW tables.
-- Back up first (Supabase Dashboard -> Database -> Backups) before running in production.
create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram')),
  account_id text not null check (char_length(account_id) <= 80),
  account_name text not null default '' check (char_length(account_name) <= 200),
  parent_page_id text not null default '',
  status text not null default 'active' check (status in ('active','revoked')),
  created_at timestamptz not null default now(),
  unique (user_id, platform, account_id)
);
-- Tokens live in a separate table with RLS on and NO policies: browsers can never read them; only server functions (service role) can.
create table if not exists public.social_tokens (
  connection_id uuid primary key references public.social_connections(id) on delete cascade,
  token_encrypted text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.social_publish_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid references public.social_connections(id) on delete set null,
  platform text not null,
  content_preview text not null default '' check (char_length(content_preview) <= 300),
  external_id text not null default '',
  created_at timestamptz not null default now()
);
alter table public.social_connections enable row level security;
alter table public.social_tokens enable row level security;
alter table public.social_publish_log enable row level security;
drop policy if exists "Users read own connections" on public.social_connections;
create policy "Users read own connections" on public.social_connections for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users delete own connections" on public.social_connections;
create policy "Users delete own connections" on public.social_connections for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users read own publish log" on public.social_publish_log;
create policy "Users read own publish log" on public.social_publish_log for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.social_tokens from anon, authenticated;
create index if not exists social_connections_user_idx on public.social_connections(user_id);
