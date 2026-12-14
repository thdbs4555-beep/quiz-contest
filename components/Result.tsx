"use client";

// 화면마다 result 요소는 하나(DESIGN 6장). 여러 양식이 이 하나에 결과를 쓴다.
import { createContext, useActionState, useContext, useEffect, useState } from "react";
import type { ActionState } from "@/app/actions";

type Ctx = { set: (s: string) => void };
const ResultCtx = createContext<Ctx>({ set: () => {} });

export function ResultScope({ children, initial = "" }: { children: React.ReactNode; initial?: string }) {
  const [text, setText] = useState(initial);
  return (
    <ResultCtx.Provider value={{ set: setText }}>
      <p data-testid="result" className="result" role="status" aria-live="polite">
        {text}
      </p>
      {children}
    </ResultCtx.Provider>
  );
}

export function useSetResult() {
  return useContext(ResultCtx).set;
}

// useActionState를 감싸서 결과를 화면의 result로 보낸다
export function useResultAction(action: (s: ActionState, fd: FormData) => Promise<ActionState>) {
  const set = useSetResult();
  const [state, formAction, pending] = useActionState(action, { result: "" });
  useEffect(() => {
    if (state.result) set(state.result);
  }, [state, set]);
  return [formAction, pending] as const;
}
