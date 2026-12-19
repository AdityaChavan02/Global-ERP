import { useEffect, useRef } from "react";

/**
 * Screens refresh themselves. One small question for the whole app - "has anything been saved since I last asked?" - a
 * few bytes and no database work; only when the answer changes do the open screens reload their own data. Nothing is
 * asked while the page is hidden, or when no screen is listening.
 */
export const LIVE_MS = 30_000;

const listeners = new Set<() => void>();
let timer: number | undefined;
let seen: number | null = null;

async function check() {
  if (document.hidden) return;
  try {
    const res = await fetch("/api/attendance/pulse", { credentials: "same-origin" });
    if (!res.ok) return;
    const { stamp } = (await res.json()) as { stamp: number };
    const changed = seen !== null && stamp !== seen;
    seen = stamp;
    if (changed) listeners.forEach((run) => run());
  } catch {
    /* offline: ask again next time */
  }
}

function listen(run: () => void): () => void {
  listeners.add(run);
  if (timer === undefined) {
    void check();
    timer = window.setInterval(check, LIVE_MS);
    document.addEventListener("visibilitychange", check);
  }
  return () => {
    listeners.delete(run);
    if (listeners.size) return;
    window.clearInterval(timer);
    timer = undefined;
    seen = null;
    document.removeEventListener("visibilitychange", check);
  };
}

/** Calls `refresh` when something has changed. It should reload quietly: no blank screen, nothing the person typed lost. */
export function useLiveRefresh(refresh: () => void, enabled = true) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => (enabled ? listen(() => latest.current()) : undefined), [enabled]);
}
