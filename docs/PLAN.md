# 구현 계획

- 작성일: 2026-12-13
- 입력: `docs/PRD.md`(`52db762`), `docs/DESIGN.md`(`0aef440`), 공고 12/04판(`88674cd`)
- 마감: **2026-12-14(월) 23:59 KST**. 마감 뒤에는 `main` 커밋·배포, Supabase 정의 변경, Vercel 설정 변경, `final` 이동 금지

---

## 0. 원칙

1. **배포를 먼저 뚫는다.** 화면이 빈 상태라도 1단계에서 Vercel 배포와 `build-sha`·`submitter`를 확인한다. 마지막에 배포가 막히면 앱 점수 전체를 잃는다.
2. **기본 기능 → 규칙 → 허점 → 문서** 순서. 허점 점검은 기본 기능이 동작해야 인정된다(공고 3.1.1항).
3. **단계마다 커밋**하고, 단계 끝의 「확인」을 실제로 실행해 그 출력을 남긴다. 「확인했다」는 보고는 실행한 명령과 출력이 있을 때만 한다.
4. **틀린 곳을 찾으면 고치기 전 판을 먼저 커밋**하고, 증거(명령 출력 원문, `build-sha`가 보이는 캡처, `git log -1 --oneline`)를 남긴 뒤 고친다(공고 1.2절, 3.3절 5번). 증거는 `report/evidence/`에 모은다.
5. 키 값은 채팅·저장소에 두지 않는다. 사용자가 `.env.local`과 Vercel에 직접 넣는다.
6. 커밋 메시지 접두사: `feat`, `fix`, `db`, `docs`, `test`, `chore`.

### 0.1 맡는 사람

| 작업 | 사용자 | 클로드 |
|---|---|---|
| `.env.local`·Vercel 환경 변수 입력 | ● | 이름만 안내 |
| GitHub OAuth App 만들기, Supabase 공급자·URL 설정 | ● | 순서 안내 |
| Vercel 프로젝트 연결(깃허브 저장소 import) | ● | |
| 채점용 계정 5개 생성(쪽지의 비밀번호) | ● | 프로필 SQL |
| 깃허브 저장소 만들기·푸시 권한 | ● | 푸시는 요청받을 때 |
| 코드, 마이그레이션(Supabase MCP), 문서 | | ● |
| 캡처, 보고서 최종 확인, e-class 제출 | ● | 초안 |

---

## 1. 단계

시간은 목표치. 늦어지면 8장의 줄일 순서를 따른다.

### 1단계: 뼈대와 배포 (12/13 밤, ~1.5h)

- [ ] `create-next-app`(TypeScript, App Router, ESLint, `src/` 없음), `.gitignore`에 `.env*`(단 `!.env.example`)
- [ ] `.env.example`(이름만, 값 없음), `lib/supabase/server.ts`, `middleware.ts`
- [ ] `app/layout.tsx`의 Footer: `build-sha`(앞 7자리, 없으면 `local`), `submitter`(`NEXT_PUBLIC_SUBMITTER`)
- [ ] `CLAUDE.md`: 공고·PRD·DESIGN 경로, 규칙 요약(표지, KST, 쓰기는 RPC만, 키 금지, 고치기 전 커밋)
- [ ] `.claude/agents/`: `security-reviewer.md`(SEC-1~13 기준 리뷰), `testid-checker.md`(공고 2.6절 표지 대조)
- [ ] `.claude/skills/`: `rule-check/SKILL.md`(공고 2장 규칙 체크리스트로 변경분 점검)
- [ ] `.claude/commands/`: `testid.md`(2.6.11항 점검 코드로 화면 확인), `verify-sec.md`(직접 요청 시험 실행)
- [ ] (사용자) 깃허브 저장소 만들기 → 푸시 → Vercel import → 환경 변수 입력
- **확인**: `npm run build` 통과 / 배포 주소 첫 화면에서 `build-sha`가 최신 커밋 앞 7자리와 같고 `submitter`가 보임(Playwright MCP)
- **커밋**: `chore: Next.js 뼈대, Footer, CLAUDE.md, .claude 파일`

### 2단계: DB (12/13 밤, ~2h)

