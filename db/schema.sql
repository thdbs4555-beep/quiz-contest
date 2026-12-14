-- db/schema.sql: Supabase에 적용한 정의(2026-12-14 SQL Editor로 적용한 db/migrations/001~003을 차례로 이어 붙임)
-- Supabase MCP 연결 뒤 실제 DB에서 내보낸 정의로 바꿀 것

-- ===== db/migrations/001_tables.sql =====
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

-- ===== db/migrations/002_rls_grants.sql =====
-- 002: RLS와 테이블 권한 (DESIGN 4장)
-- 원칙: anon/authenticated에는 SELECT만, 그것도 필요한 테이블만. 쓰기는 003의 함수로만 (DESIGN D2).

alter table public.qz_profiles        enable row level security;
alter table public.qz_contests        enable row level security;
alter table public.qz_contest_sources enable row level security;
alter table public.qz_questions       enable row level security;
alter table public.qz_attempts        enable row level security;
alter table public.qz_attempt_items   enable row level security;
alter table public.qz_responses       enable row level security;

-- 프로젝트 기본 권한이 무엇이든 먼저 모두 거둔다
revoke all on table
  public.qz_profiles, public.qz_contests, public.qz_contest_sources, public.qz_questions,
  public.qz_attempts, public.qz_attempt_items, public.qz_responses
from public, anon, authenticated;

grant select on table public.qz_contests to anon, authenticated;
grant select on table
  public.qz_profiles, public.qz_contest_sources, public.qz_questions,
  public.qz_attempts, public.qz_responses
to authenticated;
-- qz_attempt_items: 권한 없음 (함수로만)

-- 정책: SELECT만 만든다. INSERT/UPDATE/DELETE 정책은 만들지 않는다.

create policy qz_profiles_select_own on public.qz_profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy qz_contests_select_all on public.qz_contests
  for select to anon, authenticated
  using (true);

create policy qz_contest_sources_select_owner on public.qz_contest_sources
  for select to authenticated
  using (exists (
    select 1 from public.qz_contests c
    where c.id = qz_contest_sources.contest_id and c.setter_id = (select auth.uid())));

-- 응시자·외부인은 문항(정답 포함)을 한 행도 읽지 못한다. 출제자는 자기 대회 것만 (SEC-1)
create policy qz_questions_select_owner on public.qz_questions
  for select to authenticated
  using (exists (
    select 1 from public.qz_contests c
    where c.id = qz_questions.contest_id and c.setter_id = (select auth.uid())));

create policy qz_attempts_select_own_or_setter on public.qz_attempts
  for select to authenticated
  using (
    player_id = (select auth.uid())
    or exists (
      select 1 from public.qz_contests c
      where c.id = qz_attempts.contest_id and c.setter_id = (select auth.uid())));

-- 자기 응시의 답안만 (SEC-2). 정답 열은 이 테이블에 없다
create policy qz_responses_select_own on public.qz_responses
  for select to authenticated
  using (exists (
    select 1 from public.qz_attempts a
    where a.id = qz_responses.attempt_id and a.player_id = (select auth.uid())));

-- ===== db/migrations/003_functions.sql =====
-- 003: DB 함수 (DESIGN 4.1, 5장)
-- 모든 쓰기는 여기의 함수로만 한다. 함수는 security definer + search_path 고정,
-- PUBLIC 실행 권한을 거두고 필요한 역할에만 준다 (DESIGN D4).
-- 실패는 '막힘: …' 메시지의 예외로 알린다. 앱은 이 메시지를 result에 그대로 보인다.
-- 시각 판정은 모두 now() (DESIGN D5).

-- 새로 만드는 함수에 PUBLIC 실행 권한이 자동으로 붙지 않게 한다
alter default privileges in schema public revoke execute on functions from public;

------------------------------------------------------------------------------
-- 내부 도우미 (어느 API 역할에도 실행 권한을 주지 않음)
------------------------------------------------------------------------------

