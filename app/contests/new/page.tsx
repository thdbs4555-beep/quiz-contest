import { redirect } from "next/navigation";
import { sessionWithRole } from "@/lib/contest";
import NewContestForm from "./NewContestForm";

export const dynamic = "force-dynamic";

export default async function NewContest() {
  const { user, profile } = await sessionWithRole();
  if (!user) redirect("/login");
  return (
    <>
      <h1>새 대회 열기</h1>
      {profile?.role !== "setter" ? (
        <p data-testid="result">막힘: 출제자만 대회를 열 수 있습니다</p>
      ) : (
        <NewContestForm />
      )}
    </>
  );
}
