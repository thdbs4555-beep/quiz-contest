"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addQuestion, questionOp, saveSource, updateContest } from "@/app/actions";
import { ResultScope, useResultAction, useSetResult } from "@/components/Result";

export type Question = {
  id: string;
  body: string;
  choices: string[];
  correct_choice: number;
  approved: boolean;
  criterion: string;
  evidence: string;
  evidence_source: string;
  origin: string;
};

export type AttemptRow = {
  attempt_id: string;
  name: string;
  started_at: string;
  submitted_at: string | null;
  is_late: boolean;
  score: number | null;
  leave_count: number;
};

type Props = {
  contestId: string;
  title: string;
  startsInput: string;
  endsInput: string;
  started: boolean;
  source: string;
  questions: Question[];
  attempts: AttemptRow[];
};

function ContestEdit({ contestId, title, startsInput, endsInput, started }: Props) {
  const [action, pending] = useResultAction(updateContest);
  if (started) return <p className="muted">대회가 시작되어 대회 정보·자료·문항을 더는 바꿀 수 없습니다.</p>;
  return (
    <details className="card">
      <summary>대회 이름·시각 고치기</summary>
      <form action={action}>
        <input type="hidden" name="contest_id" value={contestId} />
        <label htmlFor="edit-title">대회 이름</label>
        <input id="edit-title" name="title" type="text" defaultValue={title} required maxLength={100} />
        <label htmlFor="edit-starts">시작 시각(한국 시각)</label>
        <input id="edit-starts" name="starts" type="datetime-local" defaultValue={startsInput} required />
        <label htmlFor="edit-ends">종료 시각(한국 시각)</label>
        <input id="edit-ends" name="ends" type="datetime-local" defaultValue={endsInput} required />
        <p>
          <button type="submit" disabled={pending}>
            고치기
          </button>
        </p>
      </form>
    </details>
  );
}

function SourceForm({ contestId, source, started }: Props) {
  const [action, pending] = useResultAction(saveSource);
  return (
    <form action={action} className="card">
      <h3>대회 자료</h3>
      <input type="hidden" name="contest_id" value={contestId} />
      <textarea name="source" defaultValue={source} data-testid="source-text" maxLength={20000} rows={8} />
      <p>
        <button type="submit" data-testid="source-save" disabled={pending || started}>
          자료 저장
        </button>
      </p>
    </form>
  );
}

function QuestionForm({ contestId, started }: Props) {
  const [action, pending] = useResultAction(addQuestion);
  const setResult = useSetResult();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [aiBusy, setAiBusy] = useState(false);

  async function aiDraft() {
    setAiBusy(true);
    const fail = "실패: AI 초안을 만들지 못했습니다. 아래 칸에 직접 문항을 넣으세요.";
    try {
      const src = document.querySelector<HTMLTextAreaElement>('[data-testid="source-text"]')?.value ?? "";
      const res = await fetch("/api/ai-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contest_id: contestId, source: src }),
      });
      const j = await res.json().catch(() => null);
      setResult((j?.result as string) || fail);
      if (res.ok) router.refresh();
      else formRef.current?.scrollIntoView({ behavior: "smooth" });
    } catch {
      setResult(fail);
      formRef.current?.scrollIntoView({ behavior: "smooth" });
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <section className="card">
      <h3>문항 만들기</h3>
      <p>
        <button type="button" data-testid="ai-draft" onClick={aiDraft} disabled={aiBusy || started}>
          {aiBusy ? "AI 초안 만드는 중…" : "AI 초안 받기"}
        </button>{" "}
        <span className="muted">대회 자료를 먼저 저장하세요. AI가 실패하면 직접 입력합니다.</span>
      </p>
      <form ref={formRef} action={action}>
        <input type="hidden" name="contest_id" value={contestId} />
        <input type="hidden" name="origin" value="manual" />
        <label htmlFor="question-body">문항 본문</label>
        <textarea id="question-body" name="body" required maxLength={1000} data-testid="question-body" rows={3} />
        {[1, 2, 3, 4].map((n) => (
          <div key={n}>
            <label htmlFor={`question-choice-${n}`}>선택지 {n}</label>
            <input
              id={`question-choice-${n}`}
              name={`choice${n}`}
              type="text"
              required
              maxLength={300}
              data-testid={`question-choice-${n}`}
            />
          </div>
        ))}
        <label htmlFor="question-correct">정답 번호</label>
        <select id="question-correct" name="correct" data-testid="question-correct" defaultValue="1">
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <label htmlFor="question-criterion">판단 기준(「가장」「최초」 같은 말이 있으면 필수)</label>
        <input id="question-criterion" name="criterion" type="text" maxLength={1000} data-testid="question-criterion" />
        <label htmlFor="question-evidence">근거 문장(대회 자료에 그대로 있어야 함)</label>
        <textarea id="question-evidence" name="evidence" maxLength={2000} data-testid="question-evidence" rows={2} />
        <label htmlFor="question-evidence-source">근거의 출처</label>
        <input
          id="question-evidence-source"
          name="evidence_source"
          type="text"
          maxLength={1000}
          data-testid="question-evidence-source"
        />
        <p>
          <button type="submit" data-testid="question-save" disabled={pending || started}>
            초안으로 저장
          </button>
        </p>
      </form>
    </section>
  );
}

function QuestionCard({ q, contestId, started }: { q: Question; contestId: string; started: boolean }) {
  const [action, pending] = useResultAction(questionOp);
  return (
    <li className="card">
      <p className="qbody">{q.body}</p>
      <ol className="muted small">
        {q.choices.map((c, i) => (
          <li key={i}>{c}</li>
        ))}
      </ol>
      <p className="muted small">
        정답 번호 {q.correct_choice} · 출처 {q.evidence_source || "(없음)"} · {q.origin === "ai" ? "AI 초안" : "직접 작성"}
      </p>
      <form action={action} className="row">
        <input type="hidden" name="contest_id" value={contestId} />
        <input type="hidden" name="question_id" value={q.id} />
        {q.approved ? (
          <>
            <span className="badge ok">승인됨</span>
            <button type="submit" name="op" value="unapprove" disabled={pending || started}>
              승인 취소
            </button>
          </>
        ) : (
          <button type="submit" name="op" value="approve" data-testid="question-approve" disabled={pending || started}>
            승인
          </button>
        )}
        <button type="submit" name="op" value="delete" className="secondary" disabled={pending || started}>
          삭제
        </button>
      </form>
    </li>
  );
}

function Inner(props: Props) {
  const { questions, attempts, contestId, started } = props;
  const approved = questions.filter((q) => q.approved).length;
  return (
    <>
      <ContestEdit {...props} />
      <SourceForm {...props} />
      <QuestionForm {...props} />
      <h3>
        문항 {questions.length}개 (승인 {approved}개 · 응시하려면 승인 5~20개)
      </h3>
      <ul className="list">
        {questions.map((q) => (
          <QuestionCard key={q.id} q={q} contestId={contestId} started={started} />
        ))}
      </ul>
      <h3>응시 목록</h3>
      {attempts.length === 0 ? (
        <p className="muted">아직 응시가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>이름</th>
              <th>상태</th>
              <th>점수</th>
              <th>이탈 횟수</th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((a) => (
              <tr key={a.attempt_id}>
                <td>{a.name}</td>
                <td>{a.submitted_at ? (a.is_late ? "지각 제출" : "제출") : "응시 중"}</td>
                <td>{a.score ?? "-"}</td>
                <td data-testid="leave-count">{a.leave_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export default function SetterPanel(props: Props) {
  return (
    <ResultScope>
      <Inner {...props} />
    </ResultScope>
  );
}
