# 설계: 공정한 온라인 퀴즈 대회 웹 앱

- 작성일: 2026-12-13
- 입력: `docs/PRD.md`(커밋 `52db762`), 공고 12/04판(커밋 `88674cd`)
- 이 문서는 **어떻게** 만들지 정함. 요구사항 ID(FR-*, SEC-*)는 PRD를 따름

---

## 1. 핵심 결정

| # | 결정 | 까닭 |
|---|---|---|
| D1 | 접근 제한은 **두 방식을 함께** 씀(강의 7장 + 8장) | 브라우저가 publishable 키로 Supabase REST를 직접 불러도 막혀야 함(SEC-1~11). 서버 코드만 믿으면 직접 호출에 뚫리고, RLS만 쓰면 「시각·조건」 규칙을 정책식으로 표현하기 어려움 |
| D2 | **쓰기는 모두 DB 함수(RPC)로만**. `anon`·`authenticated`에게 테이블 `INSERT/UPDATE/DELETE` 권한을 주지 않음 | 규칙 검사(시각, 소유, 승인 4조건, 1회 응시, 점수 계산)를 한곳에 모으고, 클라이언트가 점수·시각 열을 쓸 길을 없앰(SEC-3) |
| D3 | 읽기: 본인·소유자 범위는 **RLS 정책 + 열 단위가 아닌 테이블 분리**, 남의 정보가 섞이는 읽기(순위표, 응시 목록, 응시 문항, 내 답안의 정답)는 **SECURITY DEFINER 함수**가 필요한 열만 돌려줌 | 정답(`correct_choice`)·자료·이메일이 응답에 섞이지 않게 함(SEC-1, SEC-11) |
| D4 | 함수는 모두 `security definer`, `set search_path = ''`, 본문에서 스키마를 `public.`으로 적음. `PUBLIC`의 EXECUTE를 **회수**한 뒤 필요한 역할에만 `GRANT` | Postgres는 새 함수에 `PUBLIC` 실행 권한을 기본으로 줌. 회수하지 않으면 외부인이 출제자 함수를 부를 수 있음 |
| D5 | 시각 판정은 모두 DB의 `now()` | 서버 시각 기준(FR-T7). Next.js 서버의 시계도 쓰지 않음 |
| D6 | 앱은 Supabase **secret 키를 쓰지 않음**. 서버도 로그인한 사용자의 JWT로 RPC를 부름 | secret 키가 새어 나갈 곳 자체를 없앰(SEC-12). 함수가 `auth.uid()`로 사용자를 판별 |
| D7 | 자료(`source_text`)는 `qz_contests`가 아닌 별도 테이블 `qz_contest_sources`에 둠 | 대회 목록은 외부인에게 공개되는데, 자료에는 근거 문장 = 정답 단서가 들어 있음 |
| D8 | 응시를 시작할 때 섞은 순서를 `qz_attempt_items`에 저장 | 새로 고침·재진입에도 같은 순서(FR-T3, FR-T5). 응답은 섞기 전 번호로 저장(공고 2.7.3항) |
| D9 | 역할은 첫 로그인 뒤 `/onboarding`에서 고름. 함수가 **행이 없을 때만** 만들고, 이후 바꾸는 함수는 없음 | FR-A5, SEC-4 |
| D10 | 출제자는 어떤 대회에도 응시할 수 없음(`role = 'player'`만 응시) | PRD 2장 |
| D11 | 최상급 표현은 본문과 선택지 4개 모두에서 검사 | 선택지에 「가장 큰」이 있어도 판단 기준이 필요함. 더 엄격한 쪽이 채점에서 안전 |

---

## 2. 시스템 구성

```
브라우저 ──(쿠키 세션)──> Next.js (Vercel, App Router)
                          ├─ Server Components: 읽기 (RLS 테이블 SELECT / 읽기 RPC)
                          ├─ Server Actions: 쓰기 (쓰기 RPC)
                          └─ Route /api/ai-draft: OpenRouter 호출 → 초안 저장 RPC
                                   │  publishable 키 + 사용자 JWT
                                   ▼
                          Supabase (서울)  Auth(GitHub, Email) · Postgres(RLS) · RPC
```

