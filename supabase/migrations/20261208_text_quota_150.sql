-- The assistant chat now sends the signed-in user's token (so it can fall back to Cloudflare Workers AI), which
-- makes chat messages count against the daily "text" quota. Raise that quota from 60 to 150 a day.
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
  if uid is null then
    return jsonb_build_object('allowed', true, 'anonymous', true);
  end if;

  lim := case p_kind
    when 'text' then 150
    when 'research' then 15
    when 'site' then 10
    when 'image' then 30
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
