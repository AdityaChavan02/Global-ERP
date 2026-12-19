import { askRemark } from "./ui/ask-remark";
import { useCallback, useEffect, useMemo, useState } from "react";
import { canChat, getCurrentUser } from "../utils/auth";
import { chatAbout } from "../utils/chatAbout";
import { useLiveRefresh } from "../hooks/useLiveRefresh";
import { useNavigate } from "react-router";
import {
  Inbox as InboxIcon, AlertTriangle, ExternalLink, MessageSquare, Check, X,
  MailOpen, Mail, ChevronLeft, CheckCheck, History, ChevronRight,
} from "lucide-react";
import PageContainer from "./shell/PageContainer";
import { notify } from "./ui/notify";
import { hrmsApi, HrmsNotification, NotificationCategory } from "../services/hrmsApi";
import { notificationHref } from "../utils/notificationLink";
import { buildThreads, dayGroup } from "../utils/notificationThreads";
import { ICON_FOR, CATEGORY_ACCENT } from "../utils/notificationCategoryMeta";

type InboxCategory = NotificationCategory | "issues";

const TABS: { key: "all" | InboxCategory; label: string }[] = [
  { key: "all", label: "All" },
  { key: "approvals", label: "Approvals" },
  { key: "tasks", label: "Tasks" },
  { key: "mentions", label: "Mentions" },
  { key: "reminders", label: "Reminders" },
  { key: "issues", label: "Issues" },
  { key: "system", label: "System" },
];

// A grievance-linked notification is presented under its own "Issues" tab
// even though its underlying NotificationCategory is "approvals"/"system".
function inboxCategoryOf(n: HrmsNotification): InboxCategory {
  if (n.relatedEntityType === "Grievance") return "issues";
  return n.category;
}

function accentFor(cat: InboxCategory) {
  return cat === "issues"
    ? { text: "text-crit", dot: "bg-crit", rule: "border-l-crit", tint: "bg-crit/10" }
    : { ...CATEGORY_ACCENT[cat], tint: `${CATEGORY_ACCENT[cat].dot}/10` };
}
function iconFor(cat: InboxCategory) {
  return cat === "issues" ? AlertTriangle : ICON_FOR[cat];
}

function relTime(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString("en-GB", { month: "short", day: "numeric" });
}
function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * The dedicated /inbox screen. A mail-style split: a categorised list on the
 * left, the selected item's full detail + inline actions on the right.
 * Selecting an unread item marks it read. On a narrow viewport the list and
 * the reader swap in place.
 */
