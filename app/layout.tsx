import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import "./globals.css";

export const metadata: Metadata = {
  title: "퀴즈 대회",
  description: "공정한 온라인 퀴즈 대회",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <header className="site">
          <Link href="/">퀴즈 대회</Link>
        </header>
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
