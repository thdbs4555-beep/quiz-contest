import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user } = await getSession();
  if (user) redirect("/");
  const { error } = await searchParams;
  return (
    <>
      <h1>로그인</h1>
      <LoginForm initial={error ? "실패: 깃허브 로그인을 마치지 못했습니다. 다시 시도해 주세요" : ""} />
    </>
  );
}
