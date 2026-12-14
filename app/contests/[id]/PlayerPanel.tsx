"use client";

import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { ResultScope, useResultAction } from "@/components/Result";

type Props = {
  contestId: string;
  status: string;
  attempt: { submitted: boolean } | null;
  approvedCount: number;
};

function Inner({ contestId, status, attempt }: Props) {
  const [action, pending] = useResultAction(startAttempt);
  return (
    <section className="card">
      {attempt && !attempt.submitted ? (
        // 이어 풀기 단추에는 start-attempt 표지를 붙이지 않는다(CLAUDE.md 6번)
        <p>
          <Link href={`/contests/${contestId}/attempt`} className="button">
            이어 풀기
          </Link>
        </p>
      ) : !attempt ? (
        <form action={action}>
          <input type="hidden" name="contest_id" value={contestId} />
          <button type="submit" data-testid="start-attempt" disabled={pending || status !== "진행 중"}>
            응시 시작
          </button>
          {status !== "진행 중" && <span className="muted"> 진행 중인 대회만 응시할 수 있습니다.</span>}
        </form>
      ) : (
        <p className="muted">이미 제출했습니다.</p>
      )}
      <p>
        <Link href={`/contests/${contestId}/my`} data-testid="my-answers-link">
          내 답안
        </Link>
      </p>
    </section>
  );
}

export default function PlayerPanel(props: Props) {
  return (
    <ResultScope>
      <Inner {...props} />
    </ResultScope>
  );
}
