import Link from "next/link";
import { notFound } from "next/navigation";
import { formatKst, toKstInput } from "@/lib/time";
import { loadSummaries, sessionWithRole, statusOf } from "@/lib/contest";
import SetterPanel, { type Question, type AttemptRow } from "./SetterPanel";
import PlayerPanel from "./PlayerPanel";

export const dynamic = "force-dynamic";

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user, profile } = await sessionWithRole();
  const [c] = await loadSummaries(id);
  if (!c) notFound();
  const status = statusOf(c);
  const isOwner = !!user && profile?.role === "setter" && c.setter_id === user.id;

  let setter: { source: string; questions: Question[]; attempts: AttemptRow[] } | null = null;
  if (isOwner) {
    const [{ data: src }, { data: qs }, { data: at }] = await Promise.all([
      supabase.from("qz_contest_sources").select("source_text").eq("contest_id", id).maybeSingle(),
      supabase
        .from("qz_questions")
        .select("id, body, choices, correct_choice, approved, criterion, evidence, evidence_source, origin")
        .eq("contest_id", id)
        .order("created_at"),
      supabase.rpc("qz_contest_attempts", { p_contest: id }),
    ]);
    setter = {
      source: (src?.source_text as string) ?? "",
      questions: (qs as Question[]) ?? [],
      attempts: (at as AttemptRow[]) ?? [],
    };
  }

  let attempt: { submitted: boolean } | null = null;
  if (profile?.role === "player") {
    const { data } = await supabase.rpc("qz_get_attempt", { p_contest: id });
    attempt = (data as { submitted: boolean } | null) ?? null;
  }

  return (
    <>
      <h1>{c.title}</h1>
      <p>
        <span className="badge">{status}</span> {formatKst(c.starts_at)} ~ {formatKst(c.ends_at)}
        <br />
        <span className="muted">
          승인 문항 {c.approved_count}개 · 정답 공개 {formatKst(c.reveal_at)}
        </span>
      </p>
      <p>
        <Link href={`/contests/${id}/leaderboard`} data-testid="leaderboard-link">
          순위표
        </Link>
      </p>
      {isOwner && setter ? (
        <SetterPanel
          contestId={id}
          title={c.title}
          startsInput={toKstInput(c.starts_at)}
          endsInput={toKstInput(c.ends_at)}
          started={status !== "시작 전"}
          source={setter.source}
          questions={setter.questions}
          attempts={setter.attempts}
        />
      ) : profile?.role === "player" ? (
        <PlayerPanel contestId={id} status={status} attempt={attempt} approvedCount={c.approved_count} />
      ) : !user ? (
        <p className="muted">
          응시하려면 <Link href="/login">로그인</Link>하세요.
        </p>
      ) : (
        <p className="muted">이 대회의 출제자만 문항을 관리할 수 있습니다.</p>
      )}
    </>
  );
}
