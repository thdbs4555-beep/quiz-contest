// PGlite로 db/migrations/*.sql을 적용하고 핵심 규칙을 시험한다.
// Supabase의 auth 스키마·역할은 흉내만 낸다(stub).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIG = process.argv[2] ?? new URL("../../db/migrations", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra); }
};

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
for (const f of ["001_tables.sql", "002_rls_grants.sql", "003_functions.sql"]) {
  try { await db.exec(readFileSync(`${MIG}/${f}`, "utf8")); console.log("APPLIED", f); }
  catch (e) { console.log("APPLY ERROR", f, e.message); process.exit(1); }
}

const U = {
  S1: "00000000-0000-0000-0000-0000000000a1", S2: "00000000-0000-0000-0000-0000000000a2",
  P1: "00000000-0000-0000-0000-0000000000b1", P2: "00000000-0000-0000-0000-0000000000b2",
  P3: "00000000-0000-0000-0000-0000000000b3",
};
for (const id of Object.values(U)) await db.query("insert into auth.users(id) values ($1)", [id]);

// who: 사용자 키 또는 'anon'. 결과 rows 또는 {error}
async function as(who, sql, params = []) {
  await db.exec("reset role");
  if (who === "anon") { await db.exec("set role anon; select set_config('request.jwt.claim.sub','',false)"); }
  else { await db.query("select set_config('request.jwt.claim.sub',$1,false)", [U[who]]); await db.exec("set role authenticated"); }
  try { const r = await db.query(sql, params); return r.rows; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec("reset role"); }
}
const su = async (sql, p = []) => (await db.query(sql, p)).rows;
const blocked = (r) => r && r.error !== undefined;
const msg = (r) => (r && r.error) || JSON.stringify(r);

// 역할
ok("S1 역할 선택", !blocked(await as("S1", "select public.qz_choose_role('setter','출제자1')")));
ok("S2 역할 선택", !blocked(await as("S2", "select public.qz_choose_role('setter','출제자2')")));
for (const p of ["P1", "P2", "P3"]) await as(p, `select public.qz_choose_role('player','응시자${p[1]}')`);
let r = await as("S1", "select public.qz_choose_role('player','바꿈')");
ok("역할 재선택 막힘", blocked(r) && msg(r).includes("막힘"), msg(r));
r = await as("S1", "update public.qz_profiles set role='player' where user_id=auth.uid()");
ok("profiles 직접 UPDATE 막힘", blocked(r), msg(r));
r = await as("anon", "select public.qz_choose_role('setter','x')");
ok("anon 역할 선택 막힘", blocked(r), msg(r));

// 대회 개최
r = await as("P1", "select public.qz_create_contest('x', now()+interval '1 hour', now()+interval '2 hour')");
ok("응시자 개최 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_create_contest('x', now()-interval '1 minute', now()+interval '1 hour')");
ok("과거 시작 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_create_contest('x', now()+interval '1 hour', now()+interval '65 minutes')");
ok("5분 길이 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_create_contest('x', now()+interval '1 hour', now()+interval '25 hour 1 minute')");
ok("24시간 초과 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_create_contest('대회A', now()+interval '1 hour', now()+interval '1 hour 6 minutes') as id");
ok("6분 대회 개최", !blocked(r), msg(r));
const C = r[0].id;
r = await as("anon", "select public.qz_create_contest('x', now()+interval '1 hour', now()+interval '2 hour')");
ok("anon 개최 막힘", blocked(r), msg(r));
r = await as("P1", "insert into public.qz_contests(setter_id,title,starts_at,ends_at) values (auth.uid(),'x',now()+interval '1 hour',now()+interval '2 hour')");
ok("contests 직접 INSERT 막힘", blocked(r), msg(r));

// 자료와 문항
const SRC = "서울은 대한민국의 수도이다.\r\n한강은 서울을 지난다. 가장 높은 산은 한라산이다(2024년 기준).";
ok("자료 저장", !blocked(await as("S1", "select public.qz_save_source($1,$2)", [C, SRC])));
r = await as("S2", "select public.qz_save_source($1,'남의 자료')", [C]);
ok("남의 대회 자료 저장 막힘", blocked(r), msg(r));
const addQ = (who, body, ch, cor, crit, ev, evs) => as(who,
  "select public.qz_add_question($1,$2,$3::text[],$4,$5,$6,$7) as id", [C, body, ch, cor, crit, ev, evs]);
