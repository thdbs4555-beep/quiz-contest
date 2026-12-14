"use client";

import { createContest } from "@/app/actions";
import { ResultScope, useResultAction } from "@/components/Result";

function Inner() {
  const [action, pending] = useResultAction(createContest);
  return (
    <form action={action} className="card">
      <label htmlFor="contest-title">대회 이름</label>
      <input id="contest-title" name="title" type="text" required maxLength={100} data-testid="contest-title" />
      <label htmlFor="contest-starts">시작 시각(한국 시각)</label>
      <input id="contest-starts" name="starts" type="datetime-local" required data-testid="contest-starts" />
      <label htmlFor="contest-ends">종료 시각(한국 시각)</label>
      <input id="contest-ends" name="ends" type="datetime-local" required data-testid="contest-ends" />
      <p className="muted">시작은 지금 이후, 길이는 6분 이상 24시간 이하입니다.</p>
      <p>
        <button type="submit" data-testid="contest-save" disabled={pending}>
          저장
        </button>
      </p>
    </form>
  );
}

export default function NewContestForm() {
  return (
    <ResultScope>
      <Inner />
    </ResultScope>
  );
}
