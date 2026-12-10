-- Secure Meta (Facebook / Instagram) connection flow. Additive only: one NEW table, nothing existing is changed.
-- Each "connect" click creates one short-lived flow row. Meta's answer is held here (encrypted) until the SAME
-- signed-in NovaBuild user claims it with a one-time secret that only their browser received. This blocks:
--   * replaying an old Meta callback (each flow can be used once),
--   * an attacker sending someone a Facebook login link that would attach the victim's page to the attacker's account.
-- Browsers can never read this table (RLS on, no policies, no grants): only the social-meta server function uses it.
create table if not exists public.social_oauth_flows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'started' check (status in ('started', 'exchanging', 'pending')),
  claim_hash text check (claim_hash is null or char_length(claim_hash) = 64),
  payload_encrypted text check (payload_encrypted is null or char_length(payload_encrypted) <= 200000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '10 minutes')
);
alter table public.social_oauth_flows enable row level security;
revoke all on public.social_oauth_flows from anon, authenticated;
create index if not exists social_oauth_flows_user_idx on public.social_oauth_flows(user_id, created_at);
create index if not exists social_oauth_flows_expires_idx on public.social_oauth_flows(expires_at);
create unique index if not exists social_oauth_flows_claim_idx on public.social_oauth_flows(claim_hash) where claim_hash is not null;
