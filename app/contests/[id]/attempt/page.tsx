import Link from "next/link";
import { redirect } from "next/navigation";
import { sessionWithRole } from "@/lib/contest";
import AttemptView, { type AttemptData } from "./AttemptView";

export const dynamic = "force-dynamic";

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await sessionWithRole();
  if (!user) redirect("/login");
  if (profile?.role !== "player") {
    return <p data-testid="result">막힘: 응시자만 응시할 수 있습니다</p>;
  }
  const { data } = await supabase.rpc("qz_get_attempt", { p_contest: id });
  const a = data as AttemptData | null;
  if (!a) redirect(`/contests/${id}`);
  if (a.submitted) {
    return (
      <>
        <h1>응시</h1>
        <p data-testid="result">막힘: 이미 제출한 응시입니다</p>
        <p>
          <Link href={`/contests/${id}/my`} data-testid="my-answers-link">
            내 답안 보기
          </Link>
        </p>
      </>
    );
  }
  return <AttemptView contestId={id} a={a} />;
}
