// 공고 2.6.9항: 모든 화면 아래(비로그인 첫 화면 포함)에 build-sha와 submitter.
// NEXT_PUBLIC_* 값은 빌드 때 코드에 들어간다. Vercel이 커밋 번호를 자동으로 넣는다.
export default function Footer() {
  const sha = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "local";
  const submitter = process.env.NEXT_PUBLIC_SUBMITTER ?? "";
  return (
    <footer className="site">
      <span>
        커밋 <span data-testid="build-sha">{sha}</span>
      </span>
      <span data-testid="submitter">{submitter}</span>
    </footer>
  );
}