const good = [];
for (let i = 1; i <= 5; i++) {
  r = await addQ("S1", `문항${i}: 대한민국의 수도는?`, [`서울${i}`, "부산", "대구", "광주"], 1, "", "서울은 대한민국의 수도이다.", "교과서");
  good.push(r[0].id);
}
const qSup = (await addQ("S1", "가장 높은 산은?", ["한라산", "지리산", "설악산", "북한산"], 1, "", "가장 높은 산은 한라산이다(2024년 기준).", "지도"))[0].id;
const qNoEv = (await addQ("S1", "한강은?", ["강", "산", "들", "바다"], 1, "", "한강은 부산을 지난다.", "지도"))[0].id;
const qNoSrc = (await addQ("S1", "한강은?", ["강", "산", "들", "바다"], 1, "", "한강은 서울을 지난다.", "  "))[0].id;
const qDup = (await addQ("S1", "한강은?", ["강", " 강 ", "들", "바다"], 1, "", "한강은 서울을 지난다.", "지도"))[0].id;
const qMultiLine = (await addQ("S1", "줄바꿈 근거", ["a", "b", "c", "d"], 1, "", "서울은 대한민국의 수도이다. 한강은 서울을 지난다.", "지도"))[0].id;
r = await addQ("S2", "남의 문항", ["a", "b", "c", "d"], 1, "", "", "");
ok("남의 대회 문항 추가 막힘", blocked(r), msg(r));
r = await addQ("S1", "빈 선택지", ["a", " ", "c", "d"], 1, "", "", "");
ok("빈 선택지 막힘", blocked(r), msg(r));
r = await addQ("S1", "정답 5", ["a", "b", "c", "d"], 5, "", "", "");
ok("정답 5 막힘", blocked(r), msg(r));

r = await as("S1", "select public.qz_approve_question($1)", [qSup]);
ok("최상급+기준 없음 승인 막힘", blocked(r) && msg(r).includes("판단 기준"), msg(r));
r = await as("S1", "select public.qz_approve_question($1)", [qNoEv]);
ok("자료에 없는 근거 승인 막힘", blocked(r) && msg(r).includes("자료"), msg(r));
r = await as("S1", "select public.qz_approve_question($1)", [qNoSrc]);
ok("출처 없음 승인 막힘", blocked(r) && msg(r).includes("출처"), msg(r));
r = await as("S1", "select public.qz_approve_question($1)", [qDup]);
ok("선택지 중복 승인 막힘", blocked(r) && msg(r).includes("선택지"), msg(r));
r = await as("S1", "select public.qz_approve_question($1)", [qMultiLine]);
ok("CRLF 걸친 근거는 승인됨", !blocked(r), msg(r));
await as("S1", "select public.qz_delete_question($1)", [qMultiLine]);
r = await as("S2", "select public.qz_approve_question($1)", [good[0]]);
ok("남의 문항 승인 막힘", blocked(r), msg(r));
r = await as("S1", "update public.qz_questions set approved=true where id=$1", [qSup]);
ok("questions 직접 UPDATE 막힘", blocked(r), msg(r));
for (const q of good) await as("S1", "select public.qz_approve_question($1)", [q]);
r = await as("S1", "select public.qz_approve_question($1)", [good[0]]);
ok("이미 승인 문항 재승인 막힘", blocked(r), msg(r));

// 읽기 범위
r = await as("P1", "select * from public.qz_questions");
ok("응시자 questions 0행", !blocked(r) && r.length === 0, msg(r));
r = await as("anon", "select * from public.qz_questions");
ok("anon questions 권한 없음", blocked(r), msg(r));
r = await as("P1", "select * from public.qz_contest_sources");
ok("응시자 sources 0행", !blocked(r) && r.length === 0, msg(r));
r = await as("S2", "select * from public.qz_questions");
ok("다른 출제자 questions 0행", !blocked(r) && r.length === 0, msg(r));
r = await as("S1", "select * from public.qz_questions");
ok("출제자 자기 문항 읽음", !blocked(r) && r.length === 9, msg(r));
r = await as("anon", "select public.qz_contest_summary() as s");
ok("anon 대회 요약", !blocked(r) && r[0].s.length === 1 && r[0].s[0].approved_count === 5 && !JSON.stringify(r).includes("correct"), msg(r));

// 시작 전 응시 막힘
r = await as("P1", "select public.qz_start_attempt($1)", [C]);
ok("시작 전 응시 막힘", blocked(r), msg(r));