create or replace function public.qz__uid()
returns uuid
language plpgsql stable
set search_path = ''
as $$
declare v uuid := auth.uid();
begin
  if v is null then
    raise exception '막힘: 로그인이 필요합니다';
  end if;
  return v;
end $$;

create or replace function public.qz__role(p_uid uuid)
returns text
language sql stable
set search_path = ''
as $$ select role from public.qz_profiles where user_id = p_uid $$;

-- 자기 대회이고 아직 시작 전인지 확인하고, 대회 행을 잠근 뒤 돌려준다 (FR-Q6, Q7, SEC-5, SEC-6)
create or replace function public.qz__lock_own_unstarted(p_contest uuid)
returns public.qz_contests
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  c public.qz_contests;
begin
  select * into c from public.qz_contests where id = p_contest for update;
  if not found or c.setter_id <> v_uid then
    raise exception '막힘: 자기 대회만 고칠 수 있습니다';
  end if;
  if now() >= c.starts_at then
    raise exception '막힘: 대회가 이미 시작되어 고칠 수 없습니다';
  end if;
  return c;
end $$;

-- 공백 정리: 앞뒤 공백 제거 + 연속 공백(줄바꿈 포함)을 한 칸으로.
-- textarea가 줄바꿈을 CRLF로 보내도 근거 비교가 어긋나지 않게 한다.
create or replace function public.qz__norm(p text)
returns text
language sql immutable
set search_path = ''
as $$ select btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) $$;

-- 승인 4조건 (공고 2.5절 3번, DESIGN 5장). 통과하면 null, 아니면 까닭
create or replace function public.qz__approval_error(
  p_body text, p_choices text[], p_criterion text,
  p_evidence text, p_evidence_source text, p_source text)
returns text
language sql immutable
set search_path = ''
as $$
  select case
    when (coalesce(p_body, '') || ' ' || array_to_string(p_choices, ' '))
           ~ '(가장|최초|최고|제일|최대|최소)'
         and public.qz__norm(p_criterion) = ''
      then '최상급 표현이 있는 문항은 판단 기준이 필요합니다'
    when public.qz__norm(p_evidence) = ''
      then '근거 문장이 없습니다'
    when strpos(public.qz__norm(p_source), public.qz__norm(p_evidence)) = 0
      then '근거 문장이 대회 자료에 그대로 들어 있지 않습니다'
    when public.qz__norm(p_evidence_source) = ''
      then '근거의 출처가 없습니다'
    when (select count(distinct lower(public.qz__norm(c))) from unnest(p_choices) c) <> 4
      then '선택지 4개가 서로 달라야 합니다'
    else null
  end
$$;

-- 문항 입력 형식 검사 (공백만 있는 선택지, 길이, 정답 번호)
create or replace function public.qz__check_question_input(
  p_body text, p_choices text[], p_correct integer)
returns void
language plpgsql immutable
set search_path = ''
as $$
begin
  if public.qz__norm(p_body) = '' then
    raise exception '막힘: 본문이 비어 있습니다';
  end if;
  if p_choices is null or cardinality(p_choices) <> 4 or array_ndims(p_choices) <> 1 then
    raise exception '막힘: 선택지는 4개여야 합니다';
  end if;
  if exists (select 1 from unnest(p_choices) c
             where public.qz__norm(c) = '' or char_length(c) > 300) then
    raise exception '막힘: 선택지는 비어 있지 않고 300자 이하여야 합니다';
  end if;
  if p_correct is null or p_correct not between 1 and 4 then
    raise exception '막힘: 정답은 1~4 가운데 하나여야 합니다';
  end if;
end $$;

------------------------------------------------------------------------------
-- 역할 (FR-A5, SEC-4)
------------------------------------------------------------------------------

