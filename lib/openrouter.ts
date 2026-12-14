import "server-only";

export type Draft = {
  body: string;
  choices: string[];
  correct: number;
  criterion: string;
  evidence: string;
  evidence_source: string;
};

const PROMPT = `너는 퀴즈 출제 도우미다. 아래 [자료]만 근거로 사지선다 문항 초안을 최대 5개 만든다.
규칙:
- JSON 배열만 답한다. 다른 글은 쓰지 않는다.
- 각 원소: {"body": 문항, "choices": [선택지 4개, 서로 다름], "correct": 정답 번호 1~4, "criterion": 판단 기준(「가장」「최초」「최고」「제일」「최대」「최소」 같은 말을 쓰면 반드시 적고, 아니면 빈 문자열), "evidence": [자료]에서 한 글자도 바꾸지 않고 그대로 옮긴 근거 문장, "evidence_source": 근거의 출처(자료의 제목이나 위치)}
- 자료에 없는 사실은 묻지 않는다.`;

// 실패하면 null. 키 값은 로그나 응답에 넣지 않는다.
export async function draftQuestions(source: string): Promise<Draft[] | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  const model = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: `[자료]\n${source}` },
        ],
      }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const text: string = j?.choices?.[0]?.message?.content ?? "";
    const m = text.match(/\[[\s\S]*\]/);
    if (!m) return null;
    const arr = JSON.parse(m[0]);
    if (!Array.isArray(arr)) return null;
    const out: Draft[] = [];
    for (const d of arr.slice(0, 5)) {
      if (
        d &&
        typeof d.body === "string" &&
        Array.isArray(d.choices) &&
        d.choices.length === 4 &&
        d.choices.every((c: unknown) => typeof c === "string") &&
        [1, 2, 3, 4].includes(Number(d.correct))
      ) {
        out.push({
          body: d.body,
          choices: d.choices,
          correct: Number(d.correct),
          criterion: typeof d.criterion === "string" ? d.criterion : "",
          evidence: typeof d.evidence === "string" ? d.evidence : "",
          evidence_source: typeof d.evidence_source === "string" ? d.evidence_source : "",
        });
      }
    }
    return out.length ? out : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
