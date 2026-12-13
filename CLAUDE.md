# CLAUDE.md — 퀴즈 대회 앱

@AGENTS.md

## 문서(먼저 읽을 것)

- 공고(기준): `docs/기말_과제_공고_261204.pdf` (12/04 보완판, 커밋 `88674cd`). 11/26판 MD는 보완 전 판
- `docs/PRD.md` 요구사항(FR-*, SEC-*) · `docs/DESIGN.md` 설계(D1~D11) · `docs/PLAN.md` 단계 · `docs/TEST-PLAN.md` 시험
- 마감 **2026-12-14 23:59 KST**. 마감 뒤 `main` 커밋·배포, Supabase 정의, Vercel 설정, 태그 `final` 변경 금지

## 스택

- Next.js 16(App Router, TypeScript). `middleware.ts`가 아니라 **`proxy.ts`**. `cacheComponents`는 꺼 둠
- Supabase(Auth, Postgres, RLS) — `@supabase/ssr`, 서버에서만 사용. 브라우저에서 Supabase를 직접 부르지 않음
- AI 초안: OpenRouter(`lib/openrouter.ts`, `server-only`)

## 반드시 지킬 것

1. **쓰기는 DB 함수(RPC)로만.** `anon`/`authenticated`에 테이블 INSERT/UPDATE/DELETE 권한·정책을 만들지 않는다
2. DB 함수는 `security definer`, `set search_path = ''`, `public.` 스키마 명시, `revoke execute ... from public` 뒤 필요한 역할에만 grant
3. 시각 판정은 DB `now()`로. 시각 입력은 오프셋이 없으면 **KST(+09:00)**로 해석(`lib/time.ts`)
4. 정답(`correct_choice`)·자료(`qz_contest_sources`)·이메일은 정답 공개 전 응답에 섞지 않는다
5. 테이블은 `qz_` 접두사, 공고 2.7.3항의 테이블·열 이름 그대로. 더한 것은 README에 적는다
6. `data-testid`는 공고 2.6절 철자 그대로. 목록 밖 이름은 붙이지 않는다. 이어 풀기 단추에 `start-attempt` 금지, 승인된 문항에 `question-approve` 금지
7. `result`의 첫 낱말은 「제출」「지각」「막힘」「실패」 중 하나
8. 키 값(`OPENROUTER_API_KEY`, Supabase secret 키, DB 비밀번호)은 코드·커밋·채팅에 두지 않는다. 앱은 secret 키를 쓰지 않는다
9. 실제 사람의 이름·학번을 문항·계정·시험 데이터에 쓰지 않는다

## 작업 방식

- 단계마다 커밋. 커밋 접두사 `feat` `fix` `db` `docs` `test` `chore`
- 「확인했다」「막았다」는 **실행한 명령과 그 출력이 있을 때만** 말한다. 실행하지 않았으면 실행하지 않았다고 말한다
- 틀린 곳을 찾으면 **고치기 전 판을 먼저 커밋**하고, 증거(명령 출력 원문 + `git log -1 --oneline`, 또는 `build-sha`가 보이는 캡처)를 `report/evidence/`에 남긴 뒤 고친다
- DB 변경은 `db/migrations/NNN_*.sql`로 남기고 Supabase MCP로 적용한다
- 명령: `npm run dev` · `npm run build` · `npm run lint`
