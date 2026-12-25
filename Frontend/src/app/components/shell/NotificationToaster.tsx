import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Bell, Clock, X } from "lucide-react";
import { hrmsApi, HrmsNotification } from "../../services/hrmsApi";
import { remindersApi, Reminder } from "../../services/remindersApi";
import { notificationHref } from "../../utils/notificationLink";

// Pop-ups for new notifications: a centred card over the page on a computer, dropping from the top on a phone (a @mention, a task
// of yours referenced in a channel, ...). Polls the unread feed; each new one
// pops for ~8s. Clicking it marks it read and jumps to the related entity.
// Also raises a native desktop notification for reminders coming due, if the
// viewer granted permission.

const POLL_MS = 20_000;
const SHOW_MS = 30_000;
const SEEN_KEY = "global-erp.notif.seen";
const REMINDED_KEY = "global-erp.reminder.notified";

function readSet(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch { return new Set(); }
}
function writeSet(key: string, s: Set<string>) {
  try { localStorage.setItem(key, JSON.stringify([...s].slice(-200))); } catch { /* ignore */ }
}

export default function NotificationToaster() {
  const navigate = useNavigate();
  const [toasts, setToasts] = useState<(HrmsNotification | { id: string; kind: "reminder"; title: string; body: string })[]>([]);
  const seen = useRef<Set<string>>(readSet(SEEN_KEY));
  const reminded = useRef<Set<string>>(readSet(REMINDED_KEY));
  const primed = useRef(false);

  const pop = useCallback((t: HrmsNotification | { id: string; kind: "reminder"; title: string; body: string }) => {
    setToasts((prev) => [t, ...prev].slice(0, 4));
    // An urgent one stays until it is read or closed.
    if ("severity" in t && t.severity === "critical") return;
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), SHOW_MS);
  }, []);

  const poll = useCallback(async () => {
    try {
      const res = await hrmsApi.listNotifications(true);
      const list = res.data ?? [];
      const fresh = list.filter((n) => !seen.current.has(n.id));
      for (const n of list) seen.current.add(n.id);
      writeSet(SEEN_KEY, seen.current);
      if (!primed.current) { primed.current = true; }
      else for (const n of fresh) pop(n);
    } catch { /* a failed poll must never break the shell */ }

    // reminders coming due -> native desktop notification (or in-app toast)
    try {
      const rs = await remindersApi.imminent();
      for (const r of (rs.data ?? [])) {
        if (reminded.current.has(r.id + r.nextFireAt)) continue;
        reminded.current.add(r.id + r.nextFireAt);
        writeSet(REMINDED_KEY, reminded.current);
        raiseReminder(r, navigate);
        if (typeof Notification === "undefined" || Notification.permission !== "granted") {
          pop({ id: `rem-${r.id}`, kind: "reminder", title: r.title, body: r.note || `Due ${new Date(r.dueAt).toLocaleTimeString()}` });
        }
      }
    } catch { /* ignore */ }
  }, [pop, navigate]);

  useEffect(() => {
    poll();
    const t = setInterval(poll, POLL_MS);
    return () => clearInterval(t);
  }, [poll]);

  const dismiss = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));
  const open = (n: HrmsNotification) => {
    hrmsApi.markNotificationRead(n.id).catch(() => {});
    dismiss(n.id);
    const href = notificationHref(n);
    if (href) navigate(href);
  };

  if (toasts.length === 0) return null;

  return (
    <div role="alert" aria-live="assertive" onClick={(e) => { if (e.target === e.currentTarget) setToasts([]); }}
      className="fixed z-[300] inset-x-3 top-[calc(env(safe-area-inset-top)+3.75rem)] md:inset-0 md:top-0 md:flex md:items-center md:justify-center md:bg-black/40 md:p-4">
      <div className="flex flex-col gap-3 md:w-[480px] md:max-w-full">
      {toasts.map((n) => {
        const isReminder = "kind" in n;
        const href = isReminder ? null : notificationHref(n as HrmsNotification);
        const severity = isReminder ? "info" : (n as HrmsNotification).severity;
        const tone = severity === "critical" ? { bar: "border-l-crit", icon: "bg-crit/10 text-crit" } : severity === "warning" ? { bar: "border-l-warn", icon: "bg-warn/10 text-warn" } : { bar: "border-l-primary", icon: "bg-primary/10 text-primary" };
        return (
          <div
            key={n.id}
            role="button"
            tabIndex={0}
            onClick={() => !isReminder && open(n as HrmsNotification)}
            onKeyDown={(e) => e.key === "Enter" && !isReminder && open(n as HrmsNotification)}
            className={`bg-card border border-border border-l-[6px] ${tone.bar} rounded-card shadow-overlay p-4 flex items-start gap-3.5 cursor-pointer animate-in slide-in-from-top-4 md:slide-in-from-top-0 md:zoom-in-95 duration-200`}
            style={{ boxShadow: "0 12px 40px -12px rgba(15,21,33,0.35)" }}
          >
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone.icon}`}>
              {isReminder ? <Clock className="w-6 h-6" /> : <Bell className="w-6 h-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[17px] font-bold leading-snug text-foreground">{n.title}</div>
              <div className="mt-1 text-[14.5px] leading-snug text-foreground/80 line-clamp-4">{n.body}</div>
              {href && <div className="mt-2 text-label font-bold text-primary">Open</div>}
            </div>
            <button aria-label="Close" onClick={(e) => { e.stopPropagation(); dismiss(n.id); }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="w-5 h-5" />
            </button>
          </div>
        );
      })}
      </div>
    </div>
  );
}

function raiseReminder(r: Reminder, navigate: (to: string) => void) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const n = new Notification(r.title, { body: r.note || `Due ${new Date(r.dueAt).toLocaleString("en-GB")}`, tag: r.id });
    n.onclick = () => {
      window.focus();
      const href = r.entityType ? notificationHref({ relatedEntityType: r.entityType, relatedEntityId: r.entityId }) : null;
      if (href) navigate(href);
      n.close();
    };
  } catch { /* ignore */ }
}
