-- Admins (public.app_admins) get 5x the daily AI quota, so the owner can test without hitting the customer limits.
CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_kind text, p_cost integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if exists (select 1 from public.app_admins a where a.user_id = uid) then
    lim := lim * 5;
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
$function$;
