import Link from "next/link";
import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { formatKst } from "@/lib/time";
import { loadSummaries, sessionWithRole, statusOf } from "@/lib/contest";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  // Supabase가 허용 목록에 없는 redirect_to 대신 Site URL(첫 화면)로 ?code= 를 붙여 돌려보내는 경우를 받는다
  const { code } = await searchParams;
  if (code && /^[0-9a-zA-Z-]{8,}$/.test(code)) redirect(`/auth/callback?code=${encodeURIComponent(code)}`);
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
