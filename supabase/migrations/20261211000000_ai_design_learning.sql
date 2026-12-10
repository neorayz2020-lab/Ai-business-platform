-- AI Design Learning (Dec 2026): a structured design-preference memory that the website/store engine reads
-- when it builds. No model is retrained: preferences are turned into instructions for the existing AI engine.
--
-- Scopes and precedence (most specific wins, per category; see buildDesignContext in the Edge Functions):
--   project  -> one website project or the owner's store (a specific client/project)   [highest]
--   user     -> the owner's personal taste, used for every new site
--   platform -> rules set by the platform admin, a baseline for everyone              [lowest]
-- Isolation: a user only ever sees and changes their own user/project rows; platform rows are visible and
-- writable only by app admins (the Edge Function reads them with the service role for generation).
-- Non-destructive: only new tables, functions and policies. Nothing existing is altered.

-- ---- helpers ---------------------------------------------------------------------------------------------
-- Allowed renderer knobs ("tokens"). Anything else is rejected by the check constraint.
create or replace function public.nb_valid_design_tokens(t jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(t) = 'object'
    and pg_column_size(t) < 2000
    and not exists (
      select 1 from jsonb_each(t) e
      where not (
        (e.key = 'fontPair'       and e.value in ('"serif"','"sans"'))
     or (e.key = 'density'        and e.value in ('"airy"','"balanced"','"compact"'))
     or (e.key = 'corners'        and e.value in ('"sharp"','"soft"','"round"'))
     or (e.key = 'motion'         and e.value in ('"none"','"subtle"','"lively"'))
     or (e.key = 'nav'            and e.value in ('"glass"','"solid"'))
     or (e.key = 'productColumns' and e.value in ('2','3','4'))
     or (e.key = 'theme'          and e.value in ('"nova-lavender"','"bronze"','"noir"','"sage"','"blush"','"ink"','"terracotta"','"emerald"','"copper"','"aurora"','"sunrise"','"mint"'))
      )
    )
$$;

-- Does the signed-in user own this website project / store? Runs as the caller, so the tables' own RLS applies too.
create or replace function public.nb_owns_design_project(p_kind text, p_id uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select case p_kind
    when 'website' then exists (select 1 from public.website_projects w where w.id = p_id and w.user_id = (select auth.uid()))
    when 'store'   then exists (select 1 from public.ecommerce_stores s where s.id = p_id and s.owner_id = (select auth.uid()))
    else false end
$$;
revoke all on function public.nb_owns_design_project(text, uuid) from public, anon;
grant execute on function public.nb_owns_design_project(text, uuid) to authenticated;

-- ---- preferences -------------------------------------------------------------------------------------------
create table if not exists public.design_preferences (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scope text not null check (scope in ('platform','user','project')),
  project_kind text check (project_kind in ('website','store')),
  project_id uuid,
  category text not null check (category in ('layout','colors','typography','spacing','imagery','navigation','product_cards','animation','content','general')),
  sentiment text not null check (sentiment in ('like','dislike')),
  statement text not null check (char_length(btrim(statement)) between 3 and 400),
  tokens jsonb not null default '{}'::jsonb check (public.nb_valid_design_tokens(tokens)),
  source text not null default 'manual' check (source in ('manual','text','image','url','feedback')),
  source_ref text not null default '' check (char_length(source_ref) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint design_preferences_scope_target check (
    (scope = 'project' and project_kind is not null and project_id is not null)
    or (scope <> 'project' and project_kind is null and project_id is null))
);
create index if not exists design_preferences_owner_idx on public.design_preferences(owner_id, scope, created_at desc);
create index if not exists design_preferences_project_idx on public.design_preferences(project_kind, project_id) where scope = 'project';
create index if not exists design_preferences_platform_idx on public.design_preferences(scope) where scope = 'platform';

drop trigger if exists design_preferences_updated on public.design_preferences;
create trigger design_preferences_updated before update on public.design_preferences
  for each row execute function public.set_updated_at();

-- Abuse limit: at most 300 preferences per owner.
create or replace function public.nb_limit_design_preferences()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.design_preferences p where p.owner_id = new.owner_id) >= 300 then
    raise exception 'Too many design preferences (limit 300). Delete some first.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists design_preferences_limit on public.design_preferences;
create trigger design_preferences_limit before insert on public.design_preferences
  for each row execute function public.nb_limit_design_preferences();

alter table public.design_preferences enable row level security;

drop policy if exists "design prefs: read own or admin platform" on public.design_preferences;
create policy "design prefs: read own or admin platform" on public.design_preferences for select to authenticated
  using ((scope <> 'platform' and owner_id = (select auth.uid())) or (scope = 'platform' and (select public.is_app_admin())));

drop policy if exists "design prefs: insert own" on public.design_preferences;
create policy "design prefs: insert own" on public.design_preferences for insert to authenticated
  with check (owner_id = (select auth.uid()) and (
    scope = 'user'
    or (scope = 'project' and public.nb_owns_design_project(project_kind, project_id))
    or (scope = 'platform' and (select public.is_app_admin()))));

drop policy if exists "design prefs: update own" on public.design_preferences;
create policy "design prefs: update own" on public.design_preferences for update to authenticated
  using ((scope <> 'platform' and owner_id = (select auth.uid())) or (scope = 'platform' and (select public.is_app_admin())))
  with check (owner_id = (select auth.uid()) and (
    scope = 'user'
    or (scope = 'project' and public.nb_owns_design_project(project_kind, project_id))
    or (scope = 'platform' and (select public.is_app_admin()))));

drop policy if exists "design prefs: delete own" on public.design_preferences;
create policy "design prefs: delete own" on public.design_preferences for delete to authenticated
  using ((scope <> 'platform' and owner_id = (select auth.uid())) or (scope = 'platform' and (select public.is_app_admin())));

revoke all on public.design_preferences from anon;
grant select, insert, update, delete on public.design_preferences to authenticated;

-- ---- learning settings (the rules the user approves) --------------------------------------------------------
-- remember_approved: what happens to the preference suggested by an approved change.
--   ask (default) = ask every time; project / user = save automatically at that scope; never = never save.
create table if not exists public.design_learning_settings (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  remember_approved text not null default 'ask' check (remember_approved in ('ask','project','user','never')),
  use_in_generation boolean not null default true,
  updated_at timestamptz not null default now()
);
drop trigger if exists design_learning_settings_updated on public.design_learning_settings;
create trigger design_learning_settings_updated before update on public.design_learning_settings
  for each row execute function public.set_updated_at();
alter table public.design_learning_settings enable row level security;
drop policy if exists "design settings: own" on public.design_learning_settings;
create policy "design settings: own" on public.design_learning_settings for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.design_learning_settings from anon;
grant select, insert, update, delete on public.design_learning_settings to authenticated;

-- ---- feedback history (change requests and the owner's decision) ---------------------------------------------
create table if not exists public.design_feedback (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_kind text check (project_kind in ('website','store')),
  project_id uuid,
  request text not null check (char_length(request) between 1 and 1000),
  intent text not null default '' check (char_length(intent) <= 400),
  plan jsonb not null default '{}'::jsonb check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 20000),
  decision text not null default 'pending' check (decision in ('pending','approved','rejected')),
  saved_preference_id uuid references public.design_preferences(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint design_feedback_target check ((project_kind is null) = (project_id is null))
);
create index if not exists design_feedback_owner_idx on public.design_feedback(owner_id, created_at desc);
alter table public.design_feedback enable row level security;
drop policy if exists "design feedback: read own" on public.design_feedback;
create policy "design feedback: read own" on public.design_feedback for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "design feedback: insert own" on public.design_feedback;
create policy "design feedback: insert own" on public.design_feedback for insert to authenticated
  with check (owner_id = (select auth.uid()) and (project_id is null or public.nb_owns_design_project(project_kind, project_id)));
drop policy if exists "design feedback: update own" on public.design_feedback;
create policy "design feedback: update own" on public.design_feedback for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (project_id is null or public.nb_owns_design_project(project_kind, project_id)));
drop policy if exists "design feedback: delete own" on public.design_feedback;
create policy "design feedback: delete own" on public.design_feedback for delete to authenticated using (owner_id = (select auth.uid()));
revoke all on public.design_feedback from anon;
grant select, insert, update, delete on public.design_feedback to authenticated;