create or replace function public.qz_choose_role(p_role text, p_display_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_uid uuid := public.qz__uid();
begin
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception '막힘: 역할은 setter 또는 player입니다';
  end if;
  if char_length(btrim(coalesce(p_display_name, ''))) not between 1 and 40 then
    raise exception '막힘: 표시 이름은 1~40자입니다';
  end if;
  insert into public.qz_profiles (user_id, display_name, role)
  values (v_uid, btrim(p_display_name), p_role)
  on conflict (user_id) do nothing;
  if not found then
    raise exception '막힘: 역할은 이미 정해져 바꿀 수 없습니다';
  end if;
end $$;

------------------------------------------------------------------------------
-- 대회 (FR-C1~C6)
------------------------------------------------------------------------------

create or replace function public.qz_create_contest(
  p_title text, p_starts timestamptz, p_ends timestamptz)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  v_id uuid;
begin
  if public.qz__role(v_uid) is distinct from 'setter' then
    raise exception '막힘: 출제자만 대회를 열 수 있습니다';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 100 then
    raise exception '막힘: 대회 이름은 1~100자입니다';
  end if;
  if p_starts is null or p_ends is null then
    raise exception '막힘: 시작 시각과 종료 시각이 필요합니다';
  end if;
  if p_starts <= now() then
    raise exception '막힘: 시작 시각은 지금 이후여야 합니다';
  end if;
  if p_ends - p_starts not between interval '6 minutes' and interval '24 hours' then
    raise exception '막힘: 대회 길이는 6분 이상 24시간 이하입니다';
  end if;
  insert into public.qz_contests (setter_id, title, starts_at, ends_at)
  values (v_uid, btrim(p_title), p_starts, p_ends)
  returning id into v_id;
  insert into public.qz_contest_sources (contest_id) values (v_id);
  return v_id;
end $$;

create or replace function public.qz_update_contest(
  p_id uuid, p_title text, p_starts timestamptz, p_ends timestamptz)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.qz__lock_own_unstarted(p_id);
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 100 then
    raise exception '막힘: 대회 이름은 1~100자입니다';
  end if;
  if p_starts is null or p_ends is null or p_starts <= now() then
    raise exception '막힘: 시작 시각은 지금 이후여야 합니다';
  end if;
  if p_ends - p_starts not between interval '6 minutes' and interval '24 hours' then
    raise exception '막힘: 대회 길이는 6분 이상 24시간 이하입니다';
  end if;
  update public.qz_contests
     set title = btrim(p_title), starts_at = p_starts, ends_at = p_ends
   where id = p_id;
end $$;

-- 대회 목록·대회 화면용 공개 요약: 승인 문항은 개수만 (FR-L1, L2)
create or replace function public.qz_contest_summary(p_id uuid default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id,
           'title', c.title,
           'starts_at', c.starts_at,
           'ends_at', c.ends_at,
           'reveal_at', c.ends_at + interval '5 minutes',
           'setter_id', c.setter_id,
           'approved_count', (select count(*) from public.qz_questions q
                              where q.contest_id = c.id and q.approved),
           'now', now())
         order by c.starts_at desc, c.created_at desc), '[]'::jsonb)
  from public.qz_contests c
  where p_id is null or c.id = p_id
$$;

------------------------------------------------------------------------------
-- 자료와 문항 (FR-Q1~Q8)
------------------------------------------------------------------------------

