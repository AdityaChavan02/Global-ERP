import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { AlarmClock } from "lucide-react";
import { Button } from "../ui/button";
import { logout as clientLogout } from "../../utils/auth";
import { logout as serverLogout } from "../../services/authApi";
import { refreshOnce } from "../../services/apiClient";

/**
 * Signed out after five minutes without use (owner's decision, 2026-11-28), with a warning a minute before. Closing the
 * website also signs out: see utils/sessionPresence.ts. While the person is active the session is renewed, because the
 * server ends one that has not been renewed for ten minutes.
 */
const IDLE_MS = 5 * 60_000;
const WARN_MS = 60_000;
const RENEW_MS = 2 * 60_000;
const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;

export default function IdleTimeoutProvider() {
  const navigate = useNavigate();
  const [warning, setWarning] = useState(false);
  const lastUse = useRef(Date.now());
  const lastRenew = useRef(0);
  const leaving = useRef(false);

  const expire = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    document.documentElement.classList.add("app-away"); // nothing signed-in is shown while leaving
    // The phone keeps its notifications: this is a timeout, not the person handing the device on.
    // A full load of the sign-in page, so a version published in the meantime is picked up without a "reload" screen.
    serverLogout().catch(() => {}).finally(() => { clientLogout(navigate, { keepPush: true }); window.location.replace("/"); });
  }, [navigate]);

  // Put away (another app, the home screen): cover the page, so neither the phone's snapshot nor the first moment of
  // coming back shows salary or attendance data.
  useEffect(() => {
    const cover = () => {
      if (document.visibilityState === "hidden") document.documentElement.classList.add("app-away");
      else if (!leaving.current && Date.now() - lastUse.current < IDLE_MS) document.documentElement.classList.remove("app-away");
    };
    document.addEventListener("visibilitychange", cover);
    return () => { document.removeEventListener("visibilitychange", cover); document.documentElement.classList.remove("app-away"); };
  }, []);

  useEffect(() => {
    const used = () => {
      // After the time is up, a touch must not revive the session.
      if (Date.now() - lastUse.current >= IDLE_MS) return expire();
      lastUse.current = Date.now();
      setWarning(false);
    };
    const check = () => {
      const idle = Date.now() - lastUse.current;
      if (idle >= IDLE_MS) return expire();
      setWarning(idle >= IDLE_MS - WARN_MS);
      if (idle < RENEW_MS && Date.now() - lastRenew.current >= RENEW_MS) {
        lastRenew.current = Date.now();
        void refreshOnce();
      }
    };
    EVENTS.forEach((e) => window.addEventListener(e, used, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", check);
    check();
    const timer = setInterval(check, 5_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, used, { capture: true }));
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, [expire]);

  if (!warning) return null;
  return (
    <div role="alert" className="fixed bottom-24 right-4 z-[200] w-80 max-w-[calc(100vw-2rem)] rounded-card border border-border bg-card shadow-overlay p-4 animate-in-rise md:bottom-4">
      <div className="flex items-start gap-3">
        <AlarmClock className="w-5 h-5 text-warn shrink-0 mt-0.5" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-label text-foreground">Still there?</p>
          <p className="text-caption text-muted-foreground mt-0.5">You will be signed out in under a minute.</p>
          <Button size="sm" className="mt-3" onClick={() => { lastUse.current = Date.now(); setWarning(false); void refreshOnce(); }}>Stay signed in</Button>
        </div>
      </div>
    </div>
  );
}
