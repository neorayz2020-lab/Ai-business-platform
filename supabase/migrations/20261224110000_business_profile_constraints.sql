-- Brings databases built from this repository in line with the live one, which already has these rules.
-- On the live database this changes nothing.
begin;
update public.business_profiles set communication_style = 'friendly' where communication_style not in ('friendly','premium','professional','direct','casual');
update public.business_profiles set preferred_language = 'auto' where preferred_language not in ('auto','he','en');
alter table public.business_profiles alter column communication_style set default 'friendly', alter column preferred_language set default 'auto';
alter table public.business_profiles drop constraint if exists business_profiles_communication_style_check, drop constraint if exists business_profiles_preferred_language_check;
alter table public.business_profiles
 add constraint business_profiles_communication_style_check check (communication_style in ('friendly','premium','professional','direct','casual')),
 add constraint business_profiles_preferred_language_check check (preferred_language in ('auto','he','en'));
commit;