- [ ] `db/migrations/001_tables.sql`: DESIGN 3.1의 테이블 7개, 제약
- [ ] `002_rls_grants.sql`: RLS 활성 확인, DESIGN 4장 표대로 `GRANT SELECT`와 SELECT 정책만
- [ ] `003_functions.sql`: DESIGN 4.1의 함수 17개, `security definer`, `set search_path = ''`, `revoke execute ... from public` 후 필요한 역할에만 `grant`
- [ ] Supabase MCP로 적용(`apply_migration`)
- **확인**(Supabase MCP / SQL 출력 원문 보관)
  - `pg_tables`에서 `qz_` 테이블 7개 모두 `rowsecurity = true`
  - `information_schema.role_table_grants`에서 anon·authenticated의 권한이 SELECT만, 그것도 4장 표의 테이블만
  - `information_schema.routine_privileges`에서 anon이 실행할 수 있는 함수가 `qz_leaderboard`, `qz_contest_summary`뿐
  - Supabase advisors(security) 경고 확인
- **커밋**: `db: 테이블·RLS·권한·함수 마이그레이션`

### 3단계: 인증과 역할 (12/14 오전, ~1.5h)

- [ ] `components/LoginForm`(이메일·비밀번호·깃허브, 표지 4개), `/`와 `/login`에 배치, `logout`
- [ ] `/auth/callback`, `/onboarding`(`qz_choose_role`), 역할 없으면 리디렉션
- [ ] (사용자) GitHub OAuth App, Supabase GitHub 공급자, Site URL·Redirect URLs(DESIGN 8장)
- [ ] (사용자) 채점용 계정 5개 생성 → (클로드) `qz_profiles` 5행 SQL 삽입 → 조회 결과 원문 보관
- **확인**: 출제자1·응시자1 로그인/로그아웃(Playwright MCP, 배포 주소) / `login-github` → github.com 인증 화면 → 배포 주소 복귀(사용자 깃허브 계정으로) / 역할 재선택 RPC가 막힘
- **커밋**: `feat: 로그인(이메일·깃허브), 역할 선택`

### 4단계: 대회와 문항 (12/14 오전, ~2.5h)

- [ ] `lib/time.ts`(`parseKst`, `formatKst`) + 단위 시험(`tests/time.test.ts`)
- [ ] `/` 대회 목록(전체, 쪽 나누기 없음, `contest-link`, 출제자에게 `contest-new`)
- [ ] `/contests/new`(표지 4개) → `qz_create_contest`
- [ ] `/contests/[id]` 출제자 영역: 시각 수정, `source-text`+`source-save`, 문항 양식(표지 10개), 초안 카드(본문 글자 + `question-approve`), 승인 취소(다른 표지), 삭제
- [ ] `lib/rules.ts`(화면용 4조건 사전 검사) + 단위 시험
- [ ] `/api/ai-draft` + `lib/openrouter.ts`(server-only), 실패 시 `result` 「실패: …」와 양식 안내
- **확인**: 배포 앱에서 `2026-12-15T09:00` 입력 → 화면 09:00, DB `2026-12-15 00:00:00+00` / 4조건 위반 초안 각각 승인 막힘 / AI 키를 비운 로컬에서 「실패」 표시 / 2.6.11항 점검 코드 출력
- **커밋**: `feat: 대회 개최, 자료, 문항·승인, AI 초안` (필요하면 둘로 나눔)

### 5단계: 응시·제출·내 답안·순위표 (12/14 오후, ~3h)

- [ ] 대회 화면 응시자 영역: `start-attempt` / 이어 풀기(표지 없음) / `my-answers-link` / `leaderboard-link`
- [ ] `/contests/[id]/attempt`: 문항 전체 한 화면, `attempt-question` 안에 `answer-choice` 4개, 남은 시간 표시, `LeaveTracker`(DESIGN 6.1), `submit-answers`, `result`
- [ ] `/contests/[id]/my`: `my-answers`, `my-score`, `my-answer-row`, `my-choice`, 공개 뒤 `correct-choice`
- [ ] `/contests/[id]/leaderboard`: `leaderboard-row`, `rank`·`name`·`score`·`elapsed`(숫자만)
- [ ] 출제자 응시 목록(`leave-count`)
- **확인**(시험용 대회의 시각은 `tests/sql/`의 SQL로 옮김)
  - 응시자 3명 응시 → 제출 「제출」, 새로 고침 시 같은 순서, 두 번째 시작 불가
  - 5분 15초 뒤 재진입 → 문항 보임 → 제출 「지각」, 순위표에 없음
  - 동점 1, 1, 3 / 공개 전 `my-answer-row` 안에 정답·정오 글 없음, 공개 뒤 `correct-choice`
  - 외부인으로 첫 화면 → 대회 → 순위표
- **커밋**: `feat: 응시, 제출, 내 답안, 순위표, 이탈 기록`

