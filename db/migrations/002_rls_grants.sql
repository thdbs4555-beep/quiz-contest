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
