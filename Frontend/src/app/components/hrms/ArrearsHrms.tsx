import { Fragment, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { hrmsApi, ArrearsResponse, ArrearsRow } from "../../services/hrmsApi";
import { getCurrentUser, canEditArea } from "../../utils/auth";

/**
 * Arrears: weekly-off days that people worked. They are counted for the financial year (April to
 * March) and used up against absences, half days cut for lateness and weekly offs lost to the
 * sandwich rule, so HR can see exactly what was adjusted and what is left.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const n2 = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function ArrearsHrms() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState<ArrearsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ employeeId: "", workDate: "", days: "1", note: "" });
  const canEdit = canEditArea(getCurrentUser(), "attendance");

  async function load() {
    setLoading(true);
    try {
      setData(await hrmsApi.getArrears(month, year));
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month, year]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.empNo.toLowerCase().includes(q));
  }, [data, search]);

  async function addCredit() {
    const days = Number(form.days);
    if (!form.employeeId || !form.workDate || !(days > 0)) { notify.error("Choose a person, a date and the days worked."); return; }
    try {
      await hrmsApi.addArrearCredit({ employeeId: form.employeeId, workDate: form.workDate, days, note: form.note || undefined });
      notify.success("Arrears added.");
      setForm({ employeeId: "", workDate: "", days: "1", note: "" });
      load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not add.");
    }
  }
  async function removeCredit(id: string) {
    try { await hrmsApi.deleteArrearCredit(id); load(); } catch (e) { notify.error(e instanceof Error ? e.message : "Could not remove."); }
  }

  const years = [now.getFullYear() - 1, now.getFullYear()];
  const nameOf = (empNo: string) => data?.rows.find((r) => r.empNo === empNo)?.name ?? empNo;
  const th = "px-2 py-2 text-left text-caption font-semibold whitespace-nowrap border-b border-border";
  const td = "px-2 py-1.5 text-label tabular-nums whitespace-nowrap";

  return (
    <Card className="border-border">
      <CardContent className="pt-6 space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <div className="text-overline text-muted-foreground mb-1">Arrears, financial year {data?.financialYear ?? ""}</div>
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search by name or employee no..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
            </div>
          </div>
          <div className="flex gap-2">
            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
              <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-caption text-muted-foreground max-w-3xl">
          A weekly off that someone works counts as 1 arrear day (0.5 for a half day). Arrears are used up, within the financial
          year, against absences, half days cut for lateness and weekly offs lost because the person was absent the day before and after.
          What is not used stays for the rest of the year and lapses on 31 March; it is not carried to the next year.
        </p>

        <div className="overflow-x-auto min-w-0 border border-border rounded-md">
          <table className="w-full border-collapse">
            <thead className="bg-muted">
              <tr>
                <th className={th}>Emp no.</th>
                <th className={th}>Name</th>
                <th className={th}>Brought forward</th>
                <th className={th}>Earned this month</th>
                <th className={th}>Days lost this month</th>
                <th className={th}>Adjusted</th>
                <th className={th}>Loss of pay left</th>
                <th className={th}>Arrears left</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} className="text-center text-muted-foreground py-8">Loading...</td></tr>}
              {!loading && rows.length === 0 && <tr><td colSpan={8} className="text-center text-muted-foreground py-8">No one to show.</td></tr>}
              {!loading && rows.map((r: ArrearsRow) => (
                <Fragment key={r.empNo}>
                  <tr className="border-b border-border/60 hover:bg-muted/60 cursor-pointer" onClick={() => setOpen(open === r.empNo ? null : r.empNo)}>
                    <td className={`${td} font-mono text-muted-foreground`}>{r.empNo}</td>
                    <td className={`${td} font-medium text-foreground`}>{r.name}</td>
                    <td className={td}>{n2(r.opening)}</td>
                    <td className={td}>{n2(r.earned)}</td>
                    <td className={td}>{n2(r.absences)}</td>
                    <td className={td}>{n2(r.adjusted)}</td>
                    <td className={`${td} ${r.absences - r.adjusted > 0 ? "text-destructive font-semibold" : ""}`}>{n2(r.absences - r.adjusted)}</td>
                    <td className={`${td} font-semibold`}>{n2(r.closing)}</td>
                  </tr>
                  {open === r.empNo && (
                    <tr key={`${r.empNo}-detail`} className="bg-muted/40">
                      <td colSpan={8} className="px-4 py-3">
                        <table className="text-label">
                          <thead>
                            <tr className="text-caption text-muted-foreground">
                              <th className="pr-6 text-left">Month</th><th className="pr-6 text-left">B/F</th><th className="pr-6 text-left">Earned</th>
                              <th className="pr-6 text-left">Lost</th><th className="pr-6 text-left">Adjusted</th><th className="text-left">Left</th>
                            </tr>
                          </thead>
                          <tbody>
                            {r.months.map((m) => (
                              <tr key={`${m.year}-${m.month}`}>
                                <td className="pr-6">{MONTHS[m.month - 1]} {m.year}</td>
                                <td className="pr-6">{n2(m.opening)}</td>
                                <td className="pr-6">{n2(m.earned)}{m.manualCredit ? ` (incl. ${n2(m.manualCredit)} added by HR)` : ""}</td>
                                <td className="pr-6">{n2(m.absences)}</td>
                                <td className="pr-6">{n2(m.adjusted)}</td>
                                <td>{n2(m.closing)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border border-border rounded-md p-4 space-y-3">
          <div className="text-overline text-muted-foreground">Weekly-off work added by HR (not on the attendance register)</div>
          {(data?.credits ?? []).length === 0 && <p className="text-caption text-muted-foreground">None this financial year.</p>}
          {(data?.credits ?? []).map((c) => (
            <div key={c.id} className="flex items-center gap-3 text-label">
              <span className="font-medium">{nameOf(c.employeeId)}</span>
              <span>{c.workDate}</span>
              <span>{n2(c.days)} day(s)</span>
              <span className="text-muted-foreground flex-1 truncate">{c.note}</span>
              {canEdit && <Button variant="outline" size="sm" onClick={() => removeCredit(c.id)}>Remove</Button>}
            </div>
          ))}
          {canEdit && (
            <div className="flex flex-wrap items-end gap-3 pt-2">
              <div>
                <Label className="text-caption">Person</Label>
                <Select value={form.employeeId} onValueChange={(v) => setForm({ ...form, employeeId: v })}>
                  <SelectTrigger className="w-56"><SelectValue placeholder="Choose" /></SelectTrigger>
                  <SelectContent>{(data?.rows ?? []).map((r) => <SelectItem key={r.empNo} value={r.empNo}>{r.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-caption">Date worked</Label><Input type="date" value={form.workDate} onChange={(e) => setForm({ ...form, workDate: e.target.value })} className="w-40" /></div>
              <div><Label className="text-caption">Days</Label><Input type="number" step="0.5" min="0.5" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} className="w-24" /></div>
              <div className="flex-1 min-w-48"><Label className="text-caption">Note</Label><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
              <Button onClick={addCredit}>Add</Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
