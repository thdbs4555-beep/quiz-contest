-- 2단계 확인 (PLAN 2단계 「확인」). SQL Editor에서 한 덩어리씩 실행하고 결과를 캡처해 report/evidence/에 남긴다.
-- 기대값은 각 덩어리 위에 적었다.

-- [1] qz_ 테이블 7개가 모두 rowsecurity = true
select tablename, rowsecurity
  from pg_tables
 where schemaname = 'public' and tablename like 'qz\_%'
 order by tablename;

-- [2] anon·authenticated의 테이블 권한은 SELECT만.
--     anon: qz_contests / authenticated: qz_contests, qz_profiles, qz_contest_sources, qz_questions, qz_attempts, qz_responses
--     (qz_attempt_items는 행이 없어야 함)
select grantee, table_name, string_agg(privilege_type, ',' order by privilege_type) as privileges
  from information_schema.role_table_grants
 where table_schema = 'public' and table_name like 'qz\_%'
   and grantee in ('anon', 'authenticated', 'PUBLIC')
 group by grantee, table_name
 order by grantee, table_name;

-- [3] 쓰기 정책 없음: cmd가 모두 SELECT
select tablename, policyname, cmd, roles
  from pg_policies
 where schemaname = 'public' and tablename like 'qz\_%'
 order by tablename, policyname;

-- [4] 함수 실행 권한: anon은 qz_contest_summary, qz_leaderboard뿐. qz__ 도우미는 anon·authenticated 모두 false
select p.proname,
       has_function_privilege('anon', p.oid, 'execute')          as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       p.prosecdef                                               as security_definer,
       p.proconfig                                               as config
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like 'qz\_%'
 order by p.proname;

-- [5] 보안 경고는 대시보드 Advisors → Security Advisor에서 확인해 캡처한다.
