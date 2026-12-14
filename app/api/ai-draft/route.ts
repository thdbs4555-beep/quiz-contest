import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toResult } from "@/lib/auth";
import { draftQuestions } from "@/lib/openrouter";

const FAIL = "실패: AI 초안을 만들지 못했습니다. 아래 칸에 직접 문항을 넣으세요.";

// DESIGN 7장. 권한 판정은 DB 함수(qz_save_source = 소유자·시작 전)가 먼저 한다.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ result: "막힘: 로그인이 필요합니다" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const contestId = typeof body?.contest_id === "string" ? body.contest_id : "";
  const source = typeof body?.source === "string" ? body.source : "";

  const { error: saveErr } = await supabase.rpc("qz_save_source", { p_contest: contestId, p_text: source });
  if (saveErr) return NextResponse.json({ result: toResult(saveErr.message) }, { status: 403 });
  if (!source.trim()) return NextResponse.json({ result: "막힘: 대회 자료를 먼저 입력하세요" }, { status: 400 });

  const drafts = await draftQuestions(source);
  if (!drafts) return NextResponse.json({ result: FAIL }, { status: 502 });

  let saved = 0;
  for (const d of drafts) {
    const { error } = await supabase.rpc("qz_add_question", {
      p_contest: contestId,
      p_body: d.body,
      p_choices: d.choices,
      p_correct: d.correct,
      p_criterion: d.criterion,
      p_evidence: d.evidence,
      p_evidence_source: d.evidence_source,
      p_origin: "ai",
    });
    if (!error) saved++;
  }
  if (saved === 0) return NextResponse.json({ result: FAIL }, { status: 502 });
  return NextResponse.json({ result: `제출: AI 초안 ${saved}개를 저장했습니다. 확인한 뒤 승인하세요`, count: saved });
}
