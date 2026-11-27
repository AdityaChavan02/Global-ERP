import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Check, X, ExternalLink, RefreshCw } from "lucide-react";
import PageContainer from "./shell/PageContainer";
import { notify } from "./ui/notify";
import { hrmsApi, HrmsNotification } from "../services/hrmsApi";
import { notificationHref } from "../utils/notificationLink";

function ago(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

/**
 * The Director's one list of things waiting for a decision. Anything that asks the person to decide shows here;
 * where it can be settled in one click it has Approve and Decline, otherwise it opens the screen where it is decided.
 */
export default function DecisionsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HrmsNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const waiting = useMemo(() => items.filter((n) => n.requiresAction && !n.actionTakenAt), [items]);

  const decide = async (n: HrmsNotification, decision: "APPROVED" | "REJECTED") => {
    if (busy) return;
    setBusy(n.id);
    try {
      await hrmsApi.quickDecideNotification(n.id, decision);
      notify.success(decision === "APPROVED" ? "Approved." : "Declined.");
      setItems((prev) => prev.filter((x) => x.id !== n.id));
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not record the decision.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <PageContainer title="Decisions">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted-foreground">
          {loading ? "Loading…" : waiting.length === 0 ? "Nothing is waiting for you." : `${waiting.length} waiting for your decision`}
        </p>
        <button onClick={load} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" aria-label="Refresh">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>
      <div className="rounded-md border border-border bg-card divide-y divide-border">
        {waiting.map((n) => {
          const href = notificationHref(n);
          return (
            <div key={n.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">{n.title}</div>
                {n.body && <div className="text-sm text-muted-foreground line-clamp-2">{n.body}</div>}
                <div className="text-xs text-muted-foreground mt-0.5">{ago(n.createdAt)}</div>
              </div>
              {n.quickDecidable && (
                <>
                  <button disabled={!!busy} onClick={() => decide(n, "APPROVED")} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50">
                    <Check className="h-4 w-4" /> Approve
                  </button>
                  <button disabled={!!busy} onClick={() => decide(n, "REJECTED")} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm text-foreground disabled:opacity-50">
                    <X className="h-4 w-4" /> Decline
                  </button>
                </>
              )}
              {href && (
                <button onClick={() => navigate(href)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                  <ExternalLink className="h-4 w-4" /> Open
                </button>
              )}
            </div>
          );
        })}
        {!loading && waiting.length === 0 && <div className="px-4 py-10 text-center text-sm text-muted-foreground">All caught up.</div>}
      </div>
    </PageContainer>
  );
}
