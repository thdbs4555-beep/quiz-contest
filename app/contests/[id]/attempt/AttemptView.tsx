"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { recordLeave, submitAnswers } from "@/app/actions";

export type AttemptData = {
  attempt_id: string;
  started_at: string;
  deadline: string;
  now: string;
  submitted: boolean;
  is_late: boolean;
  leave_count: number;
  questions: { question_id: string; position: number; body: string; choices: { choice: number; text: string }[] }[];
};

const keyOf = (attemptId: string) => `qz-answers-${attemptId}`;

export default function AttemptView({ contestId, a }: { contestId: string; a: AttemptData }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState("");
  const [done, setDone] = useState(false);
  const [leaves, setLeaves] = useState(a.leave_count);
  const [pending, start] = useTransition();
  // 서버 시각과의 차이를 보정해 남은 시간을 보인다(표시용. 판정은 DB now())
  const skew = useRef(0);
  const [left, setLeft] = useState(() => new Date(a.deadline).getTime() - new Date(a.now).getTime());

  // 새로 고침해도 고른 답을 잃지 않게 브라우저에 임시 보관(서버 렌더와 맞추려 마운트 뒤 복원)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(keyOf(a.attempt_id));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setAnswers(JSON.parse(saved));
    } catch {}
  }, [a.attempt_id]);

  useEffect(() => {
    skew.current = new Date(a.now).getTime() - Date.now();
    const t = setInterval(() => {
      setLeft(new Date(a.deadline).getTime() - (Date.now() + skew.current));
    }, 500);
    return () => clearInterval(t);
  }, [a.deadline, a.now]);

  // 이탈 기록(DESIGN 6.1): hidden 또는 blur 가운데 먼저 오는 것 한 번
  const armed = useRef(true);
  const doneRef = useRef(false);
  useEffect(() => {
    const leave = () => {
      if (!armed.current || doneRef.current) return;
      armed.current = false;
      recordLeave(a.attempt_id).then((n) => {
        if (typeof n === "number") setLeaves(n);
      });
    };
    const back = () => {
      if (document.visibilityState === "visible") armed.current = true;
    };
    const onVis = () => (document.visibilityState === "hidden" ? leave() : back());
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
    };
  }, [a.attempt_id]);

  function pick(qid: string, choice: number) {
    setAnswers((prev) => {
      const next = { ...prev, [qid]: choice };
      try {
        localStorage.setItem(keyOf(a.attempt_id), JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  function submit() {
    start(async () => {
      const list = a.questions.map((q) => ({ question_id: q.question_id, choice: answers[q.question_id] ?? null }));
      const r = await submitAnswers(a.attempt_id, contestId, list);
      setResult(r.result);
      if (/^(제출|지각)/.test(r.result) || r.result.includes("이미 제출")) {
        doneRef.current = true;
        setDone(true);
        try {
          localStorage.removeItem(keyOf(a.attempt_id));
        } catch {}
      }
    });
  }

  const sec = Math.max(0, Math.floor(left / 1000));
  return (
    <>
      <h1>응시</h1>
      <p className={left <= 0 ? "warn" : ""}>
        남은 시간 {Math.floor(sec / 60)}분 {String(sec % 60).padStart(2, "0")}초
        {left <= 0 && " — 제한 시간이 지났습니다. 지금 제출하면 지각(0점)입니다."}
      </p>
      <p className="muted">
        응시 화면을 {leaves}번 벗어났습니다. 이 횟수는 출제자에게 보입니다. 제한 시간은 시작부터 5분이며, 남은 시간
        표시는 참고용입니다(판정은 서버 시각).
      </p>
      <p data-testid="result" className="result" role="status" aria-live="polite">
        {result}
      </p>
      <ol className="list">
        {a.questions.map((q) => (
          <li key={q.question_id} data-testid="attempt-question" className="card">
            <p className="qbody">{q.body}</p>
            {q.choices.map((c) => (
              <label key={c.choice} className="choice">
                <input
                  type="radio"
                  name={`q-${q.question_id}`}
                  value={c.choice}
                  data-testid="answer-choice"
                  checked={answers[q.question_id] === c.choice}
                  onChange={() => pick(q.question_id, c.choice)}
                  disabled={done}
                />{" "}
                {c.text}
              </label>
            ))}
          </li>
        ))}
      </ol>
      <p>
        <button type="button" data-testid="submit-answers" onClick={submit} disabled={pending || done}>
          답안 제출
        </button>
      </p>
      {done && (
        <p>
          <Link href={`/contests/${contestId}/my`} data-testid="my-answers-link">
            내 답안 보기
          </Link>
        </p>
      )}
    </>
  );
}
