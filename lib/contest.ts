import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export type Summary = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  reveal_at: string;
  setter_id: string;
  approved_count: number;
  now: string;
};

export function statusOf(c: Summary): "시작 전" | "진행 중" | "종료" {
  const now = new Date(c.now).getTime();
  if (now < new Date(c.starts_at).getTime()) return "시작 전";
  if (now < new Date(c.ends_at).getTime()) return "진행 중";
  return "종료";
}

// 로그인했는데 역할이 없으면 온보딩으로 보낸다
export async function sessionWithRole() {
  const s = await getSession();
  if (s.user && !s.profile) redirect("/onboarding");
  return s;
}

export async function loadSummaries(id?: string): Promise<Summary[]> {
  const { supabase } = await getSession();
  const { data } = await supabase.rpc("qz_contest_summary", id ? { p_id: id } : {});
  return (data as Summary[] | null) ?? [];
}
