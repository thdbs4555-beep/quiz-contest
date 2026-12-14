import Link from "next/link";
import { redirect } from "next/navigation";
import { formatKst } from "@/lib/time";
import { sessionWithRole } from "@/lib/contest";
import { toResult } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Row = {
  position: number;
  body: string;
  my_choice: number | null;
  my_choice_text: string | null;
  correct_choice?: number;
  correct_choice_text?: string;
};
type My = {
  submitted: boolean;
  score?: number;
  is_late?: boolean;
  elapsed?: number;
  revealed: boolean;
  reveal_at: string;
  rows?: Row[];
};

export default async function MyAnswers({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await sessionWithRole();
  if (!user) redirect("/login");
  const { data, error } = await supabase.rpc("qz_my_answers", { p_contest: id });
  const my = data as My | null;
  const back = (
    <p>
      <Link href={`/contests/${id}`}>대회로 돌아가기</Link> ·{" "}
      <Link href={`/contests/${id}/leaderboard`} data-testid="leaderboard-link">
        순위표
      </Link>
    </p>
  );
  if (error || !my || !my.submitted) {
    return (
      <>
        <h1>내 답안</h1>
        <p data-testid="result">
          {error ? toResult(error.message) : !my ? "막힘: 이 대회에 응시하지 않았습니다" : "막힘: 아직 제출하지 않았습니다"}
        </p>
        {back}
      </>
    );
  }
  return (
    <>
      <h1>내 답안</h1>
      {!my.revealed && <p className="muted">정답은 {formatKst(my.reveal_at)}에 공개됩니다.</p>}
      {my.is_late && <p className="warn">제한 시간이 지나 제출되어 0점입니다.</p>}
      <section data-testid="my-answers">
        <p>
          점수 <strong data-testid="my-score">{my.score}</strong>점 · 걸린 시간 {my.elapsed}초
        </p>
        <table>
          <thead>
            <tr>
              <th>번호</th>
              <th>문항</th>
              <th>내 답</th>
              {my.revealed && <th>정답</th>}
            </tr>
          </thead>
          <tbody>
            {(my.rows ?? []).map((r) => (
              <tr key={r.position} data-testid="my-answer-row">
                <td>{r.position}</td>
                <td>{r.body}</td>
                <td data-testid="my-choice">{r.my_choice_text ?? "(고르지 않음)"}</td>
                {my.revealed && <td data-testid="correct-choice">{r.correct_choice_text}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {back}
    </>
  );
}
