import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  Bell, AtSign, CheckSquare, Clock, ListTodo, Info, MoreVertical, ExternalLink,
  MailOpen, Mail, Trash2, MessageSquare, CalendarClock, Check, X
} from "lucide-react";
import { Dialog, DialogContent } from "../ui/dialog";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import ReminderDialog from "../reminders/ReminderDialog";
import { notify } from "../ui/notify";
import { hrmsApi, HrmsNotification, NotificationCategory } from "../../services/hrmsApi";
import { notificationHref } from "../../utils/notificationLink";

const CATEGORIES: { key: NotificationCategory; label: string; icon: typeof Bell }[] = [
  { key: "mentions", label: "Mentions", icon: AtSign },
  { key: "approvals", label: "Approvals", icon: CheckSquare },
  { key: "reminders", label: "Reminders", icon: Clock },
  { key: "tasks", label: "Tasks", icon: ListTodo },
  { key: "system", label: "System", icon: Info },
];
const ICON_FOR: Record<NotificationCategory, typeof Bell> = {
  mentions: AtSign, approvals: CheckSquare, reminders: Clock, tasks: ListTodo, system: Info,
};
const EMPTY_COUNTS: Record<NotificationCategory, number> = { mentions: 0, approvals: 0, reminders: 0, tasks: 0, system: 0 };

