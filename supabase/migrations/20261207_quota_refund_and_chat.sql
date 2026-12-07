-- 1) Give back AI quota when a generation fails (so a failed image/site does not use up the daily allowance).
--    Only the server (service_role, inside Edge Functions) may call it: a signed-in user calling it directly
--    could otherwise refill their own quota. Safe to run more than once.
create or replace function public.refund_ai_quota(p_user_id uuid, p_kind text, p_cost integer default 1)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ai_usage
     set count = greatest(0, count - greatest(1, least(coalesce(p_cost, 1), 5)))
   where user_id = p_user_id
     and day = (now() at time zone 'utc')::date
     and kind = p_kind;
end;
$$;
revoke all on function public.refund_ai_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.refund_ai_quota(uuid, text, integer) to service_role;

-- 2) Saved conversations with the NovaBuild assistant, so the chat survives a refresh or a new device.
create table if not exists public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array' and pg_column_size(messages) < 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assistant_conversations_user_updated on public.assistant_conversations (user_id, updated_at desc);
alter table public.assistant_conversations enable row level security;

drop policy if exists "Conversations: owners manage own" on public.assistant_conversations;
create policy "Conversations: owners manage own" on public.assistant_conversations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.assistant_conversations from anon;
grant select, insert, update, delete on public.assistant_conversations to authenticated;