- 라이브러리: `next`(App Router, TypeScript), `@supabase/ssr`, `@supabase/supabase-js`. AI는 `fetch`로 OpenRouter 호출(SDK 없음)
- 브라우저에서 Supabase를 **직접 부르는 코드는 두지 않음**(이탈 기록도 Server Action 경유). 다만 publishable 키가 공개 값이므로 직접 호출을 가정하고 DB에서 막음
- 스타일: 단순 CSS(별도 UI 라이브러리 없음). 표지(`data-testid`)가 정확한 것이 우선

### 2.1 환경 변수

| 이름 | 위치 | 비고 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 브라우저 공개 가능 | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 브라우저 공개 가능 | 옛 anon 키 |
| `OPENROUTER_API_KEY` | **서버 전용** | `NEXT_PUBLIC_` 접두사 금지 |
| `OPENROUTER_MODEL` | 서버 전용 | 기본값은 코드에 둠 |
| `NEXT_PUBLIC_SUBMITTER` | 공개 | 예: 「3017 홍길동」 형식(학번 끝 4자리) |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Vercel이 자동 주입 | 로컬은 `local` 표시 |

- 사용자가 `.env.local`과 Vercel에 직접 입력. `.gitignore`에 `.env*`(단 `.env.example`은 값 없이 커밋)
- 서버 전용 키를 쓰는 모듈 맨 위에 `import 'server-only'`

---

## 3. DB 설계

### 3.1 테이블

공고 2.7.3항의 필수 열은 **굵게**. 나머지는 더한 열(README에 명시).

**`qz_profiles`** — 사용자당 1행
| 열 | 형 | 제약 |
|---|---|---|
| **user_id** | uuid | PK, FK → `auth.users(id)` on delete cascade |
| **display_name** | text | not null, 1~40자 |
| **role** | text | not null, check in (`setter`,`player`) |
| created_at | timestamptz | default now() |

**`qz_contests`**
| 열 | 형 | 제약 |
|---|---|---|
| **id** | uuid | PK default gen_random_uuid() |
| **setter_id** | uuid | not null, FK → `qz_profiles(user_id)` |
| **title** | text | not null, 1~100자 |
| **starts_at** | timestamptz | not null |
| **ends_at** | timestamptz | not null, check `ends_at - starts_at between '6 min' and '24 hours'` |
| created_at | timestamptz | default now() |

- 「시작 시각은 지금 이후」는 생성·수정 함수에서 검사(check 제약에 `now()`를 쓸 수 없음)

**`qz_contest_sources`** — 대회의 자료(D7)
| 열 | 형 | 제약 |
|---|---|---|
| contest_id | uuid | PK, FK → `qz_contests(id)` on delete cascade |
| source_text | text | not null, 최대 20000자 |
| updated_at | timestamptz | |

**`qz_questions`**
| 열 | 형 | 제약 |
|---|---|---|
| **id** | uuid | PK |
| **contest_id** | uuid | not null, FK → `qz_contests(id)` on delete cascade |
| **body** | text | not null, 1~1000자 |
| **choices** | text[] | not null, check `array_length(choices,1) = 4` |
| **correct_choice** | smallint | not null, check between 1 and 4 |
| **approved** | boolean | not null default false |
| criterion | text | 판단 기준(빈 문자열 허용, 승인 시 검사) |
| evidence | text | 근거 문장 |
| evidence_source | text | 근거의 출처 |
| origin | text | check in (`manual`,`ai`) |
| created_at | timestamptz | default now() |

**`qz_attempts`**
| 열 | 형 | 제약 |
|---|---|---|
| **id** | uuid | PK |
| **contest_id** | uuid | not null, FK |
| **player_id** | uuid | not null, FK → `qz_profiles(user_id)` |
| **started_at** | timestamptz | not null default now() |
| **submitted_at** | timestamptz | null = 미제출 |
| **score** | integer | null = 미제출 |
| is_late | boolean | not null default false |
| leave_count | integer | not null default 0, check ≥ 0 |
| | | **unique (contest_id, player_id)** — 1회 응시(SEC-7) |

**`qz_attempt_items`** — 응시별 섞은 순서(D8)
| 열 | 형 | 제약 |
|---|---|---|
| attempt_id | uuid | FK on delete cascade |
| question_id | uuid | FK |
| position | smallint | 화면 순서 1.. |
| choice_order | smallint[] | 원래 번호의 순열, 예: `{3,1,4,2}` = 화면 1번 칸에 원래 3번 선택지 |
| | | PK (attempt_id, question_id), unique (attempt_id, position) |

