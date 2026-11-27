import { APP_NAME } from "../../config/brand";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { AlarmClock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { logout as clientLogout } from "../../utils/auth";
import { logout as serverLogout } from "../../services/authApi";
import { API_BASE } from "../../services/apiClient";
import {
  useIdleTimeout,
  getStoredIdleWindow,
  setStoredIdleWindow,
  type IdleWindowHours,
} from "../../hooks/useIdleTimeout";

function notifyDesktop(title: string, body: string) {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification(title, { body });
    }
  } catch {
    /* desktop notifications are a nicety, never block on them */
  }
}

/**
 * F0.6 idle timeout. Mounted once in AppShell. First run (no window saved
 * on this device yet) asks 1h or 3h, stored in localStorage - this is a
 * per-device UI preference, not an account setting, so it stays client-side
 * rather than adding a schema column for it.
 */
export default function IdleTimeoutProvider() {
  const navigate = useNavigate();
  const [windowHours, setWindowHours] = useState<IdleWindowHours | null>(() => getStoredIdleWindow());
  // A guard flag only, never rendered - a ref so setting it inside the
  // effect below doesn't count as a render-triggering state update.
  const desktopNotifiedRef = useRef(false);

  const onExpire = useCallback(() => {
    // Best-effort server-side revoke, then always clear local state and
    // redirect - a failed network call must never leave the user stuck on
    // a "signed out" screen that still has a working session underneath.
    serverLogout().catch(() => {});
    clientLogout(navigate);
  }, [navigate]);

  const { warning, stayLoggedIn } = useIdleTimeout(windowHours, onExpire);

  useEffect(() => {
    if (warning && !desktopNotifiedRef.current) {
      notifyDesktop("Still there?", "You have been idle in " + APP_NAME + ". Stay signed in to keep your session.");
      desktopNotifiedRef.current = true;
    }
    if (!warning) desktopNotifiedRef.current = false;
  }, [warning]);

  const choose = (hours: IdleWindowHours) => {
    setStoredIdleWindow(hours);
    setWindowHours(hours);
  };

  const handleStaySignedIn = () => {
    stayLoggedIn();
    fetch(`${API_BASE}/refresh`, { method: "POST", credentials: "same-origin" }).catch(() => {});
  };

  return (
    <>
      <Dialog open={windowHours === null} onOpenChange={() => {}}>
        <DialogContent centered className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Stay signed in for how long?</DialogTitle>
          </DialogHeader>
          <p className="text-body text-muted-foreground">
            After this much time with no activity on this device, we will warn you before signing you out.
          </p>
          <DialogFooter className="@md:justify-center gap-2">
            <Button variant="secondary" onClick={() => choose(1)}>1 hour</Button>
            <Button variant="secondary" onClick={() => choose(3)}>3 hours</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {warning && (
        <div className="fixed bottom-4 right-4 z-[100] w-80 rounded-card border border-border bg-card shadow-overlay p-4 animate-in-rise">
          <div className="flex items-start gap-3">
            <AlarmClock className="w-5 h-5 text-warn shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-label text-foreground">Still there?</p>
              <p className="text-caption text-muted-foreground mt-0.5">
                You have been idle. You will be signed out in about a minute unless you stay signed in.
              </p>
              <Button size="sm" className="mt-3" onClick={handleStaySignedIn}>
                Stay signed in
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
