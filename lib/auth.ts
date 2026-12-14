import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Profile = { user_id: string; display_name: string; role: "setter" | "player" };

// 로그인한 사용자와 프로필(역할). 프로필은 RLS로 자기 행만 보인다.
export async function getSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user ?? null;
  let profile: Profile | null = null;
  if (user) {
    const { data: p } = await supabase
      .from("qz_profiles")
      .select("user_id, display_name, role")
      .eq("user_id", user.id)
      .maybeSingle();
    profile = (p as Profile | null) ?? null;
  }
  return { supabase, user, profile };
}

// DB 함수가 던진 메시지를 result 문구로. 첫 낱말이 막힘/실패가 아니면 「실패: 」를 붙인다.
export function toResult(message: string | undefined | null): string {
  const m = (message ?? "").trim() || "알 수 없는 오류";
  if (/^(제출|지각|막힘|실패)/.test(m)) return m;
  return "실패: " + m;
}
