-- NovaBuild AI: live (published) websites, served at /s/<slug> by the Cloudflare Worker.
-- Additive only. Safe to run more than once. Public (anon) can read ONLY published rows and ONLY slug/title/html.
begin;
create table if not exists public.published_sites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  title text not null default '' check (char_length(title) <= 160),
  html text not null check (char_length(html) between 50 and 400000),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists published_sites_user_idx on public.published_sites(user_id, created_at desc);
alter table public.published_sites enable row level security;

drop policy if exists "Owners manage own sites" on public.published_sites;
create policy "Owners manage own sites" on public.published_sites
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Public reads published sites" on public.published_sites;
create policy "Public reads published sites" on public.published_sites
  for select to anon using (published = true);

revoke all on public.published_sites from anon;
grant select (slug, title, html, updated_at, published) on public.published_sites to anon;
grant select, insert, update, delete on public.published_sites to authenticated;

create or replace function public.limit_published_sites()
returns trigger language plpgsql set search_path = ''
as $$ begin
  if (select count(*) from public.published_sites where user_id = new.user_id) >= 10 then
    raise exception 'site limit reached (10)';
  end if;
  return new;
end; $$;
drop trigger if exists published_sites_limit on public.published_sites;
create trigger published_sites_limit before insert on public.published_sites for each row execute function public.limit_published_sites();

drop trigger if exists published_sites_updated on public.published_sites;
create trigger published_sites_updated before update on public.published_sites for each row execute function public.set_updated_at();
commit;
