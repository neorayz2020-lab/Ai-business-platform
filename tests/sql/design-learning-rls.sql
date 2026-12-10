\set ON_ERROR_STOP 0
\pset footer off
create temp table results(test text, ok boolean);
grant all on results to authenticated, anon;
-- User A
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
insert into design_preferences(scope,category,sentiment,statement,tokens) values ('user','colors','like','אוהב צבעים כהים ויוקרתיים','{"theme":"noir"}');
insert into design_preferences(scope,project_kind,project_id,category,sentiment,statement,tokens) values ('project','website','a1111111-0000-0000-0000-000000000001','spacing','like','ריווח אוורירי ללקוח X','{"density":"airy"}');
insert into design_preferences(scope,project_kind,project_id,category,sentiment,statement) values ('project','store','5a000000-0000-0000-0000-000000000001','product_cards','like','4 מוצרים בשורה');
insert into results values ('A saves user + own project + own store prefs', (select count(*)=3 from design_preferences));
do $$ begin insert into design_preferences(scope,project_kind,project_id,category,sentiment,statement) values ('project','website','b1111111-0000-0000-0000-000000000001','colors','like','hijack B project'); insert into results values ('A blocked from B project',false); exception when others then insert into results values ('A blocked from B project',true); end $$;
do $$ begin insert into design_preferences(scope,category,sentiment,statement) values ('platform','colors','like','A tries platform'); insert into results values ('non-admin blocked from platform',false); exception when others then insert into results values ('non-admin blocked from platform',true); end $$;
do $$ begin insert into design_preferences(scope,owner_id,category,sentiment,statement) values ('user','bbbbbbbb-0000-0000-0000-000000000002','colors','like','write as B'); insert into results values ('A cannot write rows owned by B',false); exception when others then insert into results values ('A cannot write rows owned by B',true); end $$;
do $$ begin insert into design_preferences(scope,category,sentiment,statement,tokens) values ('user','colors','like','bad tokens','{"script":"alert(1)"}'); insert into results values ('unknown tokens rejected',false); exception when others then insert into results values ('unknown tokens rejected',true); end $$;
do $$ begin update design_preferences set project_id='b1111111-0000-0000-0000-000000000001' where scope='project' and project_kind='website'; insert into results values ('A cannot move pref to B project',false); exception when others then insert into results values ('A cannot move pref to B project',true); end $$;
insert into design_feedback(project_kind,project_id,request,decision) values ('website','a1111111-0000-0000-0000-000000000001','תגדיל תמונות','approved');
-- Admin C
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false);
insert into design_preferences(scope,category,sentiment,statement) values ('platform','general','dislike','בלי אימוג׳ים באתרים');
insert into results values ('admin saves platform rule', (select count(*)=1 from design_preferences where scope='platform'));
insert into results values ('admin cannot see A personal prefs', (select count(*)=0 from design_preferences where owner_id='aaaaaaaa-0000-0000-0000-000000000001'));
-- User B
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
insert into results values ('B sees none of A or platform prefs', (select count(*)=0 from design_preferences));
update design_preferences set statement='hacked by B';
delete from design_preferences;
insert into results values ('B sees no feedback of A', (select count(*)=0 from design_feedback));
insert into results values ('B cannot see A projects (ownership fn)', (select not public.nb_owns_design_project('website','a1111111-0000-0000-0000-000000000001')));
-- anon
reset role; set role anon;
do $$ begin perform 1 from design_preferences; insert into results values ('anon has no access',false); exception when others then insert into results values ('anon has no access',true); end $$;
reset role; set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
insert into results values ('A rows untouched by B update/delete', (select count(*)=3 and bool_and(statement <> 'hacked by B') from design_preferences));
reset role;
-- limit
set role authenticated; select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin for i in 1..301 loop insert into design_preferences(scope,category,sentiment,statement) values ('user','general','like','pref number '||i); end loop; insert into results values ('limit 300 per user',false); exception when others then insert into results values ('limit 300 per user', SQLERRM like 'Too many%'); end $$;
reset role;
select test, case when ok then 'PASS' else 'FAIL' end from results;
