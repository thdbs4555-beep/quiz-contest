import Link from "next/link";
import { notFound } from "next/navigation";
import { loadSummaries } from "@/lib/contest";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Row = { rank: number; name: string; score: number; elapsed: number };

export default async function Leaderboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [c] = await loadSummaries(id);
  if (!c) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("qz_leaderboard", { p_contest: id });
  const rows = (data as Row[] | null) ?? [];
  return (
    <>
      <h1>{c.title} 순위표</h1>
      <p className="muted">제한 시간 안에 제출한 응시만 보입니다. 점수가 같으면 걸린 시간(초)이 짧은 쪽이 앞섭니다.</p>
      <table>
        <thead>
          <tr>
            <th>순위</th>
            <th>이름</th>
            <th>점수</th>
            <th>걸린 시간(초)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} data-testid="leaderboard-row">
              <td data-testid="rank">{r.rank}</td>
              <td data-testid="name">{r.name}</td>
              <td data-testid="score">{r.score}</td>
              <td data-testid="elapsed">{r.elapsed}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="muted">아직 순위가 없습니다.</p>}
      <p>
        <Link href={`/contests/${id}`}>대회로 돌아가기</Link>
      </p>
    </>
  );
}
