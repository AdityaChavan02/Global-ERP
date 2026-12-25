import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Card, CardContent } from "../ui/card";
import { notify } from "../ui/notify";
import { API_BASE, request } from "../../services/apiClient";

/** Salary ledger (payroll), and the employee's own look at this month and last month. */

interface Row { month: number; year: number; label: string; payable: number | null; paid: number | null; difference: number | null; reason: string; remarks: string[]; openQueries: number }
interface Query { id: string; pay_year?: number; pay_month?: number; message: string; status: string; reply: string }

const rs = (n: number | null | undefined) => (n === null || n === undefined ? "-" : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
const fail = (e: unknown) => notify.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
/** The higher of the two figures is green, the lower one red. Equal figures stay plain. */
const tint = (mine: number | null, other: number | null) =>
  mine === null || other === null || mine === other ? "" : mine > other ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200";

export function LedgerDownload() {
  return (
    <Button variant="outline" size="sm" onClick={() => { window.location.href = `${API_BASE}/salary-ledger/export`; }}>
      <Download className="mr-1.5 h-4 w-4" />Salary ledger (Excel)
    </Button>
  );
}

function EntryRow({ empNo, row, onSaved }: { empNo: string; row: Row; onSaved: () => void }) {
  const [paid, setPaid] = useState(row.paid === null ? "" : String(row.paid));
  const [reason, setReason] = useState(row.reason);
  const save = async () => {
    if (paid === (row.paid === null ? "" : String(row.paid)) && reason === row.reason) return;
    try { await request(`/salary-ledger/${encodeURIComponent(empNo)}/${row.year}/${row.month}`, { method: "PUT", body: JSON.stringify({ paid: paid === "" ? null : Number(paid), reason }) }); onSaved(); } catch (e) { fail(e); }
  };
  const paidNumber = paid === "" ? null : Number(paid);
  return (
    <tr className="border-t border-border align-top">
      <td className="whitespace-nowrap px-2 py-2 font-medium">{row.label}{row.openQueries > 0 && <div className="text-[11px] font-medium text-amber-600">Question open</div>}</td>
      <td className="px-1 py-1.5"><div className={`rounded-md px-2 py-1 text-right tabular ${tint(row.payable, paidNumber)}`}>{rs(row.payable)}</div></td>
      <td className="px-1 py-1.5">
        <Input aria-label={`Paid for ${row.label}`} type="number" inputMode="decimal" className={`h-8 w-28 text-right text-caption tabular ${tint(paidNumber, row.payable)}`} value={paid} onChange={(e) => setPaid(e.target.value)} onBlur={() => void save()} />
        {paid === "" && row.payable !== null && <button type="button" className="mt-0.5 text-[11px] text-primary hover:underline" onClick={() => setPaid(String(row.payable))}>Same as payable</button>}
      </td>
      <td className="px-1 py-1.5">
        <textarea aria-label={`Reason for ${row.label}`} rows={2} className="w-full min-w-40 rounded-field border border-border bg-background px-2 py-1 text-caption" placeholder={row.difference ? "Why is it different?" : "Reason"} value={reason} onChange={(e) => setReason(e.target.value)} onBlur={() => void save()} />
        {row.remarks.length > 0 && <div className="text-[11px] leading-snug text-muted-foreground">{row.remarks.join(" · ")}</div>}
      </td>
    </tr>
  );
}

function Question({ q, onDone }: { q: Query; onDone: () => void }) {
  const [reply, setReply] = useState("");
  const send = async () => { try { await request(`/salary-ledger/queries/${q.id}`, { method: "PUT", body: JSON.stringify({ reply }) }); onDone(); } catch (e) { fail(e); } };
  return (
    <div className="rounded-field border border-border p-2 text-caption">
      <div className="text-muted-foreground">{q.pay_month}/{q.pay_year} · {q.status === "OPEN" ? "Open" : "Answered"}</div>
      <div className="text-foreground">{q.message}</div>
      {q.status === "OPEN" ? (
        <div className="mt-1.5 flex gap-2"><Input className="h-8 text-caption" placeholder="Reply" value={reply} onChange={(e) => setReply(e.target.value)} /><Button size="sm" disabled={!reply.trim()} onClick={() => void send()}>Send</Button></div>
      ) : <div className="mt-1 text-muted-foreground">Reply: {q.reply}</div>}
    </div>
  );
}

export function LedgerDrawer({ person, onClose }: { person: { empNo: string; name: string } | null; onClose: () => void }) {
  const [data, setData] = useState<{ rows: Row[]; queries: Query[] } | null>(null);
  const empNo = person?.empNo;
  const load = useCallback(async () => {
    if (!empNo) return;
    try { setData((await request<{ data: { rows: Row[]; queries: Query[] } }>(`/salary-ledger/${encodeURIComponent(empNo)}`)).data); } catch (e) { fail(e); }
  }, [empNo]);
  useEffect(() => { setData(null); void load(); }, [load]);
  return (
    <ResizableDrawer open={!!person} onClose={onClose} title={person?.name} subtitle={person ? `${person.empNo} · Salary ledger` : undefined} defaultWidth={720}>
      {person && (
        <div className="space-y-4 p-4">
          {!data ? <div className="py-8 text-center text-caption text-muted-foreground">Loading...</div> : (
            <>
              <div className="overflow-x-auto rounded-card border border-border">
                <table className="w-full text-caption">
                  <thead className="bg-muted/60 text-left text-muted-foreground"><tr><th className="px-2 py-2 font-medium">Month</th><th className="px-2 py-2 text-right font-medium">Payable</th><th className="px-2 py-2 font-medium">Paid</th><th className="px-2 py-2 font-medium">Reason</th></tr></thead>
                  <tbody>{data.rows.map((r) => <EntryRow key={`${empNo}-${r.year}-${r.month}-${r.payable}`} empNo={person.empNo} row={r} onSaved={() => void load()} />)}</tbody>
                </table>
                {!data.rows.length && <div className="py-6 text-center text-caption text-muted-foreground">No salary for this year yet.</div>}
              </div>
              {data.queries.length > 0 && (
                <div className="space-y-2"><div className="text-caption font-semibold text-foreground">Questions from {person.name}</div>{data.queries.map((q) => <Question key={q.id} q={q} onDone={() => void load()} />)}</div>
              )}
            </>
          )}
        </div>
      )}
    </ResizableDrawer>
  );
}

interface Current { label: string; otHours: number | null; advance: number; advanceLeft: number; emi: number; halfDays: number; lates: number }
interface Preview {
  label: string; canRaise: boolean; lastDay: number; remarks: string[]; advanceLeft: number; queries: Query[];
  running: boolean;
  days: { date: string; in: string; out: string; punches: string; hours: number | null; status: string; why: string; cut: number }[];
  slip: null | Record<string, number>;
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-field border border-border px-3 py-2"><div className="text-section font-semibold tabular text-foreground">{value}</div><div className="text-[11px] text-muted-foreground">{label}</div></div>
);

/** This month so far: only the figures that apply to the person. */
export function MyMonthCard() {
  const [c, setC] = useState<Current | null>(null);
  useEffect(() => { request<{ data: Current }>("/salary-preview/current").then((r) => setC(r.data)).catch(() => undefined); }, []);
  if (!c) return null;
  const stats = [
    c.otHours !== null && { label: "OT hours", value: `${c.otHours} h` },
    c.advance > 0 && { label: "Advance this month", value: rs(c.advance) },
    c.advanceLeft > 0 && { label: "Advance still to pay", value: rs(c.advanceLeft) },
    c.emi > 0 && { label: "EMI this month", value: rs(c.emi) },
    { label: "Half days", value: String(c.halfDays) },
    { label: "Late days", value: String(c.lates) },
  ].filter(Boolean) as { label: string; value: string }[];
  return (
    <Card><CardContent className="pt-4">
      <div className="mb-2 text-overline text-muted-foreground">{c.label} so far</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{stats.map((s) => <Stat key={s.label} {...s} />)}</div>
    </CardContent></Card>
  );
}

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" });

/** Last month, worked out in full, with a way to ask about it until the 5th. */
export function MySalaryPreview() {
  const [p, setP] = useState<Preview | null>(null);
  const [open, setOpen] = useState(() => new Date().getDate() <= 5);
  const [message, setMessage] = useState("");
  const load = useCallback(() => { request<{ data: Preview }>("/salary-preview").then((r) => { setP(r.data); if (r.data.running) setOpen(true); }).catch(() => undefined); }, []);
  useEffect(load, [load]);
  if (!p?.slip) return null;
  const s = p.slip;
  const send = async () => { try { await request("/salary-preview/query", { method: "POST", body: JSON.stringify({ message }) }); setMessage(""); notify.success("Your question was sent to HR."); load(); } catch (e) { fail(e); } };
  const amounts = (rows: [string, number | undefined][]) => rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3 px-1.5 py-1"><span>{k}</span><span className="tabular">{rs(v!)}</span></div>);
  const total = (label: string, v: number) => <div className="mt-1 flex justify-between gap-3 border-t-[1.5px] border-foreground px-1.5 pt-1.5 font-semibold"><span>{label}</span><span className="tabular">{rs(v)}</span></div>;
  const heading = (text: string) => <div className="mb-1.5 border-b-[1.5px] border-primary pb-1 text-overline text-primary">{text}</div>;
  const figures: [string, string][] = [
    ["Paid days", `${s.paidDays} / ${s.totalDays}`],
    ["Without pay", `${s.lopDays ?? 0}`],
    ...(s.otHours ? [["Overtime", `${s.otHours} h`] as [string, string]] : []),
    ...(p.advanceLeft > 0 ? [["Advance left", rs(p.advanceLeft)] as [string, string]] : []),
  ];
  return (
    <Card><CardContent className="pt-4">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><span className="block text-body font-semibold text-foreground">Salary report, {p.label}</span>
          <span className="block text-caption text-muted-foreground">{p.canRaise ? `Check it and raise any question by the ${p.lastDay}th.` : "The time for questions on this month is over."}</span></span>
        <span className="text-section font-semibold tabular text-foreground">{rs(s.netPayable)}</span>
      </button>
      {open && (
        <div className="mx-auto mt-4 max-w-3xl space-y-5 border-t border-border pt-4 text-caption text-foreground">
          <div className="border-b-2 border-primary pb-3 text-center">
            <div className="text-body font-bold uppercase">Sukhakarta Engineering Cluster</div>
            <div className="text-[11px] text-muted-foreground">J535, Near Gavali Matha, MIDC, Bhosari, Pune, Pimpri-Chinchwad, Maharashtra 411026</div>
            <div className="mt-3 text-caption font-bold uppercase tracking-wide text-primary">Salary report | {p.label}</div>
          </div>
          <div className="flex divide-x divide-border border border-border bg-muted/40 text-center">
            {figures.map(([k, v]) => <div key={k} className="flex-1 px-1 py-2"><div className="text-[11px] text-muted-foreground">{k}</div><div className="text-section font-semibold tabular">{v}</div></div>)}
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <div>{heading("EARNINGS")}{amounts([["Basic salary", s.basicSalary], ["House rent allowance", s.hra], ["Special / flexi allowance", s.flexiAllowance], ["Conveyance allowance", s.conveyance], ["Medical allowance", s.medicalAllowance], ["Overtime", s.overtime]])}{total("Gross earnings", s.grossEarnings ?? s.netPayable + (s.totalDeductions ?? 0))}</div>
            <div>{heading("DEDUCTIONS")}{amounts([["Provident fund", s.epf], ["Professional tax", s.pt], ["ESI", s.esi], ["Income tax (TDS)", s.tds], ["Salary advance", s.advance], ["EMI", s.emi]])}{total("Total deductions", s.totalDeductions ?? 0)}</div>
          </div>
          <div className="flex items-center justify-between gap-3 bg-primary px-4 py-3 text-primary-foreground">
            <span className="text-overline">NET PAYABLE</span><span className="text-2xl font-bold tabular">{rs(s.netPayable)}</span>
          </div>
          <div>
            {heading("DAY BY DAY")}
            <div className="mb-1.5 text-muted-foreground">Days absent or half: {p.days.reduce((n, d) => n + d.cut, 0)} (shaded). Covered by leave: {s.leaveAdjusted ?? 0}. Covered by arrear days: {s.arrearAdjusted ?? 0}. Taken from salary: {s.lopDays ?? 0}.{p.running ? " The month is not over, so the figures can still change." : ""}</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead className="bg-muted/60"><tr>{["Date", "Day counted as", "In", "Out", "Hours", "Machine / phone log", "Cut", "Why"].map((h) => <th key={h} className="border border-border px-1.5 py-1 font-semibold">{h}</th>)}</tr></thead>
                <tbody>
                  {p.days.map((d) => (
                    <tr key={d.date} className={d.cut ? "bg-destructive/10" : ""}>
                      {[day(d.date), d.status, d.in, d.out, d.hours ?? "", d.punches || "-", d.cut || "", d.why].map((v, i) => <td key={i} className={`border border-border px-1.5 py-1 align-top ${i === 0 ? "whitespace-nowrap" : ""}`}>{v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="space-y-2">
            {p.queries.map((q) => <div key={q.id} className="rounded-field border border-border p-2"><div>{q.message}</div><div className="text-muted-foreground">{q.status === "OPEN" ? "Waiting for HR" : `HR: ${q.reply}`}</div></div>)}
            {p.canRaise && <div className="flex gap-2"><Input className="h-8 text-caption" placeholder="Something not right? Write it here" value={message} onChange={(e) => setMessage(e.target.value)} /><Button size="sm" disabled={!message.trim()} onClick={() => void send()}>Send to HR</Button></div>}
          </div>
        </div>
      )}
    </CardContent></Card>
  );
}