**`qz_responses`**
| 열 | 형 | 제약 |
|---|---|---|
| **attempt_id** | uuid | FK on delete cascade |
| **question_id** | uuid | FK |
| **choice** | smallint | null(안 고름) 또는 1~4, 섞기 전 번호 |
| | | PK (attempt_id, question_id), FK (attempt_id, question_id) → `qz_attempt_items` (그 응시에 나온 문항만, SEC-10) |

### 3.2 관계

```
auth.users 1─1 qz_profiles 1─< qz_contests 1─1 qz_contest_sources
                    │                │
                    │                ├─< qz_questions
                    │                │        │
                    └──────────< qz_attempts ─┤
                                     │        │
                                     ├─< qz_attempt_items >─┘
                                     └─< qz_responses (→ attempt_items)
```

### 3.3 파생 값

- 정답 공개 시각 `reveal_at = ends_at + interval '5 minutes'`
- 지각: `submitted_at > started_at + interval '5 minutes'`
- 걸린 시간 `elapsed = floor(extract(epoch from submitted_at - started_at))::int`
- 대회 상태: `now() < starts_at` 시작 전 / `starts_at ≤ now() < ends_at` 진행 중 / 그 뒤 종료

---

## 4. 권한과 RLS

자동 RLS가 켜져 있으므로 모든 `qz_` 테이블은 RLS 활성. 자동 API 권한이 꺼져 있으므로 아래 `GRANT`만 존재해야 함.

| 테이블 | anon | authenticated | 정책(SELECT) |
|---|---|---|---|
| qz_profiles | – | SELECT | `user_id = auth.uid()` |
| qz_contests | SELECT | SELECT | `true`(공개) |
| qz_contest_sources | – | SELECT | 그 대회의 `setter_id = auth.uid()` |
| qz_questions | – | SELECT | 그 대회의 `setter_id = auth.uid()` |
| qz_attempts | – | SELECT | `player_id = auth.uid()` 또는 그 대회의 출제자 |
| qz_attempt_items | – | – | (함수로만) |
| qz_responses | – | SELECT | 자기 응시의 행만 |

- 어떤 테이블에도 anon·authenticated의 INSERT/UPDATE/DELETE 권한·정책 없음(D2)
- 응시자는 `qz_questions`를 한 행도 읽지 못함 → 응시 문항은 함수로만 받음(정답 열 제외)
- 응시자가 자기 `qz_responses`를 읽어도 정답이 없으므로 정오를 알 수 없음

### 4.1 함수(RPC)

모두 security definer, 실패 시 `raise exception` 메시지를 「막힘: …」 형식의 설명으로 씀.

| 함수 | 실행 권한 | 검사 / 동작 | PRD |
|---|---|---|---|
| `qz_choose_role(p_role, p_display_name)` | authenticated | 로그인 필수, 프로필 행이 **없을 때만** insert | FR-A5, SEC-4 |
| `qz_create_contest(p_title, p_starts, p_ends)` | authenticated | role=setter, `p_starts > now()`, 길이 6분~24시간. 빈 자료 행도 만듦 | FR-C1~3 |
| `qz_update_contest(p_id, p_title, p_starts, p_ends)` | authenticated | 소유자, `now() < starts_at`(기존), 새 값도 위 조건 | FR-C6, SEC-6 |
| `qz_save_source(p_contest, p_text)` | authenticated | 소유자, 시작 전. 바뀐 자료에 근거가 없는 승인 문항은 `approved=false`로 되돌림 | FR-Q1 |
| `qz_add_question(p_contest, p_body, p_choices, p_correct, p_criterion, p_evidence, p_source, p_origin)` | authenticated | 소유자, 시작 전, 형식(4개, 1~4). **approved=false**로 저장 | FR-Q2, Q3 |
| `qz_update_question(p_id, …)` | authenticated | 소유자, 시작 전. 수정하면 `approved=false` | FR-Q6, Q7 |
| `qz_delete_question(p_id)` | authenticated | 소유자, 시작 전 | FR-Q7 |
| `qz_approve_question(p_id)` | authenticated | 소유자, 시작 전, 미승인, **4조건**(5장) | FR-Q5, SEC-6 |
| `qz_unapprove_question(p_id)` | authenticated | 소유자, 시작 전 | FR-Q7 |
| `qz_start_attempt(p_contest)` | authenticated | role=player, 진행 중, 승인 문항 5~20개, 기존 응시 없음 → 응시 + 섞은 순서 생성. 이미 있으면 **막힘**(이어 풀기는 별도 경로) | FR-T1~3, SEC-7~9 |
| `qz_get_attempt(p_contest)` | authenticated | 자기 응시의 문항을 화면 순서·섞은 선택지로 반환(정답 없음). 제출 여부·남은 시간·이탈 횟수 포함. 시간이 지나도 반환 | FR-T3~6, T9 |
| `qz_submit_attempt(p_attempt, p_answers jsonb)` | authenticated | 자기 응시, `submitted_at is null`(행 잠금 `for update`), 문항이 그 응시에 속함, 값 1~4/null. 응답 저장 → `submitted_at=now()`, 지각이면 `is_late=true, score=0`, 아니면 정답 수. `{status:'submitted'|'late', score}` 반환 | FR-T8, T10, T11, S1 |
| `qz_record_leave(p_attempt)` | authenticated | 자기 응시, 미제출일 때만 `leave_count + 1`. 새 값 반환 | FR-T12 |
| `qz_my_answers(p_contest)` | authenticated | 자기 응시만. 점수·지각·문항별 내 선택. `now() ≥ reveal_at`일 때만 정답 포함 | FR-S3~5, S7 |
| `qz_leaderboard(p_contest)` | anon, authenticated | 제출 & 지각 아님만, `rank() over (order by score desc, elapsed asc)`, 열은 rank·display_name·score·elapsed만 | FR-R1~5 |
| `qz_contest_attempts(p_contest)` | authenticated | **그 대회 출제자만**. display_name, 시작·제출 시각, 지각, 점수, leave_count | FR-L5 |
| `qz_contest_summary()` | anon, authenticated | 대회 목록용: id·title·시각·승인 문항 수(개수만) | FR-L1~2 |

