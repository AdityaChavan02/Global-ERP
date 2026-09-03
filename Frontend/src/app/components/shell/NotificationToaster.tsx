import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Bell, X } from "lucide-react";
import { hrmsApi, HrmsNotification } from "../../services/hrmsApi";

// Windows-style bottom-right toasts for new notifications (a @mention, a task
// of yours referenced in a channel, ...). Polls the unread feed; each new one
// pops for ~8s. Clicking it marks it read and jumps to the related entity.

const POLL_MS = 20_000;
const SHOW_MS = 8_000;
const SEEN_KEY = "globalerp.notif.seen";

function readSeen(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")); } catch { return new Set(); }
}
function writeSeen(s: Set<string>) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-200))); } catch { /* ignore */ }
}

function hrefFor(n: HrmsNotification): string | null {
  if (n.relatedEntityType === "task" && n.relatedEntityId) return `/tasks?task=${n.relatedEntityId}`;
  if (n.relatedEntityType === "channel_message") return `/channels`;
  return null;
}

export default function NotificationToaster() {
  const navigate = useNavigate();
  const [toasts, setToasts] = useState<HrmsNotification[]>([]);
  const seen = useRef<Set<string>>(readSeen());
  const primed = useRef(false);

  const poll = useCallback(async () => {
    try {
      const res = await hrmsApi.listNotifications(true);
      const list = res.data ?? [];
      const fresh = list.filter((n) => !seen.current.has(n.id));
      for (const n of list) seen.current.add(n.id);
      writeSeen(seen.current);
      // On the first poll just prime the seen-set; don't blast old unread.
      if (!primed.current) { primed.current = true; return; }
      if (fresh.length) {
        setToasts((t) => [...fresh, ...t].slice(0, 4));
        for (const n of fresh) {
          window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), SHOW_MS);
        }
      }
    } catch { /* a failed poll must never break the shell */ }
  }, []);

  useEffect(() => {
    poll();
    const t = setInterval(poll, POLL_MS);
    return () => clearInterval(t);
  }, [poll]);

  const dismiss = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));

  const open = (n: HrmsNotification) => {
    hrmsApi.markNotificationRead(n.id).catch(() => {});
    dismiss(n.id);
    const href = hrefFor(n);
    if (href) navigate(href);
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[300] flex flex-col gap-2 w-[320px]">
      {toasts.map((n) => (
        <div
          key={n.id}
          role="button"
          tabIndex={0}
          onClick={() => open(n)}
          onKeyDown={(e) => e.key === "Enter" && open(n)}
          className="bg-card border border-border rounded-card shadow-overlay p-3 flex items-start gap-2.5 cursor-pointer animate-in slide-in-from-right duration-200"
          style={{ boxShadow: "0 12px 40px -12px rgba(15,21,33,0.35)" }}
        >
          <span className={`mt-0.5 shrink-0 ${n.severity === "critical" ? "text-crit" : n.severity === "warning" ? "text-warn" : "text-primary"}`}>
            <Bell className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-label text-foreground truncate">{n.title}</div>
            <div className="text-caption text-muted-foreground line-clamp-2">{n.body}</div>
            {hrefFor(n) && <div className="text-overline text-primary mt-1">Click to open</div>}
          </div>
          <button onClick={(e) => { e.stopPropagation(); dismiss(n.id); }} className="text-muted-foreground/60 hover:text-foreground shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
