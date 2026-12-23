-- Existing one-row-per-user RLS stays unchanged; optional assets only.
alter table public.business_profiles
 add column if not exists instagram_url text not null default '' check(char_length(instagram_url)<=500),
 add column if not exists logo_url text not null default '' check(char_length(logo_url)<=2000),
 add column if not exists image_urls jsonb not null default '[]'::jsonb check(jsonb_typeof(image_urls)='array' and jsonb_array_length(image_urls)<=8),
 add column if not exists onboarding_skipped boolean not null default false;