- 응답 `p_answers` 형식: `[{"question_id": "...", "choice": 3}]` — **섞기 전 번호**. 화면→원래 번호 변환은 서버가 `choice_order`로 함(브라우저는 화면 위치만 보냄 → 서버 Action에서 변환). 브라우저가 원래 번호를 직접 보내도 결과가 같으므로 허점 아님
- 이어 풀기: 대회 화면은 `qz_get_attempt`가 응시를 돌려주면 「이어 풀기」 링크(표지 없음)를, 없으면 `start-attempt`를 보임
- 출제자 자기 대회 정답 열람: `qz_questions` SELECT 정책으로 충족(FR-S3)

---

## 5. 승인 4조건(`qz_approve_question`)

```
superlatives = ['가장','최초','최고','제일','최대','최소']
text = body || ' ' || array_to_string(choices, ' ')
1) text가 어떤 최상급 낱말이라도 포함 → btrim(criterion) <> ''      else 막힘: 판단 기준 없음
2) btrim(evidence) <> '' and strpos(source_text, btrim(evidence)) > 0  else 막힘: 근거가 자료에 없음
3) btrim(evidence_source) <> ''                                        else 막힘: 출처 없음
4) 4개 선택지를 btrim·lower 한 뒤 서로 다름(count(distinct) = 4)       else 막힘: 선택지 중복
```

- 근거 비교는 **그대로 따온 문장**이 기준이므로 공백 정리만 함: 앞뒤 공백 제거 + 연속 공백(줄바꿈 포함)을 한 칸으로(`qz__norm`). 글자는 바꾸지 않음
  - (2단계 구현 때 바꿈) 처음에는 앞뒤 공백만 정리하기로 했으나, textarea가 줄바꿈을 CRLF로 보내 자료의 두 줄에 걸친 근거가 「자료에 없음」으로 잘못 막힐 수 있어 연속 공백 정리를 더함
- 화면에서도 같은 검사를 미리 해서, 어긋나는 초안의 승인 단추는 누르면 「막힘」을 보이게 함(2.4절). 최종 판정은 DB

---

## 6. 화면과 경로

모든 화면 공통 `Footer`: `<span data-testid="build-sha">abc1234</span> <span data-testid="submitter">…</span>`. 머리: 홈 링크, 로그인 상태, `logout`.

