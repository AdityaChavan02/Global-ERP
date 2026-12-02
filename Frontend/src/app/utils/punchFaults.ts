/**
 * Every try at a phone punch is reported: that it started, and where and why it failed on the phone (camera, location,
 * face models, network). A report that cannot be sent (no network) is kept on the phone and sent the next time the page opens,
 * with the time it really happened. So HR can tell "the system threw an error" from "the person never tried".
 */
const KEY = "pp-attempts";
type Report = { stage: "START" | "FAIL"; step?: string; message?: string; at: string };

const read = (): Report[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const write = (r: Report[]) => { try { localStorage.setItem(KEY, JSON.stringify(r.slice(-30))); } catch { /* storage may be blocked */ } };

async function send(r: Report): Promise<boolean> {
  try {
    const res = await fetch("/api/phone-punch/attempt", { method: "POST", credentials: "same-origin", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
    return res.ok;
  } catch { return false; }
}

/** Tries again with anything that could not be sent earlier. */
export async function flushAttempts() {
  const waiting = read();
  if (!waiting.length) return;
  const left: Report[] = [];
  for (const r of waiting) if (!(await send(r))) left.push(r);
  write(left);
}

export async function reportAttempt(stage: "START" | "FAIL", step?: string, message?: string) {
  const r: Report = { stage, step, message: message?.slice(0, 300), at: new Date().toISOString() };
  if (!(await send(r))) write([...read(), r]);
}

/** A plain description of what went wrong, whatever kind of error it was. */
export const describeFault = (e: unknown) => (e instanceof Error ? `${e.name !== "Error" ? e.name + ": " : ""}${e.message}` : String(e)).slice(0, 300);
