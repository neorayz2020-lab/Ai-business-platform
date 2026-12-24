-- Public store-order functions returned HTTP 500 for "not found / not published".
-- Map those cases to HTTP 404 (PostgREST reads the PT404 SQLSTATE as 404).
-- Surgical and logic-preserving: each function is regenerated from its own current
-- definition with only the error code replaced, guarded by the expected match count.
begin;

do $mig$
declare src text; hits int;
begin
  src := pg_get_functiondef('public.create_public_store_order(text,jsonb,jsonb,numeric,text,text)'::regprocedure);
  hits := (select count(*) from regexp_matches(src, 'errcode = ''P0002''', 'g'));
  if hits <> 2 then raise exception 'create_public_store_order: expected 2 P0002, found %', hits; end if;
  execute replace(src, 'errcode = ''P0002''', 'errcode = ''PT404''');

  src := pg_get_functiondef('public.update_owned_store_order_status(uuid,text)'::regprocedure);
  hits := (select count(*) from regexp_matches(src, 'errcode = ''P0002''', 'g'));
  if hits <> 1 then raise exception 'update_owned_store_order_status: expected 1 P0002, found %', hits; end if;
  execute replace(src, 'errcode = ''P0002''', 'errcode = ''PT404''');
end $mig$;

commit;
