# 퀴즈 대회

출제자가 대회를 열고 자료에 근거한 사지선다 문항을 만들어 승인하면, 응시자가 정해진 시간 안에 한 번 응시하는 웹 앱입니다.

- **앱 주소**: https://quiz-contest-eta.vercel.app
- 스택: Next.js 16(App Router) · Supabase(Auth, Postgres, RLS) · Vercel · OpenRouter(AI 초안)

## 쓰는 법

**출제자**
1. 로그인(깃허브 또는 이메일) → 처음이면 역할을 「출제자」로 고릅니다(바꿀 수 없음). 첫 화면의 「새 대회 열기」에서 이름과 시작·종료 시각(한국 시각)을 넣어 대회를 엽니다.
2. 대회 화면에서 대회 자료를 저장하고, 「AI 초안 받기」나 문항 양식으로 문항 초안을 만듭니다. 근거 문장은 자료에 그대로 있어야 하고, 「가장」「최초」 같은 말이 있으면 판단 기준이 필요합니다.
3. 초안을 확인해 「승인」합니다(응시하려면 승인 문항 5~20개). 대회가 시작되면 문항·자료·시각을 바꿀 수 없고, 응시 목록에서 응시자별 이탈 횟수를 봅니다.

**응시자**
1. 로그인 → 처음이면 역할을 「응시자」로 고릅니다. 첫 화면 목록에서 진행 중인 대회를 엽니다.
2. 「응시 시작」을 누르면 모든 문항이 한 화면에 나옵니다(문항·선택지 순서는 응시자마다 섞임). 제한 시간은 시작부터 5분이며, 새로 고침하면 같은 응시를 이어 풉니다. 응시 화면을 벗어난 횟수는 출제자에게 보입니다.
3. 「답안 제출」 뒤 「내 답안」에서 점수와 내 답을 봅니다. 정답은 종료 5분 뒤에 공개되고, 순위표는 누구나 볼 수 있습니다.

**비로그인**: 첫 화면에서 대회 목록과 순위표를 볼 수 있습니다.

## 접근 제한 방식: 2가지 방식을 함께 씀

- **강의 8장 방식(RLS·DB 권한)**: 모든 `qz_` 테이블에 RLS를 켜고, `anon`·`authenticated`에는 SELECT 권한과 SELECT 정책만 줍니다. INSERT/UPDATE/DELETE 권한·정책은 없습니다. 정답(`correct_choice`)이 든 `qz_questions`와 자료 `qz_contest_sources`는 그 대회 출제자만 읽습니다.
- **강의 7장 방식(서버가 골라 보냄)**: 모든 쓰기와 응시자·공개 화면의 읽기는 `security definer` DB 함수(`qz_*`, `set search_path = ''`)를 거칩니다. 함수가 `auth.uid()`와 DB `now()`로 역할·소유·시각을 판정하고 필요한 열만 돌려줍니다(예: 응시 문항에 정답 없음, 정답은 공개 시각 뒤에만). 함수 실행 권한은 `revoke ... from public` 뒤 필요한 역할에만 줍니다(`anon`은 `qz_contest_summary`, `qz_leaderboard`만).
- 앱 서버는 secret 키를 쓰지 않고 로그인한 사용자의 JWT로 DB를 부릅니다. 브라우저는 Supabase를 직접 부르지 않습니다.

## DB 구조(공고 2.7.3항에서 바꾸거나 더한 것)

공고의 테이블·열 이름은 그대로 두고 아래를 더했습니다. 정의는 `db/migrations/`와 `db/schema.sql`에 있습니다.

| 테이블 | 더한 것 |
|---|---|
| `qz_contest_sources` (새 테이블) | 대회 자료 `contest_id`, `source_text`, `updated_at`. 출제자만 읽음(응시자에게 근거가 새지 않게 분리) |
| `qz_attempt_items` (새 테이블) | 응시별로 섞은 순서 `attempt_id`, `question_id`, `position`, `choice_order`. 권한 없음(함수로만) |
| `qz_questions` | `criterion`(판단 기준), `evidence`(근거 문장), `evidence_source`(근거 출처), `origin`(`manual`/`ai`), `created_at` |
| `qz_attempts` | `is_late`(지각 제출), `leave_count`(화면 이탈 횟수) |
| `qz_contests` | `created_at` |
| `qz_profiles` | `created_at` |
| `qz_responses` | `choice`는 섞기 전 원래 선택지 번호(1~4, 고르지 않으면 null) |

## 문서

- PRD `docs/PRD.md` · 설계 `docs/DESIGN.md` · 구현 계획 `docs/PLAN.md` · 시험 계획 `docs/TEST-PLAN.md`
- 서브에이전트 `.claude/agents/` · 스킬 `.claude/skills/` · 커스텀 명령어 `.claude/commands/`
- DB 마이그레이션 `db/migrations/` · 확인 SQL `db/checks/` · 채점용 계정 역할 `db/seed/grading_profiles.sql`
- 시험 증거 `report/evidence/`

## 로컬 실행

`.env.example`의 이름대로 `.env.local`에 값을 넣고 `npm install` → `npm run dev`.
