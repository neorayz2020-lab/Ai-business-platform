-- NovaBuild AI: per-store design settings for the public storefront (additive only).
-- {style, accent, font, hero_title, hero_subtitle, layout}. Display-only and public by design; validated in the app
-- and kept small here. Prices, stock and publishing are never stored in it.
begin;
alter table public.ecommerce_stores add column if not exists theme jsonb not null default '{}'::jsonb
  check (jsonb_typeof(theme) = 'object' and pg_column_size(theme) < 4000);
grant select (theme) on public.ecommerce_stores to anon;
commit;