| 경로 | 누가 | 내용과 표지 |
|---|---|---|
| `/` | 모두 | 대회 목록 전체(시작 전·진행 중·종료, 쪽 나누기 없음) 각 행 `contest-link`, 상태 표시. 로그인 안 했으면 로그인 칸(`login-email`,`login-password`,`login-submit`,`login-github`) — **첫 화면에 둠**. 출제자면 `contest-new` 링크 |
| `/login` | 비로그인 | 같은 로그인 칸(첫 화면 컴포넌트 재사용) |
| `/auth/callback` | – | OAuth `code` 교환 → `/onboarding` 또는 `/` |
| `/onboarding` | 역할 없는 로그인 사용자 | 표시 이름, 역할 선택(되돌릴 수 없다는 안내). 역할 없으면 다른 화면에서 여기로 보냄 |
| `/contests/new` | 출제자 | `contest-title`, `contest-starts`(datetime-local), `contest-ends`, `contest-save` → 대회 화면으로 |
| `/contests/[id]` | 모두 | 제목, 시작·종료 시각(KST), 상태, `leaderboard-link`. **출제자(소유자)**: 시각 수정(시작 전), `source-text`+`source-save`, `ai-draft`, 문항 양식(`question-body`, `question-choice-1~4`, `question-correct`(select 1~4), `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save`), 초안 카드 목록(카드마다 본문 글자 + `question-approve`, 승인된 카드는 「승인됨」+ 다른 표지의 승인 취소), 응시 목록(행마다 `leave-count`). **응시자**: `start-attempt` 또는 「이어 풀기」, `my-answers-link`. 공통 `result` |
| `/contests/[id]/attempt` | 응시자 | 모든 문항 한 화면, `attempt-question` 안에 `answer-choice` 4개(라디오), 남은 시간(표시용), 이탈 안내 문구, `submit-answers`, `result`. 제출된 응시면 `my-answers`로 안내 |
| `/contests/[id]/my` | 응시자 | `my-answers` 안에 `my-score`, 문항마다 `my-answer-row`(`my-choice`, 공개 뒤 `correct-choice`) |
| `/contests/[id]/leaderboard` | 모두 | `leaderboard-row`마다 `rank`,`name`,`score`,`elapsed`(숫자만) |

- `result` 요소는 각 화면에 하나. 첫 낱말: 제출/지각/막힘/실패
- 정답 공개 전 `my-answer-row` 안에는 「정답」「오답」「맞음」「틀림」, ✓ 같은 글을 두지 않음. 안내 문구(「정답은 ○○에 공개됩니다」)는 행 **밖**에 둠
- 초안 카드 안에는 그 초안 하나의 본문만. 수정 양식을 카드 안에 펼치지 않음(입력 칸 값으로 본문이 중복되는 것을 피함)

### 6.1 이탈 기록

- `document.visibilitychange`(hidden)와 `window.blur` 중 **먼저 오는 것 한 번**을 1회 이탈로 셈. `focus`/visible로 돌아오면 다시 셀 준비
- 셀 때 Server Action → `qz_record_leave`. 돌려받은 값으로 「응시 화면을 N번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」 갱신
- 제출 뒤에는 세지 않음(함수도 거부)

### 6.2 시각 입력(KST, FR-C4)

`lib/time.ts`의 `parseKst(s)`:
- `/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/`(오프셋 없음) → 끝에 `+09:00`을 붙여 해석
- 오프셋(`Z`, `±hh:mm`)이 있으면 그대로 해석
- 그 밖은 「막힘: 시각 형식」
- 표시는 `Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul' })`. 서버의 `TZ`에 기대지 않음

---

## 7. AI 초안(`/api/ai-draft`)

1. 로그인·출제자·대회 소유·시작 전을 **먼저** 확인(자료 조회가 RLS로 소유자만 되므로 조회 실패 = 막힘). 비로그인은 401(SEC-13)
2. 화면의 `source-text` 값을 먼저 `qz_save_source`로 저장한 뒤 그 자료로 호출
3. OpenRouter `chat/completions`, 타임아웃 30초, JSON만 답하게 지시: `[{body, choices[4], correct(1~4), criterion, evidence(자료에서 그대로), evidence_source}]` 최대 5개
4. 응답을 검증(형식)하고 `qz_add_question(..., origin='ai')`로 **초안** 저장. 승인 4조건은 승인할 때 다시 검사되므로 AI가 틀려도 승인되지 않음
5. 키 없음·네트워크 오류·타임아웃·JSON 파싱 실패·0개 → `result`에 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 직접 문항을 넣으세요.」, 문항 양식으로 스크롤

---

## 8. 인증 설정

