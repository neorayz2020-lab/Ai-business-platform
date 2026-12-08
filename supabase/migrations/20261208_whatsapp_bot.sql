-- Nova WhatsApp bot: one NovaBuild number that talks to (a) customers of businesses and (b) business owners.
-- Only the whatsapp-bot Edge Function (service role) reads/writes these tables. Safe to run more than once.

-- One row per WhatsApp user (wa_id = their phone in international digits).
create table if not exists public.whatsapp_conversations (
  wa_id text primary key check (wa_id ~ '^[0-9]{7,15}$'),
  business_user_id uuid references auth.users(id) on delete set null, -- which business this customer is talking to
  site_slug text check (site_slug is null or char_length(site_slug) <= 40),
  lead_id uuid references public.leads(id) on delete set null,          -- the lead created from this chat
  history jsonb not null default '[]'::jsonb,                            -- last messages, for context
  message_count int not null default 0,
  hour_start timestamptz not null default now(),
  hour_count int not null default 0,
  updated_at timestamptz not null default now()
);

-- Meta can deliver the same message more than once: remember handled message ids.
create table if not exists public.whatsapp_seen_messages (
  id text primary key check (char_length(id) <= 200),
  seen_at timestamptz not null default now()
);
create index if not exists whatsapp_seen_messages_seen_at on public.whatsapp_seen_messages (seen_at);

alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_seen_messages enable row level security;
-- No policies: nobody can read these from the browser. The Edge Function uses the service role.
revoke all on public.whatsapp_conversations from anon, authenticated;
revoke all on public.whatsapp_seen_messages from anon, authenticated;

-- Finds the business owner who wrote to Nova from their own phone (matched on the last 9 digits of the
-- WhatsApp/public phone they saved in "Business details"). Service role only.
create or replace function public.whatsapp_owner_for(wa text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.user_id
  from public.business_profiles p
  where wa ~ '^[0-9]{9,15}$'
    and length(regexp_replace(coalesce(nullif(p.whatsapp_phone, ''), p.public_phone), '\D', '', 'g')) >= 9
    and right(regexp_replace(coalesce(nullif(p.whatsapp_phone, ''), p.public_phone), '\D', '', 'g'), 9) = right(wa, 9)
  limit 1
$$;
revoke all on function public.whatsapp_owner_for(text) from public, anon, authenticated;
grant execute on function public.whatsapp_owner_for(text) to service_role;
