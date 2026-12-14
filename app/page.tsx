import Link from "next/link";
import LoginForm from "@/components/LoginForm";
import { formatKst } from "@/lib/time";
import { loadSummaries, sessionWithRole, statusOf } from "@/lib/contest";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { user, profile } = await sessionWithRole();
  const contests = await loadSummaries();
  return (
    <>
      <h1>퀴즈 대회</h1>
      {!user && <LoginForm />}
      {profile?.role === "setter" && (
        <p>
          <Link href="/contests/new" data-testid="contest-new">
            새 대회 열기
          </Link>
        </p>
      )}
      <h2>대회 목록</h2>
      {contests.length === 0 ? (
        <p className="muted">아직 대회가 없습니다.</p>
      ) : (
        <ul className="list">
          {contests.map((c) => (
            <li key={c.id}>
              <Link href={`/contests/${c.id}`} data-testid="contest-link">
                {c.title}
              </Link>{" "}
              <span className="badge">{statusOf(c)}</span>
              <br />
              <span className="muted">
                {formatKst(c.starts_at)} ~ {formatKst(c.ends_at)} · 승인 문항 {c.approved_count}개
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
