import { useEffect, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { SentActions } from "../ui/sent-actions";
import { Check, X } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";

interface Row {
  id: string; employeeId: string; employeeName?: string; department?: string | null; workDate: string; appliesOn: string;
  stayedMinutes: number; graceMinutes: number; reason: string; status: "PENDING" | "APPROVED" | "REJECTED"; decisionNote: string | null; requestedAt: string; seniorOnly?: boolean;
}
const hrs = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
const fmt = (k: string) => new Date(`${k}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
const TONE: Record<string, "success" | "warning" | "critical"> = { APPROVED: "success", PENDING: "warning", REJECTED: "critical" };

function RequestForm({ onSent }: { onSent: () => void }) {
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const [date, setDate] = useState(yesterday);
  const [reason, setReason] = useState("");
  const [stay, setStay] = useState<{ minutes: number; seen: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setStay(null);
    request<{ success: boolean; stayedMinutes: number; lastPunchOut: string | null }>(`/late-stay/preview?workDate=${date}`)
      .then((r) => { if (alive && r.success) setStay({ minutes: r.stayedMinutes, seen: !!r.lastPunchOut }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [date]);

  const send = async () => {
    setBusy(true);
    try {
      const r = await request<{ success: boolean; message?: string }>(`/late-stay`, { method: "POST", body: JSON.stringify({ workDate: date, reason }) });
      if (r.success) { notify.success("Sent to HR."); setReason(""); onSent(); } else notify.error(r.message || "Could not send.");
    } catch (e: any) { notify.error(e?.message || "Could not send."); }
    finally { setBusy(false); }
  };

  return (
    <div className="rounded-card border border-border bg-card p-4 space-y-3 max-w-xl">
      <h2 className="text-section text-foreground">Request a waiver</h2>
      <div className="space-y-1">
        <Label>The day you stayed late</Label>
        <Input type="date" style={{ width: "auto", maxWidth: "100%" }} max={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} />
        <p className="text-caption text-muted-foreground">
          {stay === null ? "Checking your punches." : !stay.seen ? "No punch-out is recorded for that day yet." : stay.minutes < 30 ? "The records show you left within 30 minutes of your shift end." : `The records show you stayed ${hrs(stay.minutes)} beyond your shift.`}
        </p>
      </div>
      <div className="space-y-1">
        <Label>Why did you stay late?</Label>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="For example: machine breakdown, urgent delivery, job finishing"
          className="w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none" />
      </div>
      <Button onClick={send} disabled={busy || !reason.trim() || !stay || stay.minutes < 30}>{busy ? "Sending." : "Send"}</Button>
    </div>
  );
}

function List({ rows, hr, onChanged }: { rows: Row[]; hr: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [graceMin, setGraceMin] = useState<Record<string, string>>({});
  const decide = async (r: Row, decision: "APPROVED" | "REJECTED") => {
    setBusy(r.id);
    try {
      const res = await request<{ success: boolean; message?: string }>(`/late-stay/${r.id}/decide`, {
        method: "POST", body: JSON.stringify({ decision, graceMinutes: decision === "APPROVED" && graceMin[r.id] ? Math.round(parseFloat(graceMin[r.id]) * 60) : undefined }),
      });
      if (res.success) { notify.success(decision === "APPROVED" ? "Approved." : "Declined."); onChanged(); } else notify.error(res.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(null); }
  };
  if (rows.length === 0) return <p className="text-caption text-muted-foreground">Nothing here yet.</p>;
  const label = (r: Row) => (r.status === "PENDING" ? (r.seniorOnly ? "With senior management" : "Waiting for HR") : r.status === "APPROVED" ? "Approved" : "Declined");
  return (
    <>
    <ul className="space-y-3 md:hidden">
      {rows.map((r) => (
        <li key={r.id} className="rounded-card border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {hr && <div className="truncate text-label font-semibold text-foreground">{r.employeeName}</div>}
              <div className={hr ? "text-caption text-muted-foreground" : "text-body font-semibold text-foreground"}>{fmt(r.workDate)}</div>
            </div>
            <Badge variant={TONE[r.status]} className="shrink-0">{label(r)}</Badge>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-caption">
            <div><div className="text-muted-foreground">Beyond shift</div><div className="font-medium text-foreground">{hrs(r.stayedMinutes)}</div></div>
            <div><div className="text-muted-foreground">Grace for</div><div className="font-medium text-foreground">{fmt(r.appliesOn)}{r.status === "APPROVED" ? ` · ${hrs(r.graceMinutes)}` : ""}</div></div>
          </div>
          <p className="mt-3 text-caption text-foreground">{r.reason}</p>
          {r.decisionNote && <p className="mt-1 text-caption text-muted-foreground">HR: {r.decisionNote}</p>}
          {!hr && r.status === "PENDING" && (
            <div className="mt-2 flex justify-end">
              <SentActions kind="late-stay" id={r.id} what="waiver request" onDone={onChanged} fields={[{ name: "reason", label: "Reason", value: r.reason, type: "long" }]} />
            </div>
          )}
          {hr && r.status === "PENDING" && !r.seniorOnly && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Input className="h-9 w-24" inputMode="decimal" placeholder={`${(r.stayedMinutes / 60).toFixed(1)} h`} value={graceMin[r.id] ?? ""} onChange={(e) => setGraceMin((p) => ({ ...p, [r.id]: e.target.value.replace(/[^\d.]/g, "") }))} />
              <Button write size="sm" disabled={busy === r.id} onClick={() => decide(r, "APPROVED")}><Check className="w-3 h-3" /> Approve</Button>
              <Button write size="sm" variant="ghost" disabled={busy === r.id} onClick={() => decide(r, "REJECTED")}><X className="w-3 h-3" /> Decline</Button>
            </div>
          )}
        </li>
      ))}
    </ul>
    <div className="hidden rounded-card border border-border overflow-x-auto md:block">
      <table className="w-full text-caption">
        <thead><tr className="text-left text-muted-foreground bg-muted/40">
          {hr && <th className="px-3 py-2">Person</th>}
          <th className="px-3 py-2">Stayed on</th><th className="px-3 py-2">Beyond shift</th><th className="px-3 py-2">Grace for</th><th className="px-3 py-2">Reason</th><th className="px-3 py-2">Status</th>{hr ? <th className="px-3 py-2">Decision</th> : <th className="px-3 py-2" aria-label="Actions" />}
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border align-top">
              {hr && <td className="px-3 py-2"><div className="text-label text-foreground">{r.employeeName}</div><div className="text-muted-foreground">{r.department ?? ""}</div></td>}
              <td className="px-3 py-2">{fmt(r.workDate)}</td>
              <td className="px-3 py-2">{hrs(r.stayedMinutes)}</td>
              <td className="px-3 py-2">{fmt(r.appliesOn)}{r.status === "APPROVED" ? ` · ${hrs(r.graceMinutes)}` : ""}</td>
              <td className="px-3 py-2 max-w-[22rem]">{r.reason}{r.decisionNote ? <div className="text-muted-foreground">HR: {r.decisionNote}</div> : null}</td>
              <td className="px-3 py-2"><Badge variant={TONE[r.status]}>{r.status === "PENDING" ? (r.seniorOnly ? "With senior management" : "Waiting for HR") : r.status === "APPROVED" ? "Approved" : "Declined"}</Badge></td>
              {!hr && (
                <td className="px-3 py-2 text-right">
                  {r.status === "PENDING" && (
                    <SentActions kind="late-stay" id={r.id} what="waiver request" onDone={onChanged}
                      fields={[{ name: "reason", label: "Reason", value: r.reason, type: "long" }]} />
                  )}
                </td>
              )}
              {hr && (
                <td className="px-3 py-2">
                  {r.status === "PENDING" && r.seniorOnly ? <span className="text-caption text-muted-foreground">Senior management decides</span> : r.status === "PENDING" ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Input className="h-7 w-20" inputMode="decimal" placeholder={`${(r.stayedMinutes / 60).toFixed(1)} h`} value={graceMin[r.id] ?? ""} onChange={(e) => setGraceMin((p) => ({ ...p, [r.id]: e.target.value.replace(/[^\d.]/g, "") }))} title="Hours of grace (leave blank for everything they stayed)" />
                      <Button write size="xs" disabled={busy === r.id} onClick={() => decide(r, "APPROVED")}><Check className="w-3 h-3" /> Approve</Button>
                      <Button write size="xs" variant="ghost" disabled={busy === r.id} onClick={() => decide(r, "REJECTED")}><X className="w-3 h-3" /> Decline</Button>
                    </div>
                  ) : <span className="text-muted-foreground">{r.status === "APPROVED" ? "Done" : "Done"}</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** mine: the person own grace requests, in My HR. manage: the requests waiting for HR to decide. */
export default function LateStayHrms({ mode = "manage" }: { mode?: "mine" | "manage" }) {
  const user = getCurrentUser();
  const hr = worksFor(user, "late_stay");
  const [mine, setMine] = useState<Row[]>([]);
  const [all, setAll] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const m = await request<{ success: boolean; data: Row[] }>(`/late-stay/mine`);
      if (m.success) setMine(m.data);
      if (hr) { const a = await request<{ success: boolean; data: Row[] }>(`/late-stay`); if (a.success) setAll(a.data); }
    } catch { /* shown as empty */ }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [hr]);
  useLiveRefresh(() => void load());

  return (
    <PageContainer title={mode === "mine" ? "Late Arrival Waiver" : "Waiver Requests"}>
      <div className="space-y-6">
        {mode === "manage" && hr && (
          <section className="space-y-2">
            <h2 className="text-section text-foreground">Requests from everyone</h2>
            <List rows={all} hr onChanged={load} />
          </section>
        )}
        {mode === "mine" && <RequestForm onSent={load} />}
        {mode === "mine" && (<section className="space-y-2">
          <h2 className="text-section text-foreground">My requests</h2>
          <List rows={mine} hr={false} onChanged={load} />
        </section>)}
      </div>
    </PageContainer>
  );
}
