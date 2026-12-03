-- Tighten table privileges (defense in depth; RLS already protects the rows).
-- 1) Visitors who are not signed in (anon) get nothing on tables that are only for signed-in owners.
-- 2) No browser role may TRUNCATE, add TRIGGERs or REFERENCES (RLS does not apply to TRUNCATE).
-- Safe to run more than once. published_sites keeps its column-level SELECT for anon (public sites).
revoke all on public.billing_subscriptions, public.social_connections, public.social_publish_log from anon;
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
