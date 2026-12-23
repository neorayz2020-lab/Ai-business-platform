begin;
create table public.external_wordpress_credentials (
 site_id uuid primary key references public.external_sites(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 cipher text not null,
 identity jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.external_wordpress_credentials enable row level security;
revoke all on public.external_wordpress_credentials from public,anon,authenticated;
grant all on public.external_wordpress_credentials to service_role;
create table public.external_wordpress_reviews (
 id uuid primary key default gen_random_uuid(),
 site_id uuid not null references public.external_sites(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 review jsonb not null,
 status text not null default 'pending' check(status in ('pending','applying','applied','uncertain','undoing','undone','cancelled')),
 result jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.external_wordpress_reviews enable row level security;
revoke all on public.external_wordpress_reviews from public,anon,authenticated;
grant all on public.external_wordpress_reviews to service_role;
-- All operations through owner-authenticated server. Atomic state transitions are conditional PATCHes.
commit;
