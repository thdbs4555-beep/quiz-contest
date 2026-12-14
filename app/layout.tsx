import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import { getSession } from "@/lib/auth";
import { logout } from "@/app/actions";
import "./globals.css";

export const metadata: Metadata = {
  title: "퀴즈 대회",
  description: "공정한 온라인 퀴즈 대회",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { user, profile } = await getSession().catch(() => ({ user: null, profile: null }));
  return (
    <html lang="ko">
      <body>
        <header className="site">
          <Link href="/">퀴즈 대회</Link>
          {user ? (
            <span className="who">
              {profile ? `${profile.display_name} (${profile.role === "setter" ? "출제자" : "응시자"})` : user.email}
              <form action={logout} style={{ display: "inline", marginLeft: "0.75rem" }}>
                <button type="submit" data-testid="logout">
                  로그아웃
                </button>
              </form>
            </span>
          ) : (
            <Link href="/login">로그인</Link>
          )}
        </header>
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