export default function InboxPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HrmsNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [mode, setMode] = useState<"inbox" | "history">("inbox");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true); else setLoading((v) => v);
    try {
      const res = await hrmsApi.listNotifications({ limit: 300 });
      setItems(res.data ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  useLiveRefresh(() => void load(true));

  // Subjects with new activity stay in the inbox as one thread; anything read moves to History.
  const threads = useMemo(() => buildThreads(items, mode), [items, mode]);
  const shown = useMemo(
    () => (tab === "all" ? threads : threads.filter((t) => inboxCategoryOf(t.head) === tab)),
    [threads, tab],
  );
  const toggleThread = (key: string) => setExpanded((s) => { const next = new Set(s); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const counts = useMemo(() => {
    const by: Partial<Record<"all" | InboxCategory, number>> = {};
    for (const n of items) {
      if (n.readAt) continue;
      const c = inboxCategoryOf(n);
      by[c] = (by[c] ?? 0) + 1;
      by.all = (by.all ?? 0) + 1;
    }
    return by;
  }, [items]);

  // The open message stays on screen after it is read, even though it has left the inbox list.
  const selected = items.find((n) => n.id === selectedId) ?? null;

  const patchLocal = (id: string, patch: Partial<HrmsNotification>) =>
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));

  const select = (n: HrmsNotification) => {
    setSelectedId(n.id);
    if (!n.readAt) {
      patchLocal(n.id, { readAt: new Date().toISOString() });
      hrmsApi.markNotificationRead(n.id, true).catch(() => {});
    }
  };

  const setRead = async (n: HrmsNotification, read: boolean) => {
    patchLocal(n.id, { readAt: read ? new Date().toISOString() : null });
    await hrmsApi.markNotificationRead(n.id, read).catch(() => {});
  };

  const markAllRead = async () => {
    setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })));
    await hrmsApi.markAllNotificationsRead().catch(() => {});
  };

  const openEntity = (n: HrmsNotification) => {
    const href = notificationHref(n);
    if (href) navigate(href);
  };

  const replyInChat = (n: HrmsNotification) => void chatAbout(n).then(navigate);

  const quickDecide = async (n: HrmsNotification, decision: "APPROVED" | "REJECTED") => {
    if (deciding) return;
    const remark = await askRemark(decision, n.title);
    if (!remark) return;
    setDeciding(true);
    try {
      await hrmsApi.quickDecideNotification(n.id, decision, remark);
      notify.success(decision === "APPROVED" ? "Approved." : "Rejected.");
      setItems((prev) => prev.filter((x) => x.id !== n.id));
      setSelectedId(null);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not record the decision.");
    } finally {
      setDeciding(false);
    }
  };

  const totalUnread = counts.all ?? 0;

  return (
    <PageContainer title="Inbox">
      <div data-inbox className="flex flex-col rounded-md border border-border bg-card overflow-hidden h-[calc(100vh-11rem)] min-h-[540px] min-w-0">
        {/* header */}
        <div data-inbox-head className="flex items-center gap-3 px-4 h-12 border-b border-border shrink-0">
          <span className="text-section text-foreground">
            {mode === "history" ? "History" : totalUnread > 0 ? `${totalUnread} unread` : "All caught up"}
          </span>
          <span className="flex-1" />
          <button
            onClick={() => { setMode(mode === "inbox" ? "history" : "inbox"); setSelectedId(null); }}
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-field text-caption transition-colors ${mode === "history" ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"}`}
          >
            <History className="w-3.5 h-3.5" /> <span className="m-hide">{mode === "history" ? "Back to inbox" : "History"}</span>
          </button>
          {mode === "inbox" && totalUnread > 0 && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-field text-caption text-muted-foreground hover:text-foreground hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" /> <span className="m-hide">Mark all read</span>
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 flex">
          {/* list column */}
          <div className={`flex flex-col min-h-0 min-w-0 w-full md:w-[360px] md:border-r border-border ${selected ? "hidden @lg:flex" : "flex"}`}>
            {/* tabs */}
            <div data-inbox-tabs className="flex gap-1 px-3 py-2 border-b border-border overflow-x-auto scrollbar-none shrink-0">
              {TABS.map((t) => {
                const n = counts[t.key] ?? 0;
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    data-active={active}
                    onClick={() => setTab(t.key)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 h-7 rounded-field text-caption transition-colors ${
                      active
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-black/[0.03] dark:hover:bg-white/[0.05]"
                    }`}
                  >
                    {t.label}
                    {n > 0 && (
                      <span className={`tabular text-overline leading-none px-1 py-0.5 rounded-full ${active ? "bg-primary/15" : "bg-muted"}`}>
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* rows */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {loading && (
                <div className="px-4 py-10 text-caption text-muted-foreground text-center">Loading…</div>
              )}
              {!loading && shown.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
                  <InboxIcon className="w-7 h-7 opacity-60" />
                  <p className="text-caption">Nothing in {tab === "all" ? "your inbox" : `${tab}`}.</p>
                </div>
              )}
              {!loading && shown.map((t, index) => {
                const day = dayGroup(t.latest);
                const newDay = index === 0 || dayGroup(shown[index - 1].latest) !== day;
                const open = expanded.has(t.key);
                const rowFor = (n: HrmsNotification, isHead: boolean) => {
                const cat = inboxCategoryOf(n);
                const accent = accentFor(cat);
                const Icon = iconFor(cat);
                const active = n.id === selectedId;
                const unread = !n.readAt;
                return (
                  <button
                    data-inbox-row
                    key={n.id}
                    onClick={() => { select(n); if (isHead) for (const u of t.updates) if (!u.readAt) { patchLocal(u.id, { readAt: new Date().toISOString() }); hrmsApi.markNotificationRead(u.id, true).catch(() => {}); } }}
                    className={`group w-full text-left flex gap-3 pl-3 pr-3 py-3 border-b border-b-border/60 border-l-2 transition-colors ${
                      active ? "bg-primary/[0.06] border-l-primary" : `${accent.rule} hover:bg-black/[0.02] dark:hover:bg-white/[0.03]`
                    }`}
                  >
                    <span className={`mt-0.5 shrink-0 w-7 h-7 rounded-md flex items-center justify-center ${accent.tint}`}>
                      <Icon className={`w-3.5 h-3.5 ${n.severity === "critical" ? "text-crit" : accent.text}`} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        {unread && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />}
                        <span className={`truncate text-label ${unread ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
                          {n.title}
                        </span>
                        <span className="ml-auto shrink-0 text-overline text-muted-foreground tabular">{relTime(n.createdAt)}</span>
                      </span>
                      <span className="block truncate text-caption text-muted-foreground mt-0.5">{n.body}</span>
                    </span>
                  </button>
                );
                };
                return (
                  <div key={t.key}>
                    {newDay && <div className="sticky top-0 z-10 border-b border-border bg-muted px-3 py-1.5 text-label font-semibold text-foreground">{day}</div>}
                    {rowFor(t.head, true)}
                    {t.updates.length > 0 && (
                      <button
                        onClick={() => toggleThread(t.key)}
                        className="flex w-full items-center gap-1.5 pl-12 pr-3 py-1.5 text-caption text-primary hover:bg-black/[0.02] dark:hover:bg-white/[0.03] border-b border-b-border/60"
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
          </div>

          {/* reader column */}
          <div data-inbox-reader={selected ? "open" : "closed"} className={`flex-col min-h-0 min-w-0 flex-1 ${selected ? "flex" : "hidden @lg:flex"}`}>

            {!selected ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground px-6 text-center">
                <span className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center">
                  <InboxIcon className="w-6 h-6 opacity-70" />
                </span>
                <p className="text-body text-foreground">Select a message</p>
                <p className="text-caption max-w-xs">
                  Approvals, mentions, reminders and system alerts all land here. Pick one to read it and act on it.
                </p>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-border shrink-0 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => setSelectedId(null)}
                      className="@lg:hidden -ml-1 mr-1 w-7 h-7 flex items-center justify-center rounded-field text-muted-foreground hover:bg-muted"
                      aria-label="Back to list"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    {(() => {
                      const cat = inboxCategoryOf(selected);
                      const a = accentFor(cat);
                      const I = iconFor(cat);
                      return (
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-overline ${a.tint} ${a.text}`}>
                          <I className="w-3 h-3" />
                          {TABS.find((t) => t.key === cat)?.label ?? selected.category}
                        </span>
                      );
                    })()}
                    {selected.severity === "critical" && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-overline bg-crit/10 text-crit">Critical</span>
                    )}
                    <span className="text-caption text-muted-foreground">{fmtDateTime(selected.createdAt)}</span>
                  </div>
                  <h2 className="text-section font-bold text-foreground mt-2 break-words">{selected.title}</h2>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
                  <p className="text-body text-foreground whitespace-pre-wrap break-words max-w-prose leading-relaxed">
                    {selected.body}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 px-6 py-3.5 border-t border-border shrink-0">
                  {selected.quickDecidable && (
                    <>
                      <button
                        disabled={deciding}
                        onClick={() => quickDecide(selected, "APPROVED")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field bg-good text-primary-foreground text-label font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        disabled={deciding}
                        onClick={() => quickDecide(selected, "REJECTED")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field bg-crit text-primary-foreground text-label font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {notificationHref(selected) && (
                    <button
                      onClick={() => openEntity(selected)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field border border-border text-label text-foreground hover:bg-muted transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open
                    </button>
                  )}
                  {canChat(getCurrentUser()) && (
                  <button
                    onClick={() => replyInChat(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field border border-border text-label text-foreground hover:bg-muted transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Reply in chat
                  </button>
                  )}
                  <span className="flex-1" />
                  <button
                    onClick={() => setRead(selected, !selected.readAt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field text-caption text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {selected.readAt ? <><Mail className="w-3.5 h-3.5" /> Mark unread</> : <><MailOpen className="w-3.5 h-3.5" /> Mark read</>}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
