import { askRemark } from "../ui/ask-remark";
import { useCallback, useEffect, useMemo, useState } from "react";
import { canChat, getCurrentUser as chatUser } from "../../utils/auth";
import { chatAbout } from "../../utils/chatAbout";
import { useNavigate } from "react-router";
import {
  Bell, MoreVertical, ExternalLink, ChevronDown,
  MailOpen, Mail, Trash2, MessageSquare, CalendarClock, Check, X, History, ChevronRight
} from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import ReminderDialog from "../reminders/ReminderDialog";
import { notify } from "../ui/notify";
import { hrmsApi, HrmsNotification, NotificationCategory } from "../../services/hrmsApi";
import { notificationHref } from "../../utils/notificationLink";
import { buildThreads, dayGroup, NotificationThread } from "../../utils/notificationThreads";
import { CATEGORIES, ICON_FOR, CATEGORY_ACCENT, EMPTY_COUNTS } from "../../utils/notificationCategoryMeta";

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
  const [mode, setMode] = useState<"inbox" | "history">("inbox");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // "Enable desktop alerts" now lives in Settings > Notifications, not here.

  const loadCounts = useCallback(async () => {
    try {
      const res = await hrmsApi.unreadCount();
      setTotal(res.count ?? 0);
      setCounts(res.byCategory ?? EMPTY_COUNTS);
    } catch { /* a failed poll must never break the shell */ }
  }, []);

  useEffect(() => {
    loadCounts();
    const t = setInterval(() => { if (!document.hidden) void loadCounts(); }, 60_000);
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
    const remark = await askRemark(decision, n.title);
    if (!remark) return;
    setDeciding((s) => new Set(s).add(n.id));
    const snapshot = items;
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    try {
      await hrmsApi.quickDecideNotification(n.id, decision, remark);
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
    void chatAbout(n).then(navigate);
  };

  // Subjects with new activity stay in the inbox; read items live under History.
  const threads = useMemo(() => buildThreads(items, mode), [items, mode]);
  const shown = useMemo(
    () => (filter === "all" ? threads : threads.filter((t) => t.head.category === filter)),
    [threads, filter],
  );
  const grouped = useMemo(
    () => (["Today", "Yesterday", "Earlier"] as const).map((day) => ({ key: day, rows: shown.filter((t) => dayGroup(t.latest) === day) })).filter((g) => g.rows.length),
    [shown],
  );
  const toggleThread = (key: string) => setExpanded((s) => { const next = new Set(s); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  // Opening the original of a subject reads everything on it; opening a later update reads just that one.
  const openThread = (t: NotificationThread) => {
    for (const n of [t.head, ...t.updates]) if (!n.readAt) setRead(n, true);
    const href = notificationHref(t.head);
    if (href) { setOpen(false); navigate(href); }
  };

  return (
    <>
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            className="relative w-9 h-9 flex items-center justify-center rounded-field text-muted-foreground hover:text-foreground hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-[18px] h-[18px]" />
            {total > 0 && (
              <span
                className="pulse-attention absolute top-1 right-1.5 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-card"
                aria-label={`${total} unread`}
              />
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          sideOffset={8}
          className="w-[500px] max-w-[calc(100vw-1.5rem)] p-0 gap-0 flex flex-col rounded-card shadow-overlay"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
            <h2 className="text-section text-foreground">Notifications</h2>
            <div className="flex items-center gap-3">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1.5 px-2.5 py-1 rounded-field border border-border text-caption text-foreground hover:bg-muted transition-colors">
                    {filter === "all" ? "All" : CATEGORIES.find((c) => c.key === filter)?.label}
                    {(() => { const n = filter === "all" ? total : counts[filter]; return n > 0 ? <span className="tabular text-crit">{n}</span> : null; })()}
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {(["all", ...CATEGORIES.map((c) => c.key)] as const).map((k) => {
                    const n = k === "all" ? total : counts[k];
                    return (
                      <DropdownMenuItem key={k} onClick={() => setFilter(k)} className="flex items-center justify-between">
                        <span className={filter === k ? "font-semibold text-primary" : ""}>
                          {k === "all" ? "All" : CATEGORIES.find((c) => c.key === k)!.label}
                        </span>
                        {n > 0 && <span className="tabular text-caption text-crit">{n}</span>}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
              <button
                onClick={() => setMode(mode === "inbox" ? "history" : "inbox")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-field text-caption transition-colors ${mode === "history" ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}
                aria-label="History"
              >
                <History className="w-3.5 h-3.5" /> {mode === "history" ? "Back to inbox" : "History"}
              </button>
              {mode === "inbox" && <button onClick={() => markAll()} className="text-caption text-primary hover:underline">Mark all read</button>}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-[280px] max-h-[78vh]">
            {loading && <p className="px-4 py-8 text-caption text-muted-foreground text-center">Loading.</p>}
            {!loading && shown.length === 0 && (
              <p className="px-4 py-10 text-caption text-muted-foreground text-center">
                {mode === "history" ? "Nothing yet in history yet." : filter === "all" ? "You are all caught up." : `No ${filter} notifications.`}
              </p>
            )}
            {!loading && grouped.map((g) => (
              <div key={g.key}>
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <span className="text-label font-semibold text-foreground">{g.key}</span>
                  {mode === "inbox" && g.key === grouped[0].key && (
                    <button onClick={() => markAll()} className="text-caption text-primary hover:underline">Mark all read</button>
                  )}
                </div>
                {g.rows.map((t) => {
                  const open = expanded.has(t.key);
                  const rowFor = (n: HrmsNotification, isHead: boolean) => (
                    <NotificationRow
                      key={n.id}
                      n={n}
                      onOpen={() => (isHead ? openThread(t) : openEntity(n))}
                      onRead={(read) => setRead(n, read)}
                      onDelete={() => remove(n)}
                      onSetReminder={() => setReminderFor(n)}
                      onMentionInChat={() => mentionInChat(n)}
                      onQuickDecide={(decision) => quickDecide(n, decision)}
                    />
                  );
                  return (
                    <div key={t.key}>
                      {rowFor(t.head, true)}
                      {t.updates.length > 0 && (
                        <button
                          onClick={() => toggleThread(t.key)}
                          className="flex w-full items-center gap-1.5 pl-9 pr-3.5 py-1.5 text-caption text-primary hover:bg-muted/40 border-b border-b-border/60"
                        >
                          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
                          {open ? "Hide" : "Show"} {t.updates.length} more update{t.updates.length === 1 ? "" : "s"} on this
                        </button>
                      )}
                      {open && t.updates.map((u) => <div key={u.id} className="ml-6 border-l border-border">{rowFor(u, false)}</div>)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>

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
  const accent = CATEGORY_ACCENT[n.category];
  return (
    <div className={`group flex items-start gap-2.5 border-l-2 ${accent.rule} px-3.5 py-2.5 border-b border-b-border/60 hover:bg-muted/40 transition-colors ${n.readAt ? "opacity-60" : ""}`}>
      <span className={`mt-0.5 shrink-0 ${n.severity === "critical" ? "text-crit" : n.severity === "warning" ? "text-warn" : accent.text}`}>
        <Icon className="w-4 h-4" />
      </span>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1.5">
          {!n.readAt && <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${accent.dot}`} />}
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
          {canChat(chatUser()) && <DropdownMenuItem onClick={onMentionInChat}><MessageSquare className="w-3.5 h-3.5" /> Reply in chat</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onDelete} className="text-crit focus:text-crit">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