- Supabase Auth: Email(비밀번호) 켬, Confirm email 꺼짐(완료), GitHub 공급자 켬
- GitHub OAuth App: Authorization callback URL = `https://<프로젝트ID>.supabase.co/auth/v1/callback`
- Supabase URL Configuration: Site URL = Vercel Production 주소, Redirect URLs에 `https://<배포>/auth/callback`, `http://localhost:3000/auth/callback`
- `login-github` → `signInWithOAuth({ provider: 'github', options: { redirectTo: <현재 origin>/auth/callback } })`
- 미들웨어(`middleware.ts`)에서 세션 쿠키 갱신(@supabase/ssr 표준)
- **채점용 계정 5개**: 사용자가 Supabase 대시보드(Authentication → Add user, Auto Confirm)에서 쪽지의 비밀번호로 직접 만듦. 그 뒤 클로드가 이메일로 `auth.users`를 찾아 `qz_profiles` 행(표시 이름, 역할)을 SQL로 넣음 — 비밀번호는 채팅·저장소를 거치지 않음

---

## 9. 디렉터리

```
app/
  layout.tsx            Header, Footer(build-sha, submitter)
  page.tsx              대회 목록 + 로그인 칸
  login/page.tsx
  auth/callback/route.ts
  onboarding/page.tsx
  contests/new/page.tsx
  contests/[id]/page.tsx
  contests/[id]/attempt/page.tsx
  contests/[id]/my/page.tsx
  contests/[id]/leaderboard/page.tsx
  api/ai-draft/route.ts
  actions/*.ts          Server Actions (RPC 래퍼)
lib/
  supabase/server.ts    createServerClient (쿠키)
  time.ts               parseKst, formatKst
  rules.ts              최상급·선택지 중복 등 화면용 사전 검사(DB와 같은 규칙)
  openrouter.ts         server-only
components/             LoginForm, QuestionForm, DraftCard, AttemptForm, LeaveTracker, Result
db/
  migrations/*.sql      적용한 순서대로
  schema.sql            마감 때 Supabase에서 내보낸 정의(공고 2.7.2항)
tests/                  시험 스크립트(시험 계획에서 정함)
.claude/                commands/, agents/(리뷰어 등), skills/
```

---

## 10. 시험 편의(운영 데이터 아님)

- 앱으로는 시작 시각을 과거로 둘 수 없으므로, 응시·지각·정답 공개 시험은 Supabase MCP의 SQL로 **시험용 대회의 시각만** 옮겨서 함. 이 SQL은 `tests/`에 남기고 앱 코드에는 넣지 않음
- 직접 요청 시험(SEC-*)은 publishable 키와 채점용 계정 JWT로 Supabase REST·RPC를 `curl`로 불러 결과 원문을 남김(`docs/TEST-PLAN.md`)

---

## 11. PRD 대응표

| PRD | 설계 위치 |
|---|---|
| FR-A1~6 | 8장, `qz_choose_role`, `/onboarding` |
| FR-C1~6 | `qz_create_contest`, `qz_update_contest`, 3.1 check, 6.2 |
| FR-Q1~9 | `qz_save_source`, 질문 함수들, 5장, 6장 초안 카드, 7장 |
| FR-L1~5 | `qz_contest_summary`, `/`, `/contests/[id]`, `qz_contest_attempts` |
| FR-T1~12 | `qz_start_attempt`, `qz_get_attempt`, `qz_submit_attempt`, `qz_record_leave`, `qz_attempt_items`, 6.1 |
| FR-S1~7 | `qz_submit_attempt`, `qz_my_answers`, 3.3 |
| FR-R1~5 | `qz_leaderboard` |
| FR-F1~2 | Footer, `result` |
| SEC-1 | 4장 표: 응시자·anon은 `qz_questions` 권한/정책 없음, `qz_my_answers`의 `reveal_at` 조건 |
| SEC-2 | `qz_attempts`·`qz_responses` 정책, 함수의 본인 검사 |
| SEC-3, 7, 10 | D2(쓰기 권한 없음), `qz_submit_attempt` 행 잠금·FK·check |
| SEC-4 | D9, profiles에 UPDATE 권한 없음 |
| SEC-5, 6, 8, 9 | 각 함수의 role·소유·시각 검사, 5장 |
| SEC-11 | `qz_leaderboard`·`qz_contest_attempts` 반환 열 제한, `auth.users` 미노출 |
| SEC-12 | D6, 2.1 |
| SEC-13 | 7장 1번 |
