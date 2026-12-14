-- 2단계 확인 요약: 한 번 실행해 항목별 실제값·기대값·통과 여부를 한 표로 본다.
-- 자세한 행은 step2_verify.sql로 본다.
with
t as (
  select tablename, rowsecurity from pg_tables
   where schemaname = 'public' and tablename like 'qz\_%'
),
g as (
  select grantee, table_name, privilege_type from information_schema.role_table_grants
   where table_schema = 'public' and table_name like 'qz\_%'
     and grantee in ('anon', 'authenticated', 'PUBLIC')
),
f as (
  select p.proname,
         has_function_privilege('anon', p.oid, 'execute')          as anon,
         has_function_privilege('authenticated', p.oid, 'execute') as auth,
         p.prosecdef as secdef,
         coalesce(array_to_string(p.proconfig, ','), '') as cfg
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname like 'qz\_%'
),
r(no, item, actual, expected) as (
  values
  (1, 'qz_ 테이블 수',
      (select count(*)::text from t), '7'),
  (2, 'RLS 꺼진 테이블',
      coalesce((select string_agg(tablename, ',') from t where not rowsecurity), '(없음)'), '(없음)'),
  (3, 'SELECT 아닌 테이블 권한',
      coalesce((select string_agg(grantee || ':' || table_name || ':' || privilege_type, ',') from g where privilege_type <> 'SELECT'), '(없음)'), '(없음)'),
  (4, 'anon이 SELECT할 수 있는 테이블',
      coalesce((select string_agg(table_name, ',' order by table_name) from g where grantee = 'anon'), '(없음)'), 'qz_contests'),
  (5, 'authenticated가 SELECT할 수 있는 테이블',
      coalesce((select string_agg(table_name, ',' order by table_name) from g where grantee = 'authenticated'), '(없음)'),
      'qz_attempts,qz_contest_sources,qz_contests,qz_profiles,qz_questions,qz_responses'),
  (6, 'PUBLIC 테이블 권한',
      coalesce((select string_agg(table_name, ',') from g where grantee = 'PUBLIC'), '(없음)'), '(없음)'),
  (7, 'SELECT 아닌 정책',
      coalesce((select string_agg(tablename || ':' || policyname || ':' || cmd, ',') from pg_policies
                 where schemaname = 'public' and tablename like 'qz\_%' and cmd <> 'SELECT'), '(없음)'), '(없음)'),
  (8, 'qz_ 함수 수',
      (select count(*)::text from f), '23'),
  (9, 'anon이 실행할 수 있는 함수',
      coalesce((select string_agg(proname, ',' order by proname) from f where anon), '(없음)'), 'qz_contest_summary,qz_leaderboard'),
  (10, 'authenticated가 실행할 수 있는 qz__ 도우미',
      coalesce((select string_agg(proname, ',') from f where auth and proname like 'qz\_\_%'), '(없음)'), '(없음)'),
  (11, 'authenticated가 실행 못 하는 공개 함수',
      coalesce((select string_agg(proname, ',') from f where not auth and proname not like 'qz\_\_%'), '(없음)'), '(없음)'),
  (12, 'security definer 아닌 공개 함수(qz__ 순수 도우미 4개는 invoker라 제외)',
      coalesce((select string_agg(proname, ',') from f where not secdef and proname not like 'qz\_\_%'), '(없음)'), '(없음)'),
  (13, 'search_path="" 아닌 함수',
      coalesce((select string_agg(proname, ',') from f where cfg not like '%search_path=""%'), '(없음)'), '(없음)')
)
select no, item, actual, expected, case when actual = expected then '통과' else '확인 필요' end as result
  from r order by no;
