-- Isolated visual recipe history; no change to existing public storefront data.
create table if not exists public.visual_recipe_history (
 user_id uuid not null references auth.users(id) on delete cascade,
 recipe text not null check (length(recipe) <= 2048),
 used_at timestamptz not null default now(),
 primary key (user_id, recipe)
);
alter table public.visual_recipe_history enable row level security;
revoke all on public.visual_recipe_history from anon;
grant select, insert, update, delete on public.visual_recipe_history to authenticated;
create policy visual_recipe_history_own on public.visual_recipe_history
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists visual_recipe_history_recent on public.visual_recipe_history (user_id, used_at desc);
