"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toResult } from "@/lib/auth";
import { parseKst } from "@/lib/time";

export type ActionState = { result: string; at?: number };

const ok = (result: string): ActionState => ({ result, at: Date.now() });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

// ---------------------------------------------------------------- 인증

export async function loginWithPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(fd, "email").trim(),
    password: str(fd, "password"),
  });
  if (error) return ok("실패: 로그인하지 못했습니다(" + error.message + ")");
  revalidatePath("/", "layout");
  redirect("/");
}

export async function loginWithGithub() {
  const supabase = await createClient();
  const h = await headers();
  const origin =
    h.get("origin") ??
    `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=github");
  redirect(data.url);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function chooseRole(_: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_choose_role", {
    p_role: str(fd, "role"),
    p_display_name: str(fd, "display_name"),
  });
  if (error) return ok(toResult(error.message));
  // 머리글(layout)의 이름·역할을 새로 그린다
  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------- 대회

export async function createContest(_: ActionState, fd: FormData): Promise<ActionState> {
  const starts = parseKst(str(fd, "starts"));
  const ends = parseKst(str(fd, "ends"));
  if (!starts || !ends) return ok("막힘: 시각 형식이 잘못되었습니다(예: 2026-12-15T10:00)");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_create_contest", {
    p_title: str(fd, "title"),
    p_starts: starts.toISOString(),
    p_ends: ends.toISOString(),
  });
  if (error) return ok(toResult(error.message));
  revalidatePath("/");
  redirect(`/contests/${data}`);
}

export async function updateContest(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = str(fd, "contest_id");
  const starts = parseKst(str(fd, "starts"));
  const ends = parseKst(str(fd, "ends"));
  if (!starts || !ends) return ok("막힘: 시각 형식이 잘못되었습니다(예: 2026-12-15T10:00)");
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_update_contest", {
    p_id: id,
    p_title: str(fd, "title"),
    p_starts: starts.toISOString(),
    p_ends: ends.toISOString(),
  });
  if (error) return ok(toResult(error.message));
  revalidatePath(`/contests/${id}`);
  return ok("제출: 대회 정보를 고쳤습니다");
}

export async function saveSource(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = str(fd, "contest_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_save_source", { p_contest: id, p_text: str(fd, "source") });
  if (error) return ok(toResult(error.message));
  revalidatePath(`/contests/${id}`);
  return ok("제출: 자료를 저장했습니다");
}

// ---------------------------------------------------------------- 문항

export async function addQuestion(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = str(fd, "contest_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_add_question", {
    p_contest: id,
    p_body: str(fd, "body"),
    p_choices: [1, 2, 3, 4].map((n) => str(fd, `choice${n}`)),
    p_correct: Number(str(fd, "correct")),
    p_criterion: str(fd, "criterion"),
    p_evidence: str(fd, "evidence"),
    p_evidence_source: str(fd, "evidence_source"),
    p_origin: str(fd, "origin") === "ai" ? "ai" : "manual",
  });
  if (error) return ok(toResult(error.message));
  revalidatePath(`/contests/${id}`);
  return ok("제출: 문항을 초안으로 저장했습니다");
}

export async function questionOp(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = str(fd, "contest_id");
  const qid = str(fd, "question_id");
  const op = str(fd, "op");
  const fn =
    op === "approve"
      ? "qz_approve_question"
      : op === "unapprove"
        ? "qz_unapprove_question"
        : op === "delete"
          ? "qz_delete_question"
          : null;
  if (!fn) return ok("막힘: 알 수 없는 동작입니다");
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_id: qid });
  if (error) return ok(toResult(error.message));
  revalidatePath(`/contests/${id}`);
  const done = op === "approve" ? "승인했습니다" : op === "unapprove" ? "승인을 취소했습니다" : "삭제했습니다";
  return ok("제출: 문항을 " + done);
}

// ---------------------------------------------------------------- 응시

export async function startAttempt(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = str(fd, "contest_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("qz_start_attempt", { p_contest: id });
  if (error) return ok(toResult(error.message));
  redirect(`/contests/${id}/attempt`);
}

export async function submitAnswers(
  attemptId: string,
  contestId: string,
  answers: { question_id: string; choice: number | null }[],
): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_submit_attempt", {
    p_attempt: attemptId,
    p_answers: answers,
  });
  if (error) return ok(toResult(error.message));
  // revalidatePath를 부르지 않는다: 부르면 응시 화면이 서버에서 다시 그려져
  // result의 「제출」 대신 제출된 응시용 「막힘」 화면으로 바뀐다(report/evidence/bug1).
  // 대회·내 답안 화면은 force-dynamic이라 다음 방문 때 새 값을 읽는다.
  void contestId;
  const r = data as { status: string; score: number; elapsed: number };
  if (r.status === "late")
    return ok(`지각: 제한 시간(5분)이 지나 제출되었습니다. 0점으로 처리됩니다(걸린 시간 ${r.elapsed}초)`);
  return ok(`제출: 답안을 제출했습니다(걸린 시간 ${r.elapsed}초)`);
}

export async function recordLeave(attemptId: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_record_leave", { p_attempt: attemptId });
  if (error) return null;
  return data as number;
}
