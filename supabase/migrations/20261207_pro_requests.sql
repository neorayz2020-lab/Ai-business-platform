-- Synced from the live database (migration 20261207212630 "pro_requests"); it was applied there but never saved in GitHub.
-- "Upgrade to Pro" requests from users, readable by the user and by app admins.
create table if not exists public.pro_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email text not null default '' check (char_length(email) <= 200),
  created_at timestamptz not null default now()
);
alter table public.pro_requests enable row level security;
drop policy if exists "Pro requests: users add own" on public.pro_requests;
create policy "Pro requests: users add own" on public.pro_requests for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Pro requests: users read own" on public.pro_requests;
create policy "Pro requests: users read own" on public.pro_requests for select to authenticated using (user_id = (select auth.uid()) or (select public.is_app_admin()));
drop policy if exists "Pro requests: admins delete" on public.pro_requests;
create policy "Pro requests: admins delete" on public.pro_requests for delete to authenticated using ((select public.is_app_admin()));
revoke all on public.pro_requests from anon;
grant select, insert, delete on public.pro_requests to authenticated;
