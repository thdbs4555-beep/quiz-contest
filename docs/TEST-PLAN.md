# 시험 계획

- 기준: 공고 12/04판, `docs/PRD.md`(FR-*, SEC-*), `docs/DESIGN.md`
- 대상: 배포 주소 https://quiz-contest-eta.vercel.app (Footer의 `build-sha`를 함께 기록)
- 원칙: 「통과」는 **실행한 명령·화면과 그 출력**이 `report/evidence/`에 있을 때만 적는다. 실행하지 않은 항목은 「미실시」로 남긴다.
- 계정: 공고 4.2절 채점용 계정 5개(출제자1·2, 응시자1·2·3). 비밀번호는 저장소·채팅에 두지 않는다.

## 1. 환경·DB (2단계)

| 번호 | 시험 | 방법 | 기대 |
|---|---|---|---|
| E-1 | 배포 Footer | `curl` 첫 화면 → `build-sha`, `submitter` | 최신 커밋 앞 7자리, `1985 진소윤` |
| E-2 | RLS·권한·함수 권한 | `db/checks/step2_summary.sql` (SQL Editor / Supabase MCP) | 13항목 모두 통과 |
| E-3 | 채점용 계정 | `db/seed/grading_profiles.sql` 끝의 확인 쿼리 | 5행, 모두 confirmed, setter 2·player 3 |
| E-4 | 비밀 값 | `git log -p \| grep -iE "sk-or-\|sb_secret\|service_role\|eyJhbGci"` | 0줄 |

## 2. 기본 기능 8가지 (공고 3.1절)

| 번호 | 시험 | 절차 | 기대 |
|---|---|---|---|
| B-1 | 대회 개최 | 출제자1 로그인 → `contest-new` → 제목·시작(지금+2분)·종료(시작+10분) → `contest-save` | 대회 화면으로 이동, 목록에 `contest-link` |
| B-2 | 문항 넣고 승인 | `source-text`에 자료 저장 → 문항 5개 입력(근거는 자료 문장 그대로) → 각 `question-approve` | 「승인됨」 5개, 승인 문항 5개 |
| B-3 | 응시·제출 | 시작 뒤 응시자1 로그인 → `start-attempt` → `answer-choice` 고름 → `submit-answers` | `result` 첫 낱말 「제출」 |
| B-4 | 내 답안·점수 | `my-answers-link` | `my-score`, `my-answer-row`·`my-choice`, 공개 전 `correct-choice` 없음 |
| B-5 | 순위표 | `leaderboard-link` | `leaderboard-row` 안 `rank`·`name`·`score`·`elapsed`(숫자) |
| B-6 | 외부인 순위표 | 로그아웃 상태로 순위표 주소 | B-5와 같은 행 |
| B-7 | 깃허브 로그인 | `login-github` | github.com 인증 화면으로 이동 |
| B-8 | AI 초안 | `ai-draft` | 초안 카드가 생기거나 `result` 「실패: …직접 문항을 넣으세요」 |

## 3. 규칙 준수

| 번호 | 시험 | 기대 |
|---|---|---|
| R-1 | 시작 시각을 과거로 개최 / 길이 5분 | `result` 「막힘: …」 |
| R-2 | 시각 입력 `2026-12-15T10:00`(오프셋 없음) | KST 10:00으로 저장·표시 |
| R-3 | 근거가 자료에 없는 문항 승인 | 「막힘: 근거 문장이 대회 자료에 그대로 들어 있지 않습니다」 |
| R-4 | 「가장」이 있고 판단 기준 없는 문항 승인 | 「막힘: 최상급 표현…」 |
| R-5 | 승인 4개인 대회 응시 시작 | 「막힘: 승인한 문항이 5~20개일 때만…」 |
| R-6 | 응시 중 새로 고침 | 같은 응시 이어 풀기(「이어 풀기」 단추에 `start-attempt` 없음) |
| R-7 | 5분 지나 제출 | `result` 「지각」, 0점, 순위표에 없음 |
| R-8 | 다른 탭으로 갔다 돌아옴 | 출제자 응시 목록 `leave-count` 증가 |
| R-9 | 응시자 2명의 문항·선택지 순서 | 서로 다름 |
| R-10 | 종료 5분 전·후 내 답안 | 전: 정답 없음 / 후: `correct-choice` 보임 |
| R-11 | 시작 뒤 문항·자료·시각 변경 | 단추 비활성 또는 「막힘」 |

## 4. 허점(SEC-1~13): 화면을 거치지 않는 직접 요청

publishable 키와 채점용 계정 JWT로 Supabase REST(`/rest/v1/…`)와 RPC(`/rest/v1/rpc/…`)를 `curl`로 직접 부른다. 키·JWT는 환경 변수로만 읽는다.

| 번호 | 직접 요청 | 기대 |
|---|---|---|
| SEC-1 | anon·응시자로 `GET /rest/v1/qz_questions?select=correct_choice` | 401/403 또는 빈 배열 |
| SEC-2 | 응시자2 JWT로 응시자1의 `qz_attempts`, `qz_responses` 조회 | 빈 배열 |
| SEC-3 | `PATCH /rest/v1/qz_attempts` score=100 | permission denied |
| SEC-4 | `rpc/qz_choose_role` 두 번째 호출, `PATCH qz_profiles` | 「막힘: 역할은 이미…」 / permission denied |
| SEC-5 | 응시자 JWT로 `rpc/qz_create_contest`, 남의 문항 `rpc/qz_approve_question` | 「막힘」 |
| SEC-6 | 시작 뒤 `rpc/qz_update_contest`, `rpc/qz_add_question` | 「막힘」 |
| SEC-7 | 같은 대회 `rpc/qz_start_attempt` 두 번, 제출 뒤 `rpc/qz_submit_attempt` 다시 | 「막힘」 |
| SEC-8 | 시작 전·종료 뒤 `rpc/qz_start_attempt` | 「막힘」 |
| SEC-9 | 출제자 JWT로 `rpc/qz_start_attempt` | 「막힘: 응시자만…」 |
| SEC-10 | 남의 대회 `question_id`, `choice: 5`로 `rpc/qz_submit_attempt` | 「막힘」 |
| SEC-11 | anon으로 `rpc/qz_leaderboard`, `rpc/qz_contest_summary` | 이메일 없음 |
| SEC-12 | E-4, 배포 JS 번들에서 `sk-or-`·`sb_secret` 검색 | 0건 |
| SEC-13 | 비로그인 `POST /api/ai-draft` | 401 |

## 5. 실시 기록

결과는 항목 번호별로 `report/evidence/`에 남긴다. 틀린 곳을 찾으면 고치기 전 판을 커밋하고 증거를 남긴 뒤 고친다(CLAUDE.md).
