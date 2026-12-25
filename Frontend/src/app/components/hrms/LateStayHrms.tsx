import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { measured } from "../../utils/measured";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { SentActions } from "../ui/sent-actions";
import { Check, X } from "lucide-react";
import { InsightsSection } from "../ui/insights-section";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { Bar, Tiles } from "./ReviewKit";
import { Bars, Donut } from "../charts/kit";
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
  const [stay, setStay] = useState<{ minutes: number; seen: boolean; min: number; pct: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setStay(null);
    request<{ success: boolean; stayedMinutes: number; lastPunchOut: string | null; minMinutes?: number; gracePercent?: number }>(`/late-stay/preview?workDate=${date}`)
      .then((r) => { if (alive && r.success) setStay({ minutes: r.stayedMinutes, seen: !!r.lastPunchOut, min: r.minMinutes ?? 60, pct: r.gracePercent ?? 50 }); })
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
          {stay === null ? "Checking your punches." : !stay.seen ? "No punch-out is recorded for that day yet." : `You stayed ${hrs(stay.minutes)} beyond your shift.`}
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
  if (rows.length === 0) return <p className="text-caption text-muted-foreground">All caught up. Nothing here yet.</p>;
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

function Manage({ all, onChanged, embedded = false, extSearch = "", extDept = "ALL", insightsSlot }: { all: Row[]; onChanged: () => void; embedded?: boolean; extSearch?: string; extDept?: string; insightsSlot?: HTMLElement | null }) {
  const [ownSearch, setSearch] = useState("");
  const [ownDept, setDept] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  // Inside Leave & Comp-Off the page search and department filter drive this tab.
  const search = embedded ? extSearch : ownSearch;
  const dept = embedded ? extDept : ownDept;
  const depts = [...new Set(all.map((r) => r.department).filter(Boolean))].sort() as string[];
  const q = search.trim().toLowerCase();
  const rows = all.filter((r) => (dept === "ALL" || r.department === dept) && (status === "ALL" || r.status === status) && (!q || `${r.employeeName ?? ""} ${r.employeeId} ${r.department ?? ""} ${r.reason}`.toLowerCase().includes(q)));
  const count = (st: Row["status"]) => rows.filter((r) => r.status === st).length;
  const approvedMin = rows.filter((r) => r.status === "APPROVED").reduce((t, r) => t + (r.graceMinutes || 0), 0);
  const byDept = new Map<string, { pending: number; approved: number; declined: number }>();
  const counted = measured(rows);
  for (const r of counted) {
    const d = r.department || "No department";
    const x = byDept.get(d) ?? { pending: 0, approved: 0, declined: 0 };
    if (r.status === "PENDING") x.pending++; else if (r.status === "APPROVED") x.approved++; else x.declined++;
    byDept.set(d, x);
  }
  const deptData = [...byDept].map(([name, v]) => ({ name, ...v, total: v.pending + v.approved + v.declined })).sort((a, b) => b.total - a.total).slice(0, 8);
  const byPerson = new Map<string, number>();
  for (const r of counted) byPerson.set(r.employeeName ?? r.employeeId, (byPerson.get(r.employeeName ?? r.employeeId) ?? 0) + 1);
  const topPeople = [...byPerson].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 6);
  const insights = (
        <div className="space-y-4">
        <Tiles items={[
          { label: "Requests", value: rows.length },
          { label: "Waiting", value: count("PENDING"), tone: count("PENDING") ? "text-warn" : "text-foreground" },
          { label: "Approved", value: count("APPROVED"), tone: "text-good" },
          { label: "Grace given", value: `${Math.round((approvedMin / 60) * 10) / 10} h`, hint: `${count("REJECTED")} declined` },
        ]} />
        {rows.length > 0 && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
              <div className="mb-2 text-section font-semibold text-foreground">Outcome</div>
              <Donut data={[{ name: "Approved", value: count("APPROVED"), tone: "green" as const }, { name: "Waiting", value: count("PENDING"), tone: "amber" as const }, { name: "Declined", value: count("REJECTED"), tone: "rose" as const }].filter((d) => d.value > 0)} center={{ value: String(rows.length), label: "requests" }} height={200} />
            </div>
            <div className="rounded-xl border border-border bg-card p-5 lg:col-span-3">
              <div className="mb-2 text-section font-semibold text-foreground">Requests by department</div>
              <Bars data={deptData} xKey="name" stacked layout="vertical" yWidth={130} legend height={Math.max(200, deptData.length * 36)}
                series={[{ key: "approved", name: "Approved", tone: "green" }, { key: "pending", name: "Waiting", tone: "amber" }, { key: "declined", name: "Declined", tone: "rose" }]} />
            </div>
            <div className="rounded-xl border border-border bg-card p-5 lg:col-span-5">
              <div className="mb-2 text-section font-semibold text-foreground">Who asks most often</div>
              <Bars data={topPeople} xKey="name" series={[{ key: "n", name: "Requests", tone: "indigo" }]} height={180} />
            </div>
          </div>
        )}
        </div>
  );
  return (
    <>
      {embedded ? (insightsSlot ? createPortal(insights, insightsSlot) : null) : <InsightsSection id="waivers" title="Across departments">{insights}</InsightsSection>}
      {!embedded && <Bar search={search} onSearch={setSearch} placeholder="Search person, department or reason" onClear={search || dept !== "ALL" || status !== "ALL" ? () => { setSearch(""); setDept("ALL"); setStatus("ALL"); } : undefined}
        selects={[
          { id: "dept", label: "Department", value: dept, onChange: setDept, options: [{ value: "ALL", label: "All departments" }, ...depts.map((d) => ({ value: d, label: d }))] },
          { id: "status", label: "Status", value: status, onChange: setStatus, options: [{ value: "ALL", label: "Any status" }, { value: "PENDING", label: "Waiting" }, { value: "APPROVED", label: "Approved" }, { value: "REJECTED", label: "Declined" }] },
        ]} />}
      <List rows={rows} hr onChanged={onChanged} />
    </>
  );
}

/** mine: the person own grace requests, in My HR. manage: the requests waiting for HR to decide. */
export default function LateStayHrms({ mode = "manage", embedded = false, search = "", dept = "ALL", insightsSlot }: { mode?: "mine" | "manage"; embedded?: boolean; search?: string; dept?: string; insightsSlot?: HTMLElement | null }) {
  const user = getCurrentUser();
  const hr = worksFor(user, "late_stay");
  const [mine, setMine] = useState<Row[]>([]);
  const [all, setAll] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const m = await request<{ success: boolean; data: Row[] }>(`/late-stay/mine`);
      if (m.success) setMine(m.data);
      if (hr) { const a = await request<{ success: boolean; data: Row[] }>(`/late-stay`); if (a.success) setAll(a.data); }
    } catch { /* shown as empty */ }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [hr]);
  useLiveRefresh(() => void load());

  const body = (
      <div className="space-y-6">
        {mode === "manage" && hr && <Manage all={all} onChanged={load} embedded={embedded} extSearch={search} extDept={dept} insightsSlot={insightsSlot} />}
        {mode === "mine" && <RequestForm onSent={load} />}
        {mode === "mine" && (<section className="space-y-2">
          <h2 className="text-section text-foreground">My requests</h2>
          <List rows={mine} hr={false} onChanged={load} />
        </section>)}
      </div>
  );
  return embedded ? body : <PageContainer title={mode === "mine" ? "Late Arrival Waiver" : "Waiver Requests"}>{body}</PageContainer>;
}
