import { useEffect, useState } from "react";
import { BellRing, Lock } from "lucide-react";
import { notify } from "../../ui/notify";
import { enablePush, pushState, PushState } from "../../../utils/push";
import { nativePlugins } from "../../../utils/nativeShell";

/** One row that asks to turn on phone notifications (late arrival, approvals). Once the phone has allowed them for
 *  this site it never shows again. */
export default function NotificationSwitch() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    pushState()
      .then(async (s) => {
        // Already allowed but not linked (for example after signing in again): link it quietly instead of asking.
        if (s === "off" && "Notification" in window && Notification.permission === "granted") {
          await enablePush().catch(() => undefined);
          return setState("on");
        }
        setState(s);
      })
      .catch(() => setState("unavailable"));
  }, []);
  if (!state || state === "on") return null;

  const turnOn = async () => {
    try { setState(await enablePush()); }
    catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't switch notifications on just now. Please try again."); }
  };
  const text: Record<PushState, string> = {
    on: "Notifications are on for this device.",
    off: "Get told on this phone if you are marked late or something needs you.",
    blocked: "Notifications are on hold. Allow them for this site in your browser settings.",
    unavailable: "This phone cannot get notifications here. Open the secure (https) address; on iPhone, add it to the Home Screen first.",
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
      <BellRing className="h-6 w-6 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-body leading-snug text-foreground">{text[state]}</p>
      {state === "off" && (
        <button type="button" onClick={turnOn} className="h-11 shrink-0 rounded-xl bg-primary px-4 text-body font-semibold text-primary-foreground active:opacity-90">Allow</button>
      )}
    </div>
  );
}

/** Android app only: ask for the phone's fingerprint or PIN when the app is opened. */
export function AppLockSwitch() {
  const device = nativePlugins()?.ClusterDevice;
  const [on, setOn] = useState(false);
  useEffect(() => { void device?.appLock({}).then((r: { on: boolean }) => setOn(r.on)); }, [device]);
  if (!device) return null;
  return (
    <label className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
      <Lock className="h-6 w-6 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 text-body leading-snug text-foreground">Lock the app with your phone's fingerprint or PIN</span>
      <input type="checkbox" className="h-5 w-5" checked={on} onChange={(e) => void device.appLock({ on: e.target.checked }).then((r: { on: boolean }) => setOn(r.on))} />
    </label>
  );
}
