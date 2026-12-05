-- Durable daily AI quota per signed-in user.
-- Edge Functions call public.consume_ai_quota() with the caller's own session token, so auth.uid() is the caller.
-- The limits live here, on the server: a user cannot raise them, and calling the function directly only uses up
-- their own allowance. Counters reset every day (UTC). Safe to run more than once.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default ((now() at time zone 'utc')::date),
  kind text not null check (kind in ('text', 'research', 'site', 'image')),
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day, kind)
);

alter table public.ai_usage enable row level security;

drop policy if exists "AI usage: owners read own" on public.ai_usage;
create policy "AI usage: owners read own" on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- Rows are written only through consume_ai_quota (security definer), never directly from the browser.
revoke all on public.ai_usage from anon;
revoke insert, update, delete, truncate, trigger, references on public.ai_usage from authenticated;
grant select on public.ai_usage to authenticated;

create or replace function public.consume_ai_quota(p_kind text, p_cost integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  lim integer;
  cost integer := greatest(1, least(coalesce(p_cost, 1), 5));
  new_count integer;
begin
  -- Anonymous visitors (public website chat) are limited per IP inside the Edge Function instead.
  if uid is null then
    return jsonb_build_object('allowed', true, 'anonymous', true);
  end if;

  lim := case p_kind
    when 'text' then 60      -- assistant, agents, marketing copy
    when 'research' then 15  -- web-grounded research (ad strategist, trends)
    when 'site' then 10      -- full AI website generations
    when 'image' then 30     -- generated images (a website uses up to 3)
    else null
  end;
  if lim is null then
    raise exception 'unknown quota kind %', p_kind using errcode = '22023';
  end if;

  insert into public.ai_usage as u (user_id, day, kind, count)
  values (uid, today, p_kind, cost)
  on conflict (user_id, day, kind) do update
    set count = u.count + excluded.count
    where u.count + excluded.count <= lim
  returning u.count into new_count;

  if new_count is null or new_count > lim then
    select u.count into new_count from public.ai_usage u where u.user_id = uid and u.day = today and u.kind = p_kind;
    return jsonb_build_object('allowed', false, 'used', coalesce(new_count, 0), 'quota', lim);
  end if;
  return jsonb_build_object('allowed', true, 'used', new_count, 'quota', lim);
end;
$$;

revoke all on function public.consume_ai_quota(text, integer) from public, anon;
grant execute on function public.consume_ai_quota(text, integer) to authenticated;