// 대회 시작으로 옮김(시험용)
await su("update public.qz_contests set starts_at=now()-interval '1 minute', ends_at=now()+interval '5 minutes' where id=$1", [C]);
r = await as("S1", "select public.qz_unapprove_question($1)", [good[0]]);
ok("시작 뒤 승인 취소 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_approve_question($1)", [qSup]);
ok("시작 뒤 승인 막힘", blocked(r) && msg(r).includes("시작"), msg(r));
r = await as("S1", "select public.qz_update_contest($1,'x',now()+interval '1 hour',now()+interval '2 hour')", [C]);
ok("시작 뒤 시각 수정 막힘", blocked(r), msg(r));
r = await addQ("S1", "늦은 문항", ["a", "b", "c", "d"], 1, "", "", "");
ok("시작 뒤 문항 추가 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_start_attempt($1)", [C]);
ok("출제자 응시 막힘", blocked(r), msg(r));

// 응시
r = await as("P1", "select public.qz_start_attempt($1) as id", [C]);
ok("P1 응시 시작", !blocked(r), msg(r));
const A1 = r[0].id;
r = await as("P1", "select public.qz_start_attempt($1)", [C]);
ok("두 번째 응시 막힘", blocked(r), msg(r));
r = await as("P1", "insert into public.qz_attempts(contest_id,player_id) values ($1,auth.uid())", [C]);
ok("attempts 직접 INSERT 막힘", blocked(r), msg(r));
r = await as("P1", "select public.qz_get_attempt($1) as a", [C]);
const att = r[0].a;
ok("get_attempt 5문항, 정답 없음", att.questions.length === 5 && !JSON.stringify(att).includes("correct"), msg(r));
const orders = (await su("select choice_order::text from public.qz_attempt_items where attempt_id=$1", [A1])).map(x => x.choice_order);
ok("선택지 순서가 문항마다 섞임(5개 모두 같지 않음)", new Set(orders).size > 1, orders.join(" "));

// 남의 응시 조작
r = await as("P2", "select public.qz_record_leave($1)", [A1]);
ok("남의 응시 이탈 기록 막힘", blocked(r), msg(r));
r = await as("P1", "select public.qz_record_leave($1) as n", [A1]);
ok("내 이탈 기록 1", !blocked(r) && r[0].n === 1, msg(r));
r = await as("P1", "update public.qz_attempts set score=99 where id=$1", [A1]);
ok("attempts 직접 UPDATE 막힘", blocked(r), msg(r));

// 제출: 4문항 정답(원래 번호 1), 1문항 오답
const ans = att.questions.map((q, i) => ({ question_id: q.question_id, choice: i === 0 ? 2 : 1 }));
r = await as("P2", "select public.qz_submit_attempt($1,$2)", [A1, JSON.stringify(ans)]);
ok("남의 응시 제출 막힘", blocked(r), msg(r));
r = await as("P1", "select public.qz_submit_attempt($1,$2)", [A1, JSON.stringify([{ question_id: att.questions[0].question_id, choice: 7 }])]);
ok("범위 밖 선택지 막힘", blocked(r), msg(r));
r = await as("P1", "select public.qz_submit_attempt($1,$2)", [A1, JSON.stringify([{ question_id: qSup, choice: 1 }])]);
ok("응시 밖 문항 막힘", blocked(r), msg(r));
r = await as("P1", "select public.qz_submit_attempt($1,$2) as s", [A1, JSON.stringify(ans)]);
ok("P1 제출 4점", !blocked(r) && r[0].s.status === "submitted" && r[0].s.score === 4, msg(r));
r = await as("P1", "select public.qz_submit_attempt($1,$2)", [A1, JSON.stringify(ans)]);
ok("재제출 막힘", blocked(r), msg(r));
r = await as("P1", "update public.qz_responses set choice=1 where attempt_id=$1", [A1]);
ok("responses 직접 UPDATE 막힘", blocked(r), msg(r));
r = await as("P1", "select public.qz_record_leave($1)", [A1]);
ok("제출 뒤 이탈 기록 막힘", blocked(r), msg(r));

