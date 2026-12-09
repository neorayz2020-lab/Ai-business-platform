-- Synced from the live database (migrations 20261207213042 "ad_recommendations" and 20261207213209
-- "ad_recommendations_delta"); both were applied there but never saved in GitHub. The final version of
-- nb_apply_recommendation (from the delta) is the one below.
-- Ad budget recommendations: the system suggests pause/shift/boost changes from real ad_metrics; nothing changes
-- until the owner approves in the app or on WhatsApp.
create table if not exists public.ad_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('shift','pause','boost')),
  title text not null,
  details text not null default '',
  changes jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','declined','expired')),
  decided_via text check (decided_via in ('app','whatsapp')),
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists ad_recommendations_user_idx on public.ad_recommendations (user_id, status, created_at desc);
alter table public.ad_recommendations enable row level security;
drop policy if exists "Recommendations: owner reads" on public.ad_recommendations;
create policy "Recommendations: owner reads" on public.ad_recommendations for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.ad_recommendations from anon, authenticated;
grant select on public.ad_recommendations to authenticated;

create or replace function public.nb_norm_phone(p text) returns text language sql immutable set search_path = '' as $$
  select case when d like '0%' then '972' || substr(d, 2) else d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

create or replace function public.generate_ad_recommendations() returns setof public.ad_recommendations
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  best record; worst record; r record; amount numeric;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.ad_recommendations where user_id = uid and status = 'pending' and created_at > now() - interval '1 day') then
    return query select * from public.ad_recommendations where user_id = uid and status = 'pending' order by created_at desc; return;
  end if;
  update public.ad_recommendations set status = 'expired' where user_id = uid and status = 'pending';

  create temp table if not exists nb_perf (campaign_id uuid, network text, budget numeric, spend numeric, leads int, cpl numeric) on commit drop;
  delete from nb_perf;
  insert into nb_perf
  select c.id, c.network, c.budget_monthly, coalesce(sum(m.spend), 0), coalesce(sum(m.leads), 0)::int,
         case when coalesce(sum(m.leads), 0) > 0 then coalesce(sum(m.spend), 0) / sum(m.leads) end
  from public.campaigns c
  left join public.ad_metrics m on m.user_id = uid and m.channel = c.network and m.metric_date > current_date - 30
  where c.user_id = uid and c.status in ('launched','approved')
  group by c.id, c.network, c.budget_monthly;

  select * into best from nb_perf where cpl is not null order by cpl asc limit 1;

  for r in select * from nb_perf where leads = 0 and spend >= 100 and spend >= budget * 0.25 loop
    insert into public.ad_recommendations (user_id, kind, title, details, changes) values (uid, 'pause',
      'להשהות את ' || r.network || (case when best.campaign_id is not null then ' ולהעביר את התקציב ל-' || best.network else '' end),
      'ב-' || r.network || ' הוצאו ₪' || round(r.spend) || ' ב-30 הימים האחרונים בלי אף פנייה.' ||
        (case when best.campaign_id is not null then ' ב-' || best.network || ' כל פנייה עולה בערך ₪' || round(best.cpl) || '.' else '' end),
      jsonb_build_array(jsonb_build_object('campaign_id', r.campaign_id, 'network', r.network, 'budget_from', r.budget, 'budget_to', 0, 'status_to', 'paused'))
      || case when best.campaign_id is not null then jsonb_build_array(jsonb_build_object('campaign_id', best.campaign_id, 'network', best.network, 'budget_from', best.budget, 'budget_to', best.budget + r.budget)) else '[]'::jsonb end);
  end loop;

  select * into worst from nb_perf where cpl is not null and campaign_id <> coalesce(best.campaign_id, gen_random_uuid()) order by cpl desc limit 1;
  if best.campaign_id is not null and worst.campaign_id is not null and worst.cpl > best.cpl * 1.5 and worst.budget > 0 then
    amount := round(worst.budget * 0.25);
    insert into public.ad_recommendations (user_id, kind, title, details, changes) values (uid, 'shift',
      'להעביר ₪' || amount || ' בחודש מ-' || worst.network || ' ל-' || best.network,
      'פנייה ב-' || best.network || ' עולה בערך ₪' || round(best.cpl) || ', וב-' || worst.network || ' בערך ₪' || round(worst.cpl) || '. אותו תקציב יביא יותר פניות.',
      jsonb_build_array(
        jsonb_build_object('campaign_id', worst.campaign_id, 'network', worst.network, 'budget_from', worst.budget, 'budget_to', worst.budget - amount),
        jsonb_build_object('campaign_id', best.campaign_id, 'network', best.network, 'budget_from', best.budget, 'budget_to', best.budget + amount)));
  elsif best.campaign_id is not null and worst.campaign_id is null and best.leads >= 5 and not exists (select 1 from public.ad_recommendations where user_id = uid and created_at > now() - interval '1 day') then
    amount := round(best.budget * 0.2);
    insert into public.ad_recommendations (user_id, kind, title, details, changes) values (uid, 'boost',
      'להגדיל את ' || best.network || ' ב-₪' || amount || ' בחודש',
      best.network || ' הביא ' || best.leads || ' פניות בכ-₪' || round(best.cpl) || ' לפנייה. שווה לתת לו עוד תקציב.',
      jsonb_build_array(jsonb_build_object('campaign_id', best.campaign_id, 'network', best.network, 'budget_from', best.budget, 'budget_to', best.budget + amount)));
  end if;

  return query select * from public.ad_recommendations where user_id = uid and status = 'pending' order by created_at desc;
