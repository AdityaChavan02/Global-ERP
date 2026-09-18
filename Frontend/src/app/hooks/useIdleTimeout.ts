import { useCallback, useEffect, useRef, useState } from "react";

/**
 * F0.6 idle timeout. The preferred active window is a per-device choice
 * (asked once, on the first session that has none saved yet) kept in
 * localStorage - there is no server-side field for it in the master plan,
 * and "how long before I get logged out on this browser" is a reasonable
 * thing to differ by device anyway.
 */
const STORAGE_KEY = "global-erp.idleTimeout.windowHours";
const GRACE_SECONDS = 60;
const CHECK_INTERVAL_MS = 15_000;
const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = ["mousedown", "mousemove", "keydown", "wheel", "touchstart"];

export type IdleWindowHours = 1 | 3;

export function getStoredIdleWindow(): IdleWindowHours | null {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEY));
    return v === 1 || v === 3 ? (v as IdleWindowHours) : null;
  } catch {
    return null;
  }
}

export function setStoredIdleWindow(hours: IdleWindowHours) {
  try {
    localStorage.setItem(STORAGE_KEY, String(hours));
  } catch {
    /* a device that blocks storage just keeps asking each session - not fatal */
  }
}

/**
 * `windowHours` null means "not configured yet" - the hook stays idle
 * (no listeners, no warning) until a value is set, so the picker dialog
 * can gate it on first use.
 */
export function useIdleTimeout(windowHours: IdleWindowHours | null, onExpire: () => void) {
  const [warning, setWarning] = useState(false);
  // Seeded to a pure literal (0) so the ref's initial value never calls
  // Date.now() during render; the mount effect below sets the real
  // timestamp before the interval effect gets a chance to check it.
  const lastActivityRef = useRef(0);

  useEffect(() => {
    lastActivityRef.current = Date.now();
  }, []);

  const resetActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    // Functional update - never needs to read `warning` from render scope,
    // so there is no ref/closure needed to track it for this callback.
    setWarning((w) => (w ? false : w));
  }, []);

  useEffect(() => {
    if (!windowHours) return;
    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, resetActivity, { passive: true }));
    return () => ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, resetActivity));
  }, [windowHours, resetActivity]);

  useEffect(() => {
    if (!windowHours) return;
    const warnAfterMs = windowHours * 60 * 60 * 1000;
    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current >= warnAfterMs) setWarning(true);
    }, CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [windowHours]);

  useEffect(() => {
    if (!warning) return;
    const timeout = setTimeout(onExpire, GRACE_SECONDS * 1000);
    return () => clearTimeout(timeout);
  }, [warning, onExpire]);

  return { warning, stayLoggedIn: resetActivity };
}
