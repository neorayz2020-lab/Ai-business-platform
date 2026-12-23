begin;
create table public.external_shopify_connections (
 site_id uuid primary key references public.external_sites(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 shop text not null unique check(shop ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$'),
 cipher text,
 scopes text[] not null default '{}',
 shop_id text,
 status text not null default 'pending' check(status in ('pending','exchanging','connected','refreshing','reconnect')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.external_shopify_states (
 state_hash text primary key,
 site_id uuid not null references public.external_shopify_connections(site_id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 shop text not null,
 expires_at timestamptz not null,
 claimed boolean not null default false
);
create table public.external_shopify_reviews (
 id uuid primary key default gen_random_uuid(),
 site_id uuid not null references public.external_shopify_connections(site_id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 review jsonb not null,
 result jsonb,
 status text not null default 'pending' check(status in ('pending','applying','applied','undoing','undone','uncertain')),
 created_at timestamptz not null default now()
);
create table public.external_shopify_webhooks (
 digest text primary key,
 received_at timestamptz not null default now()
);
alter table public.external_shopify_connections enable row level security;
alter table public.external_shopify_states enable row level security;
alter table public.external_shopify_reviews enable row level security;
alter table public.external_shopify_webhooks enable row level security;
revoke all on public.external_shopify_connections,public.external_shopify_states,public.external_shopify_reviews,public.external_shopify_webhooks from public,anon,authenticated;
grant all on public.external_shopify_connections,public.external_shopify_states,public.external_shopify_reviews,public.external_shopify_webhooks to service_role;
commit;
