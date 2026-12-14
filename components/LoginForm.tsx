"use client";

import { loginWithGithub, loginWithPassword } from "@/app/actions";
import { ResultScope, useResultAction } from "@/components/Result";

function Inner() {
  const [action, pending] = useResultAction(loginWithPassword);
  return (
    <section className="card">
      <h2>로그인</h2>
      <form action={loginWithGithub}>
        <button type="submit" data-testid="login-github">
          깃허브로 로그인
        </button>
      </form>
      <form action={action}>
        <label htmlFor="login-email">이메일</label>
        <input id="login-email" name="email" type="email" required data-testid="login-email" autoComplete="username" />
        <label htmlFor="login-password">비밀번호</label>
        <input
          id="login-password"
          name="password"
          type="password"
          required
          data-testid="login-password"
          autoComplete="current-password"
        />
        <p>
          <button type="submit" data-testid="login-submit" disabled={pending}>
            이메일로 로그인
          </button>
        </p>
      </form>
    </section>
  );
}

export default function LoginForm({ initial }: { initial?: string }) {
  return (
    <ResultScope initial={initial}>
      <Inner />
    </ResultScope>
  );
}