function relTime(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<HrmsNotification[]>([]);
  const [counts, setCounts] = useState<Record<NotificationCategory, number>>(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<NotificationCategory | "all">("all");
  const [reminderFor, setReminderFor] = useState<HrmsNotification | null>(null);
  const [deciding, setDeciding] = useState<Set<string>>(new Set());
  const [canAskDesktop, setCanAskDesktop] = useState(
    typeof Notification !== "undefined" && Notification.permission === "default",
  );
  const enableDesktop = async () => {
    try {
      const p = await Notification.requestPermission();
      setCanAskDesktop(p === "default");
    } catch { /* ignore */ }
  };

  const loadCounts = useCallback(async () => {
    try {
      const res = await hrmsApi.unreadCount();
      setTotal(res.count ?? 0);
      setCounts(res.byCategory ?? EMPTY_COUNTS);
    } catch { /* a failed poll must never break the shell */ }
  }, []);

  useEffect(() => {
    loadCounts();
    const t = setInterval(loadCounts, 60_000);
    return () => clearInterval(t);
  }, [loadCounts]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrmsApi.listNotifications({});
      setItems(res.data ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const onOpenChange = (v: boolean) => {
    setOpen(v);
    if (v) loadList();
  };

  const patchLocal = (id: string, patch: Partial<HrmsNotification>) =>
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));

  const setRead = async (n: HrmsNotification, read: boolean) => {
    patchLocal(n.id, { readAt: read ? new Date().toISOString() : null });
    await hrmsApi.markNotificationRead(n.id, read).catch(() => {});
    loadCounts();
  };
  const remove = async (n: HrmsNotification) => {
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    await hrmsApi.deleteNotification(n.id).catch(() => {});
    loadCounts();
  };
  const quickDecide = async (n: HrmsNotification, decision: "APPROVED" | "REJECTED") => {
    if (deciding.has(n.id)) return;
    setDeciding((s) => new Set(s).add(n.id));
    const snapshot = items;
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    try {
      await hrmsApi.quickDecideNotification(n.id, decision);
      notify.success(decision === "APPROVED" ? "Approved." : "Rejected.");
      loadCounts();
    } catch (e) {
      setItems(snapshot); // put the row back - nothing was decided
      notify.error(e instanceof Error ? e.message : "Could not record the decision.");
    } finally {
      setDeciding((s) => { const next = new Set(s); next.delete(n.id); return next; });
    }
  };
  const markAll = async (category?: NotificationCategory) => {
    setItems((prev) => prev.map((n) => (!category || n.category === category ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));
    await hrmsApi.markAllNotificationsRead(category).catch(() => {});
    loadCounts();
  };
  const openEntity = (n: HrmsNotification) => {
    const href = notificationHref(n);
    if (!n.readAt) setRead(n, true);
    if (href) { setOpen(false); navigate(href); }
  };
  const mentionInChat = (n: HrmsNotification) => {
    setOpen(false);
    const href = notificationHref(n);
    const link = href ? `${window.location.origin}${href}` : "";
    navigate(`/channels?text=${encodeURIComponent(`Regarding "${n.title}" ${link}:\n`)}`);
  };

  const shown = useMemo(
    () => (filter === "all" ? items : items.filter((n) => n.category === filter)),
    [items, filter],
  );
  const grouped = useMemo(() => {
    const by: Record<string, HrmsNotification[]> = {};
    for (const n of shown) (by[n.category] ??= []).push(n);
    return CATEGORIES.filter((c) => by[c.key]?.length).map((c) => ({ ...c, rows: by[c.key] }));
  }, [shown]);

  return (
    <>
      <button
        onClick={() => onOpenChange(true)}
        className="relative w-9 h-9 flex items-center justify-center rounded-field text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        aria-label="Notifications"
      >
        <Bell className="w-[18px] h-[18px]" />
        {total > 0 && (
          <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-crit text-primary-foreground text-overline leading-4 text-center tabular tracking-normal">
            {total > 9 ? "9+" : total}
          </span>
        )}
      </button>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          resizable
          resizeKey="globalerp.notif.width"
          defaultWidth={420}
          minWidth={360}
          className="p-0 gap-0 flex flex-col"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h2 className="text-section text-foreground">Notifications</h2>
            <div className="flex items-center gap-3">
              {canAskDesktop && (
                <button onClick={enableDesktop} className="text-caption text-muted-foreground hover:text-foreground">Enable desktop alerts</button>
              )}
              <button onClick={() => markAll()} className="text-caption text-primary hover:underline">Mark all read</button>
            </div>
          </div>

          <div className="flex gap-1.5 px-4 py-2 border-b border-border overflow-x-auto">
            {(["all", ...CATEGORIES.map((c) => c.key)] as const).map((k) => {
              const n = k === "all" ? total : counts[k];
              const active = filter === k;
              return (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={`shrink-0 px-2.5 py-1 rounded-pill text-caption transition-colors ${
                    active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {k === "all" ? "All" : CATEGORIES.find((c) => c.key === k)!.label}
                  {n > 0 && <span className={`ml-1 tabular ${active ? "" : "text-crit"}`}>{n}</span>}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto max-h-[70vh]">
            {loading && <p className="px-4 py-8 text-caption text-muted-foreground text-center">Loading.</p>}
            {!loading && shown.length === 0 && (
              <p className="px-4 py-10 text-caption text-muted-foreground text-center">
                {filter === "all" ? "You are all caught up." : `No ${filter} notifications.`}
              </p>
            )}
            {!loading && grouped.map((g) => (
              <div key={g.key}>
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <span className="text-overline text-muted-foreground inline-flex items-center gap-1.5">
                    <g.icon className="w-3.5 h-3.5" /> {g.label}
                  </span>
                  {g.rows.some((n) => !n.readAt) && (
                    <button onClick={() => markAll(g.key)} className="text-caption text-primary hover:underline">Mark read</button>
                  )}
                </div>
                {g.rows.map((n) => (
                  <NotificationRow
                    key={n.id}
                    n={n}
                    onOpen={() => openEntity(n)}
                    onRead={(read) => setRead(n, read)}
                    onDelete={() => remove(n)}
                    onSetReminder={() => setReminderFor(n)}
                    onMentionInChat={() => mentionInChat(n)}
                    onQuickDecide={(decision) => quickDecide(n, decision)}
                  />
                ))}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {reminderFor && (
        <ReminderDialog
          open
          onClose={() => setReminderFor(null)}
          entityType={reminderFor.relatedEntityType}
          entityId={reminderFor.relatedEntityId}
          defaultTitle={reminderFor.title}
        />
      )}
    </>
  );
}

// n.title / n.body are server-authored strings that may quote user input
// (mention text, a leave reason, ...). They MUST stay React text nodes -
// never dangerouslySetInnerHTML - or this becomes a stored-XSS sink.
function NotificationRow({
  n, onOpen, onRead, onDelete, onSetReminder, onMentionInChat, onQuickDecide,
}: {
  n: HrmsNotification;
  onOpen: () => void;
  onRead: (read: boolean) => void;
  onDelete: () => void;
  onSetReminder: () => void;
  onMentionInChat: () => void;
  onQuickDecide: (decision: "APPROVED" | "REJECTED") => void;
}) {
  const Icon = ICON_FOR[n.category];
  const href = notificationHref(n);
  return (
    <div className={`group flex items-start gap-2.5 px-4 py-2.5 border-b border-border/60 hover:bg-muted/40 transition-colors ${n.readAt ? "opacity-60" : ""}`}>
      <span className={`mt-0.5 shrink-0 ${n.severity === "critical" ? "text-crit" : n.severity === "warning" ? "text-warn" : "text-muted-foreground"}`}>
        <Icon className="w-4 h-4" />
      </span>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1.5">
          {!n.readAt && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />}
          <span className="text-label text-foreground truncate">{n.title}</span>
        </div>
        <p className="text-caption text-muted-foreground line-clamp-2">{n.body}</p>
        <span className="text-overline text-muted-foreground">{relTime(n.createdAt)}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="shrink-0 p-1 rounded-field text-muted-foreground/60 hover:text-foreground hover:bg-muted opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity" aria-label="Notification actions">
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {href && n.category === "approvals" && n.quickDecidable && (
            <>
              <DropdownMenuItem onClick={onOpen}><ExternalLink className="w-3.5 h-3.5" /> Open to review</DropdownMenuItem>
              <DropdownMenuItem onClick={(e) => { e.preventDefault(); onQuickDecide("APPROVED"); }} className="text-good focus:text-good">
                <Check className="w-3.5 h-3.5" /> Quick Approve
              </DropdownMenuItem>
              <DropdownMenuItem onClick={(e) => { e.preventDefault(); onQuickDecide("REJECTED"); }} className="text-crit focus:text-crit">
                <X className="w-3.5 h-3.5" /> Quick Reject
              </DropdownMenuItem>
            </>
          )}
          {href && !(n.category === "approvals" && n.quickDecidable) && (
            <DropdownMenuItem onClick={onOpen}>
              <ExternalLink className="w-3.5 h-3.5" /> {n.category === "approvals" ? "Open to review" : "Open"}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => onRead(!n.readAt)}>
            {n.readAt ? <><Mail className="w-3.5 h-3.5" /> Mark unread</> : <><MailOpen className="w-3.5 h-3.5" /> Mark read</>}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onSetReminder}><CalendarClock className="w-3.5 h-3.5" /> Set a reminder</DropdownMenuItem>
          <DropdownMenuItem onClick={onMentionInChat}><MessageSquare className="w-3.5 h-3.5" /> Mention in chat</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onDelete} className="text-crit focus:text-crit">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
