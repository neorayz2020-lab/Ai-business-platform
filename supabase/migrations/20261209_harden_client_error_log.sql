-- Hardens log_client_error(), which anonymous visitors can call (so errors on the sign-in screen are still reported).
-- Before: one shared limit of 300 rows/minute for everyone and no cap on table size, so a script could fill the
-- database (free plan: 500 MB) and crowd out real error reports.
-- After:
--   * anonymous callers: at most 20 rows/minute in total (signed-in users keep their own, larger share)
--   * signed-in user: at most 30 rows/minute per user
--   * whole table: at most 20,000 rows; above that new reports are dropped until the 30-day clean-up frees space
--   * clean-up of rows older than 30 days runs at most once a minute instead of on every call
-- Same signature and grants, so error-monitor.js needs no change.
create or replace function public.log_client_error(p_kind text, p_message text, p_source text default null, p_page text default null, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if (select count(*) from public.client_errors where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  if uid is null then
    if (select count(*) from public.client_errors where user_id is null and created_at > now() - interval '1 minute') >= 20 then
      return;
    end if;
  elsif (select count(*) from public.client_errors where user_id = uid and created_at > now() - interval '1 minute') >= 30 then
    return;
  end if;
  if (select count(*) from public.client_errors) >= 20000 then
    return;
  end if;

  insert into public.client_errors (user_id, kind, message, source, page, user_agent)
  values (
    uid,
    left(coalesce(nullif(p_kind, ''), 'error'), 20),
    left(coalesce(p_message, ''), 600),
    left(p_source, 300),
    left(p_page, 300),
    left(p_user_agent, 200)
  );

  if not exists (select 1 from public.client_errors where created_at > now() - interval '1 minute' and created_at < now() - interval '1 second') then
    delete from public.client_errors where created_at < now() - interval '30 days';
  end if;
end;
$$;

create index if not exists client_errors_user_created_idx on public.client_errors (user_id, created_at desc);

revoke all on function public.log_client_error(text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text) to anon, authenticated;