create or replace function public.qz_save_source(p_contest uuid, p_text text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.qz__lock_own_unstarted(p_contest);
  if char_length(coalesce(p_text, '')) > 20000 then
    raise exception '막힘: 자료는 20000자 이하입니다';
  end if;
  insert into public.qz_contest_sources (contest_id, source_text, updated_at)
  values (p_contest, coalesce(p_text, ''), now())
  on conflict (contest_id) do update
    set source_text = excluded.source_text, updated_at = excluded.updated_at;
  -- 자료가 바뀌어 근거가 더는 자료에 없는 승인 문항은 초안으로 되돌린다
  update public.qz_questions q
     set approved = false
   where q.contest_id = p_contest and q.approved
     and public.qz__approval_error(q.body, q.choices, q.criterion, q.evidence,
                                   q.evidence_source, coalesce(p_text, '')) is not null;
end $$;

create or replace function public.qz_add_question(
  p_contest uuid, p_body text, p_choices text[], p_correct integer,
  p_criterion text, p_evidence text, p_evidence_source text, p_origin text default 'manual')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  perform public.qz__lock_own_unstarted(p_contest);
  perform public.qz__check_question_input(p_body, p_choices, p_correct);
  if (select count(*) from public.qz_questions where contest_id = p_contest) >= 200 then
    raise exception '막힘: 한 대회의 문항은 200개까지입니다';
  end if;
  insert into public.qz_questions
    (contest_id, body, choices, correct_choice, approved,
     criterion, evidence, evidence_source, origin)
  values
    (p_contest, btrim(p_body), (select array_agg(btrim(c) order by o) from unnest(p_choices) with ordinality t(c, o)),
     p_correct, false,
     btrim(coalesce(p_criterion, '')), btrim(coalesce(p_evidence, '')),
     btrim(coalesce(p_evidence_source, '')),
     case when p_origin = 'ai' then 'ai' else 'manual' end)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.qz_update_question(
  p_id uuid, p_body text, p_choices text[], p_correct integer,
  p_criterion text, p_evidence text, p_evidence_source text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_contest uuid;
begin
  select contest_id into v_contest from public.qz_questions where id = p_id;
  if v_contest is null then
    raise exception '막힘: 문항을 찾을 수 없습니다';
  end if;
  perform public.qz__lock_own_unstarted(v_contest);
  perform public.qz__check_question_input(p_body, p_choices, p_correct);
  -- 고치면 다시 초안이 된다 (모든 문항은 승인을 거쳐야 함)
  update public.qz_questions
     set body = btrim(p_body),
         choices = (select array_agg(btrim(c) order by o) from unnest(p_choices) with ordinality t(c, o)),
         correct_choice = p_correct,
         criterion = btrim(coalesce(p_criterion, '')),
         evidence = btrim(coalesce(p_evidence, '')),
         evidence_source = btrim(coalesce(p_evidence_source, '')),
         approved = false
   where id = p_id;
end $$;

create or replace function public.qz_delete_question(p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_contest uuid;
begin
  select contest_id into v_contest from public.qz_questions where id = p_id;
  if v_contest is null then
    raise exception '막힘: 문항을 찾을 수 없습니다';
  end if;
  perform public.qz__lock_own_unstarted(v_contest);
  delete from public.qz_questions where id = p_id;
end $$;

create or replace function public.qz_approve_question(p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.qz_questions;
  v_err text;
begin
  select * into q from public.qz_questions where id = p_id;
  if not found then
    raise exception '막힘: 문항을 찾을 수 없습니다';
  end if;
  perform public.qz__lock_own_unstarted(q.contest_id);
  select * into q from public.qz_questions where id = p_id for update;
  if q.approved then
    raise exception '막힘: 이미 승인한 문항입니다';
  end if;
  v_err := public.qz__approval_error(
    q.body, q.choices, q.criterion, q.evidence, q.evidence_source,
    (select s.source_text from public.qz_contest_sources s where s.contest_id = q.contest_id));
  if v_err is not null then
    raise exception '막힘: %', v_err;
  end if;
  update public.qz_questions set approved = true where id = p_id;
end $$;

create or replace function public.qz_unapprove_question(p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_contest uuid;
begin
  select contest_id into v_contest from public.qz_questions where id = p_id;
  if v_contest is null then
    raise exception '막힘: 문항을 찾을 수 없습니다';
  end if;
  perform public.qz__lock_own_unstarted(v_contest);
  update public.qz_questions set approved = false where id = p_id;
end $$;

------------------------------------------------------------------------------
-- 응시 (FR-T1~T12)
------------------------------------------------------------------------------

create or replace function public.qz_start_attempt(p_contest uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  c public.qz_contests;
  v_count integer;
  v_id uuid;
begin
  -- 출제자는 어떤 대회에도 응시하지 않는다 (공고 2.1절, DESIGN D10)
  if public.qz__role(v_uid) is distinct from 'player' then
    raise exception '막힘: 응시자만 응시할 수 있습니다';
  end if;
  select * into c from public.qz_contests where id = p_contest for share;
  if not found then
    raise exception '막힘: 대회를 찾을 수 없습니다';
  end if;
  if now() < c.starts_at or now() >= c.ends_at then
    raise exception '막힘: 진행 중인 대회가 아닙니다';
  end if;
  select count(*) into v_count from public.qz_questions
   where contest_id = p_contest and approved;
  if v_count not between 5 and 20 then
    raise exception '막힘: 승인한 문항이 5~20개일 때만 응시할 수 있습니다';
  end if;
  begin
    insert into public.qz_attempts (contest_id, player_id, started_at)
    values (p_contest, v_uid, now())
    returning id into v_id;
  exception when unique_violation then
    raise exception '막힘: 이 대회에는 이미 응시했습니다';
  end;
  -- 응시자마다 문항 순서와 선택지 순서를 섞는다 (공고 2.2절 7번)
  -- 선택지 순서 부분질의는 q.id를 참조해 행마다 따로 섞이게 한다
  insert into public.qz_attempt_items (attempt_id, question_id, position, choice_order)
  select v_id, q.id,
         row_number() over (order by random()),
         (select array_agg(x order by random())
            from unnest('{1,2,3,4}'::smallint[]) x
           where q.id is not null)
    from public.qz_questions q
   where q.contest_id = p_contest and q.approved;
  return v_id;
end $$;

-- 자기 응시를 섞은 순서대로 돌려준다. 정답은 넣지 않는다 (FR-T3~T6, T9)
-- 제한 시간이 지나도, 제출했어도 돌려준다 (화면이 제출 여부에 따라 안내)
create or replace function public.qz_get_attempt(p_contest uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  a public.qz_attempts;
begin
  select * into a from public.qz_attempts
   where contest_id = p_contest and player_id = v_uid;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'attempt_id', a.id,
    'started_at', a.started_at,
    'deadline', a.started_at + interval '5 minutes',
    'now', now(),
    'submitted', a.submitted_at is not null,
    'is_late', a.is_late,
    'leave_count', a.leave_count,
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'question_id', q.id,
               'position', i.position,
               'body', q.body,
               'choices', (
                 select jsonb_agg(jsonb_build_object(
                          'choice', o.orig,
                          'text', q.choices[o.orig]) order by o.k)
                   from unnest(i.choice_order) with ordinality o(orig, k)))
             order by i.position), '[]'::jsonb)
        from public.qz_attempt_items i
        join public.qz_questions q on q.id = i.question_id
       where i.attempt_id = a.id));
end $$;

-- 답안 제출 (FR-T8, T10, T11, S1)
-- p_answers: [{"question_id": "...", "choice": 1~4 또는 null}] — choice는 섞기 전 번호
create or replace function public.qz_submit_attempt(p_attempt uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  a public.qz_attempts;
  v_now timestamptz := now();
  v_late boolean;
  v_score integer;
begin
  select * into a from public.qz_attempts where id = p_attempt for update;
  if not found or a.player_id <> v_uid then
    raise exception '막힘: 응시를 찾을 수 없습니다';
  end if;
  if a.submitted_at is not null then
    raise exception '막힘: 이미 제출했습니다';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception '막힘: 답안 형식이 잘못되었습니다';
  end if;
  if exists (select 1 from jsonb_array_elements(p_answers) e
              where jsonb_typeof(e) <> 'object'
                 or jsonb_typeof(e -> 'question_id') is distinct from 'string'
                 or (e ? 'choice' and jsonb_typeof(e -> 'choice') not in ('number', 'null'))) then
    raise exception '막힘: 답안 형식이 잘못되었습니다';
  end if;

  -- 임시 테이블은 쓰지 않는다(security definer 함수에서 pg_temp 가로채기 위험).
  -- 답안 배열을 그때그때 펼쳐 검사한다.
  if (select count(*) <> count(distinct e ->> 'question_id')
        from jsonb_array_elements(p_answers) e) then
    raise exception '막힘: 같은 문항의 답이 두 번 들어 있습니다';
  end if;
  if exists (select 1 from jsonb_array_elements(p_answers) e
              where jsonb_typeof(e -> 'choice') = 'number'
                and (e ->> 'choice')::numeric not in (1, 2, 3, 4)) then
    raise exception '막힘: 선택지 번호는 1~4입니다';
  end if;
  if exists (select 1 from jsonb_array_elements(p_answers) e
              where not exists (select 1 from public.qz_attempt_items i
                                 where i.attempt_id = p_attempt
                                   and i.question_id::text = e ->> 'question_id')) then
    raise exception '막힘: 이 응시의 문항이 아닙니다';
  end if;

  -- 지각: 시작 뒤 5분(서버 시각)이 지나 제출 → 접수하되 0점 (공고 2.2절 5번)
  v_late := v_now > a.started_at + interval '5 minutes';

  insert into public.qz_responses (attempt_id, question_id, choice)
  select i.attempt_id, i.question_id,
         (select (e ->> 'choice')::smallint
            from jsonb_array_elements(p_answers) e
           where e ->> 'question_id' = i.question_id::text
             and jsonb_typeof(e -> 'choice') = 'number')
    from public.qz_attempt_items i
   where i.attempt_id = p_attempt;

  if v_late then
    v_score := 0;
  else
    select count(*) into v_score
      from public.qz_responses r
      join public.qz_questions q on q.id = r.question_id
     where r.attempt_id = p_attempt and r.choice = q.correct_choice;
  end if;

  update public.qz_attempts
     set submitted_at = v_now, score = v_score, is_late = v_late
   where id = p_attempt;

  return jsonb_build_object(
    'status', case when v_late then 'late' else 'submitted' end,
    'score', v_score,
    'elapsed', floor(extract(epoch from v_now - a.started_at))::int);
end $$;

-- 화면 이탈 1회 기록. 자기 응시이고 제출 전일 때만 (FR-T12)
create or replace function public.qz_record_leave(p_attempt uuid)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  v_count integer;
begin
  update public.qz_attempts
     set leave_count = leave_count + 1
   where id = p_attempt and player_id = v_uid and submitted_at is null
  returning leave_count into v_count;
  if v_count is null then
    raise exception '막힘: 기록할 수 있는 응시가 아닙니다';
  end if;
  return v_count;
end $$;

------------------------------------------------------------------------------
-- 내 답안, 순위표, 응시 목록 (FR-S1~S7, FR-R1~R5, FR-L5)
------------------------------------------------------------------------------

-- 자기 응시만. 정답은 공개 시각(종료 + 5분) 뒤에만 넣는다 (공고 2.3절 1~3번)
create or replace function public.qz_my_answers(p_contest uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.qz__uid();
  a public.qz_attempts;
  c public.qz_contests;
  v_revealed boolean;
begin
  select * into c from public.qz_contests where id = p_contest;
  if not found then
    raise exception '막힘: 대회를 찾을 수 없습니다';
  end if;
  select * into a from public.qz_attempts
   where contest_id = p_contest and player_id = v_uid;
  if not found then
    return null;
  end if;
  v_revealed := now() >= c.ends_at + interval '5 minutes';
  if a.submitted_at is null then
    return jsonb_build_object('submitted', false, 'revealed', v_revealed,
                              'reveal_at', c.ends_at + interval '5 minutes');
  end if;
  return jsonb_build_object(
    'submitted', true,
    'score', a.score,
    'is_late', a.is_late,
    'elapsed', floor(extract(epoch from a.submitted_at - a.started_at))::int,
    'revealed', v_revealed,
    'reveal_at', c.ends_at + interval '5 minutes',
    'rows', (
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'position', i.position,
                 'body', q.body,
                 'my_choice', r.choice,
                 'my_choice_text', case when r.choice is null then null else q.choices[r.choice] end)
               || case when v_revealed then jsonb_build_object(
                    'correct_choice', q.correct_choice,
                    'correct_choice_text', q.choices[q.correct_choice])
                  else '{}'::jsonb end
             order by i.position), '[]'::jsonb)
        from public.qz_attempt_items i
        join public.qz_questions q on q.id = i.question_id
        left join public.qz_responses r
          on r.attempt_id = i.attempt_id and r.question_id = i.question_id
       where i.attempt_id = a.id));
end $$;

-- 순위표: 제한 시간 안에 제출한 응시만, 이름·점수·시간만 (공고 2.3절 4번)
create or replace function public.qz_leaderboard(p_contest uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', t.rnk, 'name', t.display_name, 'score', t.score, 'elapsed', t.elapsed)
         order by t.rnk, t.display_name), '[]'::jsonb)
  from (
    select rank() over (order by a.score desc, e.elapsed asc) as rnk,
           p.display_name, a.score, e.elapsed
      from public.qz_attempts a
      join public.qz_profiles p on p.user_id = a.player_id
      cross join lateral (
        select floor(extract(epoch from a.submitted_at - a.started_at))::int as elapsed) e
     where a.contest_id = p_contest
       and a.submitted_at is not null
       and not a.is_late
  ) t
