-- 001: 테이블과 제약 (DESIGN 3.1)
-- 공고 2.7.3항의 필수 열 이름은 그대로 둔다. 더한 열·테이블은 README에 적는다.

create table public.qz_profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role         text not null check (role in ('setter', 'player')),
  created_at   timestamptz not null default now()
);

create table public.qz_contests (
  id         uuid primary key default gen_random_uuid(),
  setter_id  uuid not null references public.qz_profiles (user_id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 100),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  created_at timestamptz not null default now(),
  -- 공고 2.2절 3번: 대회 길이 6분 이상 24시간 이하
  constraint qz_contests_duration
    check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);
create index qz_contests_setter_idx on public.qz_contests (setter_id);

-- 대회의 자료. 근거 문장(=정답 단서)이 들어 있으므로 공개 테이블인 qz_contests와 분리 (DESIGN D7)
create table public.qz_contest_sources (
  contest_id  uuid primary key references public.qz_contests (id) on delete cascade,
  source_text text not null default '' check (char_length(source_text) <= 20000),
  updated_at  timestamptz not null default now()
);

create table public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests (id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 1000),
  choices         text[] not null check (
                    array_ndims(choices) = 1
                    and array_lower(choices, 1) = 1
                    and cardinality(choices) = 4
                    and array_position(choices, null) is null),
  correct_choice  smallint not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '' check (char_length(criterion) <= 1000),
  evidence        text not null default '' check (char_length(evidence) <= 2000),
  evidence_source text not null default '' check (char_length(evidence_source) <= 1000),
  origin          text not null default 'manual' check (origin in ('manual', 'ai')),
  created_at      timestamptz not null default now()
);
create index qz_questions_contest_idx on public.qz_questions (contest_id);

create table public.qz_attempts (
  id           uuid primary key default gen_random_uuid(),
  contest_id   uuid not null references public.qz_contests (id) on delete cascade,
  player_id    uuid not null references public.qz_profiles (user_id) on delete cascade,
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  score        integer check (score >= 0),
  is_late      boolean not null default false,
  leave_count  integer not null default 0 check (leave_count >= 0),
  -- 공고 2.2절 4번: 한 대회에 한 번만 응시
  constraint qz_attempts_one_per_player unique (contest_id, player_id),
  constraint qz_attempts_score_iff_submitted check ((submitted_at is null) = (score is null)),
  constraint qz_attempts_submit_after_start check (submitted_at is null or submitted_at >= started_at),
  constraint qz_attempts_late_zero check (not is_late or score = 0)
);
create index qz_attempts_player_idx on public.qz_attempts (player_id);

-- 응시별로 섞은 문항·선택지 순서 (DESIGN D8)
-- choice_order[k] = 화면 k번째 칸에 놓인 원래(섞기 전) 선택지 번호
create table public.qz_attempt_items (
  attempt_id   uuid not null references public.qz_attempts (id) on delete cascade,
  question_id  uuid not null references public.qz_questions (id) on delete cascade,
  position     smallint not null check (position >= 1),
  choice_order smallint[] not null check (cardinality(choice_order) = 4),
  primary key (attempt_id, question_id),
  unique (attempt_id, position)
);

-- choice는 섞기 전 번호 1~4 (공고 2.7.3항). null = 고르지 않음
-- (attempt_id, question_id)가 그 응시에 나온 문항이어야 함 (SEC-10)
create table public.qz_responses (
  attempt_id  uuid not null,
  question_id uuid not null,
  choice      smallint check (choice between 1 and 4),
  primary key (attempt_id, question_id),
  foreign key (attempt_id, question_id)
    references public.qz_attempt_items (attempt_id, question_id) on delete cascade
);
