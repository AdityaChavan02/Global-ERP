import { useCallback, useEffect, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { request } from "../../services/apiClient";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { Hint } from "../ui/hint";

interface Row {
  id: string; name: string; work_date: string; time_in: string; time_out: string; days: number; reason: string;
  status: "PENDING_HEAD" | "PENDING_HR" | "APPROVED" | "REJECTED"; head_remark: string | null; remark: string | null;
}
interface Unclaimed { workDate: string; timeIn: string; timeOut: string }

const fmt = (k: string) => new Date(`${k}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
const LABEL = { PENDING_HEAD: "With department head", PENDING_HR: "With Finance & HR", APPROVED: "Approved", REJECTED: "Rejected" } as const;
const TONE = { PENDING_HEAD: "warning", PENDING_HR: "warning", APPROVED: "success", REJECTED: "critical" } as const;
const sayDays = (d: number) => (d >= 1 ? "1 arrear day" : "Half arrear day");
const fail = (e: unknown) => notify.error(e instanceof Error ? e.message : "That did not save. Please try again.");

function Card({ r, hr, onChanged }: { r: Row; hr: boolean; onChanged: () => void }) {
  const [edit, setEdit] = useState(false);
  const [timeIn, setIn] = useState(r.time_in);
  const [timeOut, setOut] = useState(r.time_out);
  const [busy, setBusy] = useState(false);
  const open = r.status === "PENDING_HR" || r.status === "PENDING_HEAD";

  const decide = async (decision: "APPROVED" | "REJECTED") => {
    setBusy(true);
    try {
      await request(`/arrear-requests/${r.id}/decide`, { method: "POST", body: JSON.stringify({ decision, timeIn, timeOut }) });
      notify.success(decision === "APPROVED" ? "Approved." : "Rejected.");
      setEdit(false);
      onChanged();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <li className="rounded-card border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {hr && <div className="text-label font-semibold text-foreground">{r.name}</div>}
          <div className="text-body text-foreground">{fmt(r.work_date)} · {r.time_in} to {r.time_out} · {sayDays(r.days)}</div>
          <p className="text-caption text-muted-foreground">{r.reason}</p>
          {(r.remark || r.head_remark) && <p className="text-caption text-muted-foreground">Note: {r.remark || r.head_remark}</p>}
        </div>
        <Badge variant={TONE[r.status]}>{LABEL[r.status]}</Badge>
      </div>
      {hr && edit && (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div><Label>In</Label><Input type="time" value={timeIn} onChange={(e) => setIn(e.target.value)} /></div>
          <div><Label>Out</Label><Input type="time" value={timeOut} onChange={(e) => setOut(e.target.value)} /></div>
        </div>
      )}
      {hr && (
        <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          {!edit && <Button size="sm" variant="ghost" onClick={() => setEdit(true)}>Edit times</Button>}
          {(open || edit || r.status === "REJECTED") && <Button size="sm" disabled={busy} onClick={() => decide("APPROVED")}>Approve</Button>}
          {(open || (edit && r.status === "APPROVED")) && <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("REJECTED")}>Reject</Button>}
        </div>
      )}
    </li>
  );
}

/** Finance & HR: every arrear request, including rejected ones they may correct and approve. Hidden from everyone else. */
export function AllArrearRequests() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(() => { request<{ data: Row[] }>("/arrear-requests").then((r) => setRows(r.data)).catch(() => setRows(null)); }, []);
  useEffect(load, [load]);
  useLiveRefresh(load);
  if (!rows?.length) return null;
  return (
    <section className="mt-6 space-y-3">
      <h2 className="text-section text-foreground">All arrear requests</h2>
      <ul className="space-y-3">{rows.map((r) => <Card key={r.id} r={r} hr onChanged={load} />)}</ul>
    </section>
  );
}

/** The employee's own page: weekly-off days worked, and the request for each. */
export default function MyArrearRequests() {
  const [rows, setRows] = useState<Row[]>([]);
  const [due, setDue] = useState<Unclaimed[]>([]);
  const [date, setDate] = useState("");
  const [timeIn, setIn] = useState("");
  const [timeOut, setOut] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    request<{ data: Row[]; unclaimed: Unclaimed[] }>("/arrear-requests/mine").then((r) => { setRows(r.data); setDue(r.unclaimed); }).catch(fail);
  }, []);
  useEffect(load, [load]);
  useLiveRefresh(load);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await request("/arrear-requests", { method: "POST", body: JSON.stringify({ workDate: date, timeIn, timeOut, reason }) });
      notify.success("Sent for approval.");
      setDate(""); setIn(""); setOut(""); setReason("");
      load();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  return (
    <PageContainer title="Arrear Request">
      {due.map((d) => (
        <button key={d.workDate} type="button" onClick={() => { setDate(d.workDate); setIn(d.timeIn); setOut(d.timeOut); }}
          className="mb-3 block w-full rounded-field border border-warn/40 bg-warn-soft px-3 py-3 text-left text-body text-foreground">
          You worked on {fmt(d.workDate)}. An arrear request is required. Tap to fill it in.
        </button>
      ))}
      <form onSubmit={send} className="max-w-xl space-y-3 rounded-card border border-border bg-card p-4">
        <div className="flex justify-end"><Hint>For work on a weekly off (Thursday). 3 hours or more is half an arrear day, 6 hours or more is a full day. It counts once your department head and Finance &amp; HR approve it.</Hint></div>
        <div><Label htmlFor="ar-date">Day you worked</Label><Input id="ar-date" type="date" max={new Date().toLocaleDateString("en-CA")} value={date} onChange={(e) => setDate(e.target.value)} required /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="ar-in">Came in</Label><Input id="ar-in" type="time" value={timeIn} onChange={(e) => setIn(e.target.value)} required /></div>
          <div><Label htmlFor="ar-out">Left</Label><Input id="ar-out" type="time" value={timeOut} onChange={(e) => setOut(e.target.value)} required /></div>
        </div>
        <div>
          <Label htmlFor="ar-why">Why were you working?</Label>
          <textarea id="ar-why" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required className="w-full resize-none rounded-field border border-border bg-background px-3 py-2 text-caption" />
        </div>
        <Button type="submit" disabled={busy}>{busy ? "Sending." : "Send"}</Button>
      </form>
      <ul className="mt-6 space-y-3">{rows.map((r) => <Card key={r.id} r={r} hr={false} onChanged={load} />)}</ul>
    </PageContainer>
  );
}
