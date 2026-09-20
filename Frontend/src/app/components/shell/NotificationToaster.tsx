import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Bell, Clock, X } from "lucide-react";
import { hrmsApi, HrmsNotification } from "../../services/hrmsApi";
import { remindersApi, Reminder } from "../../services/remindersApi";
import { notificationHref } from "../../utils/notificationLink";

// Windows-style bottom-right toasts for new notifications (a @mention, a task
// of yours referenced in a channel, ...). Polls the unread feed; each new one
// pops for ~8s. Clicking it marks it read and jumps to the related entity.
// Also raises a native desktop notification for reminders coming due, if the
// viewer granted permission.

const POLL_MS = 20_000;
const SHOW_MS = 8_000;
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
    <div className="fixed bottom-4 right-4 z-[300] flex flex-col gap-2 w-[320px]">
      {toasts.map((n) => {
        const isReminder = "kind" in n;
        const href = isReminder ? null : notificationHref(n as HrmsNotification);
        return (
          <div
            key={n.id}
            role="button"
            tabIndex={0}
            onClick={() => !isReminder && open(n as HrmsNotification)}
            onKeyDown={(e) => e.key === "Enter" && !isReminder && open(n as HrmsNotification)}
            className="bg-card border border-border rounded-card shadow-overlay p-3 flex items-start gap-2.5 cursor-pointer animate-in slide-in-from-right duration-200"
            style={{ boxShadow: "0 12px 40px -12px rgba(15,21,33,0.35)" }}
          >
            <span className={`mt-0.5 shrink-0 ${isReminder ? "text-primary" : (n as HrmsNotification).severity === "critical" ? "text-crit" : (n as HrmsNotification).severity === "warning" ? "text-warn" : "text-primary"}`}>
              {isReminder ? <Clock className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-label text-foreground truncate">{n.title}</div>
              <div className="text-caption text-muted-foreground line-clamp-2">{n.body}</div>
              {href && <div className="text-overline text-primary mt-1">Click to open</div>}
            </div>
            <button onClick={(e) => { e.stopPropagation(); dismiss(n.id); }} className="text-muted-foreground/60 hover:text-foreground shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function raiseReminder(r: Reminder, navigate: (to: string) => void) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const n = new Notification(r.title, { body: r.note || `Due ${new Date(r.dueAt).toLocaleString()}`, tag: r.id });
    n.onclick = () => {
      window.focus();
      const href = r.entityType ? notificationHref({ relatedEntityType: r.entityType, relatedEntityId: r.entityId }) : null;
      if (href) navigate(href);
      n.close();
    };
  } catch { /* ignore */ }
}
