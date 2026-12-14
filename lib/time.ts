// 시각 입력·표시 (DESIGN 6.2). 오프셋이 없으면 KST(+09:00)로 해석한다.
const NO_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export function parseKst(s: string): Date | null {
  const v = (s ?? "").trim();
  let d: Date;
  if (NO_OFFSET.test(v)) d = new Date(v + (v.length === 16 ? ":00" : "") + "+09:00");
  else if (WITH_OFFSET.test(v)) d = new Date(v);
  else return null;
  return Number.isNaN(d.getTime()) ? null : d;
}

const fmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatKst(iso: string | Date): string {
  return fmt.format(typeof iso === "string" ? new Date(iso) : iso) + " (KST)";
}

// datetime-local 입력칸의 기본값(KST, 오프셋 없음)
export function toKstInput(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const k = new Date(d.getTime() + 9 * 3600_000);
  return k.toISOString().slice(0, 16);
}
