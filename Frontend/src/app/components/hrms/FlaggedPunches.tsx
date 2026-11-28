import { useCallback, useEffect, useState } from "react";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

interface Flagged { id: string; name: string; at: string; reason: string | null }

/** Phone punches the system could not confirm, waiting for a decision. Shows nothing when there are none. */
export default function FlaggedPunches() {
  const [rows, setRows] = useState<Flagged[]>([]);
  const load = useCallback(() => {
    request<{ success: boolean; flagged: Flagged[] }>("/phone-punch/admin").then((r) => setRows(r.flagged ?? [])).catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);
  if (rows.length === 0) return null;

  const decide = async (id: string, decision: "APPROVED" | "REJECTED") => {
    try {
      await request(`/phone-punch/admin/log/${id}/decide`, { method: "POST", body: JSON.stringify({ decision }) });
      notify.success(decision === "APPROVED" ? "Approved. The punch was recorded." : "Declined.");
      load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save.");
    }
  };

  return (
    <div className="mb-3 space-y-2">
      <div className="text-caption font-semibold text-muted-foreground">Phone punches to confirm ({rows.length})</div>
      {rows.map((f) => (
        <div key={f.id} className="m-card flex items-center gap-2 border border-border">
          <div className="min-w-0 flex-1">
            <div className="truncate text-label font-semibold">{f.name}</div>
            <div className="text-caption text-muted-foreground">{new Date(f.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {f.reason}</div>
          </div>
          <Button write size="sm" onClick={() => decide(f.id, "APPROVED")}>Approve</Button>
          <Button write size="sm" variant="ghost" onClick={() => decide(f.id, "REJECTED")}>Decline</Button>
        </div>
      ))}
    </div>
  );
}
