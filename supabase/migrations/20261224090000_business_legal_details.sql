-- The owner's own reviewed disclosures, entered once and reused for every published site.
-- Private to the owner through the existing one-row-per-user RLS on business_profiles.
alter table public.business_profiles
 add column if not exists legal_details jsonb not null default '{}'::jsonb
 check (jsonb_typeof(legal_details) = 'object' and length(legal_details::text) <= 60000);