// P2 지각
r = await as("P2", "select public.qz_start_attempt($1) as id", [C]);
const A2 = r[0].id;
await su("update public.qz_attempts set started_at=now()-interval '5 minutes 15 seconds' where id=$1", [A2]);
r = await as("P2", "select public.qz_get_attempt($1) as a", [C]);
ok("제한 시간 뒤에도 문항 반환", r[0].a.questions.length === 5 && r[0].a.submitted === false, msg(r));
const ans2 = r[0].a.questions.map(q => ({ question_id: q.question_id, choice: 1 }));
r = await as("P2", "select public.qz_submit_attempt($1,$2) as s", [A2, JSON.stringify(ans2)]);
ok("지각 제출 0점", !blocked(r) && r[0].s.status === "late" && r[0].s.score === 0, msg(r));

// P3 동점 (P1과 같은 점수·같은 시간)
r = await as("P3", "select public.qz_start_attempt($1) as id", [C]);
const A3 = r[0].id;
r = await as("P3", "select public.qz_get_attempt($1) as a", [C]);
const ans3 = r[0].a.questions.map((q, i) => ({ question_id: q.question_id, choice: i === 0 ? 3 : 1 }));
await as("P3", "select public.qz_submit_attempt($1,$2)", [A3, JSON.stringify(ans3)]);
await su(`update public.qz_attempts a3 set started_at=a1.started_at, submitted_at=a1.submitted_at
          from public.qz_attempts a1 where a3.id=$1 and a1.id=$2`, [A3, A1]);

r = await as("anon", "select public.qz_leaderboard($1) as l", [C]);
const lb = r[0].l;
ok("순위표: 지각 제외 2행, 동점 1,1", lb.length === 2 && lb[0].rank === 1 && lb[1].rank === 1, JSON.stringify(lb));
ok("순위표에 이메일·id 없음", Object.keys(lb[0]).sort().join() === "elapsed,name,rank,score", JSON.stringify(lb[0]));

// 내 답안: 공개 전
r = await as("P1", "select public.qz_my_answers($1) as m", [C]);
ok("공개 전 정답 없음", r[0].m.score === 4 && !JSON.stringify(r[0].m).includes("correct_choice"), msg(r));
r = await as("P2", "select * from public.qz_responses where attempt_id=$1", [A1]);
ok("남의 답안 0행", !blocked(r) && r.length === 0, msg(r));
r = await as("P1", "select public.qz_contest_attempts($1)", [C]);
ok("응시자는 응시 목록 막힘", blocked(r), msg(r));
r = await as("S2", "select public.qz_contest_attempts($1)", [C]);
ok("다른 출제자 응시 목록 막힘", blocked(r), msg(r));
r = await as("S1", "select public.qz_contest_attempts($1) as l", [C]);
ok("출제자 응시 목록 3행, 이탈 1", r[0].l.length === 3 && r[0].l.some(x => x.leave_count === 1), msg(r));

// 공개 뒤
await su("update public.qz_contests set starts_at=now()-interval '20 minutes', ends_at=now()-interval '5 minutes 1 second' where id=$1", [C]);
r = await as("P1", "select public.qz_my_answers($1) as m", [C]);
ok("공개 뒤 정답 보임", JSON.stringify(r[0].m).includes("correct_choice"), msg(r));

// 종료 뒤 응시 시작 막힘(새 응시자 없음 → P? 대신 새 사용자)
await su("insert into auth.users(id) values ('00000000-0000-0000-0000-0000000000b4')");
U.P4 = "00000000-0000-0000-0000-0000000000b4";
await as("P4", "select public.qz_choose_role('player','응시자4')");
r = await as("P4", "select public.qz_start_attempt($1)", [C]);
ok("종료 뒤 응시 막힘", blocked(r), msg(r));

// 함수 실행 권한
const anonFns = await su(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'qz%' and has_function_privilege('anon', p.oid, 'execute') order by 1`);
ok("anon 실행 가능 함수 = contest_summary, leaderboard", anonFns.map(x => x.proname).join() === "qz_contest_summary,qz_leaderboard", anonFns.map(x => x.proname).join());
const grants = await su(`select grantee, table_name, privilege_type from information_schema.role_table_grants
  where table_schema='public' and table_name like 'qz%' and grantee in ('anon','authenticated') order by 1,2,3`);
ok("테이블 권한은 SELECT뿐", grants.every(g => g.privilege_type === "SELECT"), JSON.stringify(grants));
console.log(grants.map(g => `${g.grantee} ${g.table_name} ${g.privilege_type}`).join("\n"));

console.log(`\n결과: PASS ${pass}, FAIL ${fail}`);