### 6단계: 허점 시험과 리뷰 (12/14 오후~저녁, ~2.5h)

- [ ] `docs/TEST-PLAN.md` 작성·커밋(시험 계획 단계 문서): 기본 기능 8, 규칙 시험, SEC-1~13 직접 요청
- [ ] `tests/sec/*.sh`: publishable 키 + 채점용 계정 JWT로 REST·RPC 직접 호출(`curl`). 키·JWT는 환경 변수로만 읽음
- [ ] `security-reviewer` 서브에이전트, `rule-check` 스킬 실행 → 지적마다 **직접 실행으로 확인**한 뒤 수용/기각 기록(`report/review-log.md`)
- [ ] 뚫린 곳: 고치기 전 커밋 → 증거 보관 → 고친 커밋 → 같은 시험 재실행
- **커밋**: `test: 시험 계획과 허점 시험`, `fix: …`(사례마다)

### 7단계: 마감 정리 (12/14 저녁, ~2h, **22:30까지 코드 동결**)

- [ ] `README.md`: 앱 주소, 역할별 쓰는 법(3줄 안팎), 접근 제한 방식(**2가지 방식을 함께 씀**), 더한 테이블·열(`qz_contest_sources`, `qz_attempt_items`, 각 테이블의 추가 열), 문서 경로
- [ ] Supabase MCP로 현재 테이블·제약·정책·함수를 내보내 `db/schema.sql`
- [ ] 보고서 MCP 캡처 3종(Playwright 시험 / Supabase 권한 확인 / Supabase로 접근 설정 변경) 확보 여부 점검
- [ ] Supabase 프로젝트가 활성 상태인지 확인(일시정지 방지)
- [ ] 비밀 값 검사: `git log -p | grep -iE "sk-or-|sb_secret|service_role|eyJhbGci"` 결과 0줄
- [ ] 보고서 PDF를 `report/`에 커밋(8단계)
- [ ] `git status` 깨끗 → `git tag final` → `git push origin main --tags` → `git clone . ../제출용` → `tar -a -c -f ..\학번_저장소.zip -C ..\제출용 .` → `tar -tf ... | Select-String '.git/HEAD'` 1줄
- [ ] 배포 주소 최종 `build-sha` = `final` 커밋 앞 7자리
- **커밋**: `docs: README`, `db: schema.sql 내보내기`

### 8단계: 보고서 (6단계부터 틈틈이 작성, **`final` 태그 전에** `report/`에 PDF 커밋)

- 보고서 PDF는 `report/`에 두어야 하고 `final`은 마감 전에 붙이므로, 보고서 커밋은 7단계의 `git tag final`보다 앞서야 한다
- 내용: 공고 3.3절 1~8번(지침 형식, 단계 문서, 에이전트·스킬 활용 원칙, MCP 캡처 3종, 틀린 곳 사례별 가·나·다 증거, ER 다이어그램, 깃허브 로그인 설정 과정, 서론·본문·결론)
- 대화 기록 zip은 커밋하지 않음. 모든 작업을 마친 뒤 세션마다 내보냄

---

## 2. 시간이 모자랄 때 줄일 순서

뒤에서부터 버린다. 위쪽은 버리지 않는다.

1. 배포, Footer 표지, 로그인, 채점용 계정 — 없으면 거의 모든 항목 실패
2. 대회 개최 → 문항·승인 → 응시·제출 → 내 답안 → 순위표(기본 기능 ①~⑥)
3. DB 권한·RLS·함수 검사(허점 점검의 대부분)
4. 지각·재진입·이탈 기록·정답 공개 시각 처리(규칙 준수)
5. AI 초안(실패 처리만 확실하면 기본 기능 ⑧은 통과)
6. 승인 취소, 문항 삭제, 시각 수정 같은 부가 기능
7. 화면 꾸밈

---

## 3. DESIGN 대응

| DESIGN | 단계 |
|---|---|
| 1장 D1~D11 | 2단계(D1~D5, D7~D9), 3단계(D6, D9), 5단계(D8, D10), 4단계(D11) |
| 2장 구성, 2.1 환경 변수 | 1단계 |
| 3장 DB, 4장 권한·함수 | 2단계 |
| 5장 승인 4조건 | 2단계(DB), 4단계(화면) |
| 6장 화면, 6.1 이탈, 6.2 KST | 3~5단계 |
| 7장 AI 초안 | 4단계 |
| 8장 인증 | 3단계 |
| 9장 디렉터리 | 1단계 |
| 10장 시험 편의 | 5~6단계 |
