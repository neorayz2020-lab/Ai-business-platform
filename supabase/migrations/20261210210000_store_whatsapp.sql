-- NovaBuild AI: the store's WhatsApp number for the public "chat with us" button (additive only).
-- Digits only, international format without "+" (e.g. 972501234567). Public by design, like a phone on a website.
begin;
alter table public.ecommerce_stores add column if not exists whatsapp text not null default '' check (whatsapp ~ '^[0-9]{0,15}$');
grant select (whatsapp) on public.ecommerce_stores to anon;
commit;
