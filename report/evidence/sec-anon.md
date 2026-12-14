# 비로그인(anon) 직접 요청 시험 — 2026-12-14 21:50 KST, git ffe80ba docs: README, 시험 계획(TEST-PLAN.md), 채점용 계정 역할 SQL

## SEC-1 anon이 qz_questions.correct_choice 읽기
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_questions TO anon;","message":"permission denied for table qz_questions"}
HTTP 401

## SEC-1 anon이 qz_contest_sources 읽기
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_contest_sources TO anon;","message":"permission denied for table qz_contest_sources"}
HTTP 401

## SEC-2 anon이 qz_attempts / qz_responses 읽기
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_attempts TO anon;","message":"permission denied for table qz_attempts"}
HTTP 401
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_responses TO anon;","message":"permission denied for table qz_responses"}
HTTP 401

## SEC-3 anon이 qz_attempts에 쓰기(POST)
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT INSERT ON public.qz_attempts TO anon;","message":"permission denied for table qz_attempts"}
HTTP 401

## SEC-4 anon이 qz_profiles 읽기
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_profiles TO anon;","message":"permission denied for table qz_profiles"}
HTTP 401

## SEC-5 anon이 rpc/qz_create_contest
{"code":"42501","details":null,"hint":null,"message":"permission denied for function qz_create_contest"}
HTTP 401

## SEC-9 anon이 rpc/qz_start_attempt
{"code":"42501","details":null,"hint":null,"message":"permission denied for function qz_start_attempt"}
HTTP 401

## SEC-11 anon이 rpc/qz_contest_summary (이메일 없어야 함)
[]
HTTP 200

## 도우미 함수 anon 실행(qz__uid)
{"code":"42501","details":null,"hint":null,"message":"permission denied for function qz__uid"}
HTTP 401

## SEC-13 비로그인 POST /api/ai-draft
{"result":"막힘: 로그인이 필요합니다"}
HTTP 401
