import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import OnboardingForm from "./OnboardingForm";

export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const { user, profile } = await getSession();
  if (!user) redirect("/login");
  if (profile) redirect("/");
  return (
    <>
      <h1>역할 고르기</h1>
      <p>처음 로그인했습니다. 표시 이름과 역할을 정해 주세요. <strong>역할은 한 번 정하면 바꿀 수 없습니다.</strong></p>
      <OnboardingForm />
    </>
  );
}