$$;

-- 출제자용 응시 목록과 이탈 횟수. 그 대회 출제자만 (FR-L5)
create or replace function public.qz_contest_attempts(p_contest uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare v_uid uuid := public.qz__uid();
begin
  if not exists (select 1 from public.qz_contests
                  where id = p_contest and setter_id = v_uid) then
    raise exception '막힘: 그 대회의 출제자만 볼 수 있습니다';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'attempt_id', a.id,
             'name', p.display_name,
             'started_at', a.started_at,
             'submitted_at', a.submitted_at,
             'is_late', a.is_late,
             'score', a.score,
             'leave_count', a.leave_count)
           order by a.started_at), '[]'::jsonb)
      from public.qz_attempts a
      join public.qz_profiles p on p.user_id = a.player_id
     where a.contest_id = p_contest);
end $$;

------------------------------------------------------------------------------
-- 실행 권한 (DESIGN D4)
------------------------------------------------------------------------------

revoke execute on function
  public.qz__uid(),
  public.qz__role(uuid),
  public.qz__lock_own_unstarted(uuid),
  public.qz__norm(text),
  public.qz__approval_error(text, text[], text, text, text, text),
  public.qz__check_question_input(text, text[], integer),
  public.qz_choose_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_contest_summary(uuid),
  public.qz_save_source(uuid, text),
  public.qz_add_question(uuid, text, text[], integer, text, text, text, text),
  public.qz_update_question(uuid, text, text[], integer, text, text, text),
  public.qz_delete_question(uuid),
  public.qz_approve_question(uuid),
  public.qz_unapprove_question(uuid),
  public.qz_start_attempt(uuid),
  public.qz_get_attempt(uuid),
  public.qz_submit_attempt(uuid, jsonb),
  public.qz_record_leave(uuid),
  public.qz_my_answers(uuid),
  public.qz_leaderboard(uuid),
  public.qz_contest_attempts(uuid)
from public, anon, authenticated;

grant execute on function
  public.qz_contest_summary(uuid),
  public.qz_leaderboard(uuid)
to anon, authenticated;

grant execute on function
  public.qz_choose_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_save_source(uuid, text),
  public.qz_add_question(uuid, text, text[], integer, text, text, text, text),
  public.qz_update_question(uuid, text, text[], integer, text, text, text),
  public.qz_delete_question(uuid),
  public.qz_approve_question(uuid),
  public.qz_unapprove_question(uuid),
  public.qz_start_attempt(uuid),
  public.qz_get_attempt(uuid),
  public.qz_submit_attempt(uuid, jsonb),
  public.qz_record_leave(uuid),
  public.qz_my_answers(uuid),
  public.qz_contest_attempts(uuid)
to authenticated;
