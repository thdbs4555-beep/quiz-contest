---
description: PRD 4장 SEC 항목을 화면 없이 직접 요청(curl·SQL)으로 시험하고 출력 원문을 남긴다
argument-hint: "[SEC 번호들, 예: 1 3 7 — 비우면 전부]"
---

1. 대상 항목: `$ARGUMENTS`(비면 SEC-1~13). 시험 절차는 `docs/TEST-PLAN.md`의 해당 항목을 따른다.
2. 키와 토큰은 환경 변수로만 쓴다: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, 계정별 JWT는 사용자가 셸에 넣어 둔 변수. 값을 출력하거나 파일에 쓰지 않는다. 없으면 사용자에게 셸에 넣어 달라고 하고 멈춘다.
3. 시험마다 실행 직전에 `git log -1 --oneline`을 출력하고, 명령과 응답 원문을 그대로 보인다(키·토큰은 `$VAR` 형태로만 보이게).
4. 판정: 막힘(권한 오류/빈 결과/「막힘」 예외) 또는 뚫림. 뚫리면 **고치지 말고** 먼저 사용자에게 알리고, 고치기 전 판이 커밋돼 있는지 확인한다(CLAUDE.md 작업 방식).
5. 결과를 `report/evidence/sec-<날짜시각>.md`에 원문 그대로 저장한다.