end $$;

create or replace function public.nb_apply_recommendation(p_user uuid, p_id uuid, p_approve boolean, p_via text) returns public.ad_recommendations
language plpgsql security definer set search_path = '' as $$
declare rec public.ad_recommendations; ch jsonb;
begin
  select * into rec from public.ad_recommendations where id = p_id and user_id = p_user and status = 'pending' for update;
  if not found then return null; end if;
  if p_approve then
    for ch in select * from jsonb_array_elements(rec.changes) loop
      update public.campaigns set budget_monthly = case when ch->>'status_to' = 'paused' then 0 else greatest(0, budget_monthly + (ch->>'budget_to')::numeric - (ch->>'budget_from')::numeric) end,
        status = coalesce(ch->>'status_to', status), updated_at = now()
      where id = (ch->>'campaign_id')::uuid and user_id = p_user;
    end loop;
  end if;
  update public.ad_recommendations set status = case when p_approve then 'approved' else 'declined' end, decided_via = p_via, decided_at = now()
  where id = p_id returning * into rec;
  return rec;
end $$;

create or replace function public.decide_ad_recommendation(p_id uuid, p_approve boolean) returns public.ad_recommendations
language sql security definer set search_path = '' as $$
  select public.nb_apply_recommendation(auth.uid(), p_id, p_approve, 'app')
$$;

create or replace function public.whatsapp_decide(p_phone text, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; rid uuid; rec public.ad_recommendations;
begin
  select user_id into uid from public.business_profiles
  where public.nb_norm_phone(whatsapp_phone) = public.nb_norm_phone(p_phone) and public.nb_norm_phone(p_phone) <> '' limit 1;
  if uid is null then return jsonb_build_object('result', 'unknown_phone'); end if;
  select id into rid from public.ad_recommendations where user_id = uid and status = 'pending' order by created_at desc limit 1;
  if rid is null then return jsonb_build_object('result', 'nothing_pending'); end if;
  rec := public.nb_apply_recommendation(uid, rid, p_approve, 'whatsapp');
  return jsonb_build_object('result', rec.status, 'title', rec.title);
end $$;

revoke all on function public.generate_ad_recommendations() from public, anon;
revoke all on function public.nb_apply_recommendation(uuid, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.decide_ad_recommendation(uuid, boolean) from public, anon;
revoke all on function public.whatsapp_decide(text, boolean) from public, anon, authenticated;
grant execute on function public.generate_ad_recommendations() to authenticated;
grant execute on function public.decide_ad_recommendation(uuid, boolean) to authenticated;
grant execute on function public.whatsapp_decide(text, boolean) to service_role;
grant execute on function public.nb_apply_recommendation(uuid, uuid, boolean, text) to service_role;
