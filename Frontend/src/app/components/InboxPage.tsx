import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  Inbox as InboxIcon, AlertTriangle, ExternalLink, MessageSquare, Check, X, MailOpen, Mail,
} from "lucide-react";
import PageContainer from "./shell/PageContainer";
import { Badge } from "./ui/badge";
import { notify } from "./ui/notify";
import { hrmsApi, HrmsNotification, NotificationCategory } from "../services/hrmsApi";
import { notificationHref } from "../utils/notificationLink";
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
// even though its underlying NotificationCategory is "approvals"/"system" -
// this is a display-only regrouping for the Inbox, not a new category in
// the shared notification model (the popover keeps the original 5).
function inboxCategoryOf(n: HrmsNotification): InboxCategory {
  if (n.relatedEntityType === "Grievance") return "issues";
  return n.category;
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * F0.4 - the dedicated /inbox screen. Outlook-style split: every
 * notification / approval / reminder on the left, categorised; the
 * selected item's full detail + inline actions on the right. Selecting an
 * unread item marks it read.
 */
export default function InboxPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HrmsNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrmsApi.listNotifications({ limit: 300 });
      setItems(res.data ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Mount-time fetch, not a props/state sync - the standard exception.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const shown = useMemo(
    () => (tab === "all" ? items : items.filter((n) => inboxCategoryOf(n) === tab)),
    [items, tab],
  );
  const counts = useMemo(() => {
    const by: Partial<Record<InboxCategory, number>> = {};
    for (const n of items) {
      if (n.readAt) continue;
      const c = inboxCategoryOf(n);
      by[c] = (by[c] ?? 0) + 1;
    }
    return by;
  }, [items]);

  const selected = shown.find((n) => n.id === selectedId) ?? null;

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

  const openEntity = (n: HrmsNotification) => {
    const href = notificationHref(n);
    if (href) navigate(href);
  };

  const replyInChat = (n: HrmsNotification) => {
    const href = notificationHref(n);
    const link = href ? `${window.location.origin}${href}` : "";
    navigate(`/channels?text=${encodeURIComponent(`Regarding "${n.title}" ${link}:\n`)}`);
  };

  const quickDecide = async (n: HrmsNotification, decision: "APPROVED" | "REJECTED") => {
    if (deciding) return;
    setDeciding(true);
    try {
      await hrmsApi.quickDecideNotification(n.id, decision);
      notify.success(decision === "APPROVED" ? "Approved." : "Rejected.");
      setItems((prev) => prev.filter((x) => x.id !== n.id));
      setSelectedId(null);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not record the decision.");
    } finally {
      setDeciding(false);
    }
  };

  return (
    <PageContainer title="Inbox">
      <div className="grid grid-cols-[280px_1fr] rounded-card border border-border bg-card overflow-hidden h-[70vh] min-h-[520px] min-w-0 max-w-full">
        {/* Left: categorised list */}
        <div className="flex flex-col min-h-0 min-w-0 border-r border-border">
          <div className="flex gap-1 px-3 py-2.5 border-b border-border overflow-x-auto shrink-0">
            {TABS.map((t) => {
              const n = t.key === "all" ? Object.values(counts).reduce((a, b) => a + (b ?? 0), 0) : (counts[t.key as InboxCategory] ?? 0);
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`shrink-0 px-2.5 py-1 rounded-pill text-caption transition-colors ${
                    active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                  {n > 0 && <span className={`ml-1 tabular ${active ? "" : "text-crit"}`}>{n}</span>}
                </button>
              );
            })}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {loading && <p className="px-4 py-8 text-caption text-muted-foreground text-center">Loading.</p>}
            {!loading && shown.length === 0 && (
              <p className="px-4 py-10 text-caption text-muted-foreground text-center">Nothing here.</p>
            )}
            {!loading && shown.map((n) => {
              const cat = inboxCategoryOf(n);
              const accent = cat === "issues" ? { text: "text-crit", dot: "bg-crit", rule: "border-crit" } : CATEGORY_ACCENT[cat];
              const Icon = cat === "issues" ? AlertTriangle : ICON_FOR[cat];
              const active = n.id === selectedId;
              return (
                <button
                  key={n.id}
                  onClick={() => select(n)}
                  className={`w-full text-left border-l-2 ${accent.rule} border-b border-b-border/60 px-3.5 py-2.5 transition-colors ${
                    active ? "bg-muted" : "hover:bg-muted/40"
                  } ${n.readAt ? "opacity-60" : ""}`}
                >
                  <div className="flex items-start gap-2">
                    <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${accent.text}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {!n.readAt && <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${accent.dot}`} />}
                        <span className="text-label text-foreground truncate">{n.title}</span>
                      </div>
                      <p className="text-caption text-muted-foreground line-clamp-1">{n.body}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: detail + inline actions */}
        <div className="flex flex-col min-h-0 min-w-0">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <InboxIcon className="w-8 h-8" />
              <p className="text-body">Select an item to read it.</p>
            </div>
          ) : (
            <>
              <div className="px-6 py-4 border-b border-border shrink-0 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={inboxCategoryOf(selected) === "issues" ? "critical" : "secondary"}>
                    {TABS.find((t) => t.key === inboxCategoryOf(selected))?.label ?? selected.category}
                  </Badge>
                  <span className="text-caption text-muted-foreground">{fmtDateTime(selected.createdAt)}</span>
                </div>
                <h2 className="text-page-title text-foreground mt-2 break-words">{selected.title}</h2>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
                <p className="text-body text-foreground whitespace-pre-wrap break-words">{selected.body}</p>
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
                <button
                  onClick={() => replyInChat(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field border border-border text-label text-foreground hover:bg-muted transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Reply in chat
                </button>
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
    </PageContainer>
  );
}
