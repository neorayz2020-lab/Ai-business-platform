-- Safe alignment for the existing NovaBuild schema. Additive only.
begin;

create index if not exists website_projects_user_created_idx
  on public.website_projects (user_id, created_at desc);
create index if not exists billing_subscriptions_user_status_idx
  on public.billing_subscriptions (user_id, status);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists business_profiles_updated on public.business_profiles;
create trigger business_profiles_updated
before update on public.business_profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists website_projects_updated on public.website_projects;
create trigger website_projects_updated
before update on public.website_projects
for each row execute procedure public.set_updated_at();

alter table public.business_profiles enable row level security;
alter table public.website_projects enable row level security;
alter table public.billing_subscriptions enable row level security;

commit;