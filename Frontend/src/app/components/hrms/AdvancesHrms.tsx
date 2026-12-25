import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import PageContainer from "../shell/PageContainer";
import { GridTable } from "../ui/grid-table";
import { InsightsSection } from "../ui/insights-section";
import { Combobox } from "../ui/combobox";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { notify } from "../ui/notify";
import { Bars } from "../charts/kit";
import { Search } from "lucide-react";
import { hrmsApi, AdvanceDeductionRow } from "../../services/hrmsApi";
import { AdvanceAccountDialog } from "./AdvanceAccount";
import { EmiPlansPanel } from "./EmiPlansPanel";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const NOTES = ["Medical emergency", "Family need", "Festival advance", "Education fee", "Home repair", "Travel", "Salary advance"];

type Draft = { amount: string; note: string; deduct: boolean; dAmount: string; show: boolean };
/** One table row: the saved record, what the person has typed so far, and the account worked out from both. */
type Line = AdvanceDeductionRow & { v: Draft; changed: boolean; totalGiven: number; repaidSoFar: number; pending: number; owed: number };

/**
 * Advances, one month at a time, read as a running account per person: what they have been given in all, what has come
 * back, what is still pending. The month's boxes are "given this month" and, when ticked, "take from the payslip" (an
 * instalment, which may be less than what is pending, and can skip months). Only rows that change are saved.
 */
export default function AdvancesHrms() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<AdvanceDeductionRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyWithAdvance, setOnlyWithAdvance] = useState(false);
  const [account, setAccount] = useState<{ empNo: string; name: string } | null>(null);
  const [savedNotes, setSavedNotes] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("advance.notes") ?? "[]"); } catch { return []; } });
  const noteOptions = useMemo(() => [...NOTES, ...savedNotes.filter((n) => !NOTES.some((d) => d.toLowerCase() === n.toLowerCase()))], [savedNotes]);

  const load = useCallback(async (m: string) => {
    try {
      const res = await hrmsApi.getAdvanceDeductions(m);
      setRows(res.data ?? []);
      setDrafts({});
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't load advances just now. Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(month); }, [month, load]);

  const lines = useMemo<Line[]>(() => rows.map((r) => {
    const v = drafts[r.empNo] ?? { amount: String(r.amount), note: r.note, deduct: !!r.deductFromPayslip, dAmount: String(r.deductAmount ?? 0), show: !!r.showOnPayslip };
    const savedBack = r.deductFromPayslip ? r.deductAmount ?? 0 : 0;
    const totalGiven = (r.given ?? 0) - r.amount + (Number(v.amount) || 0);
    const repaidSoFar = (r.repaid ?? 0) - savedBack + (v.deduct ? Number(v.dAmount) || 0 : 0);
    const changed = !!drafts[r.empNo] && (Number(v.amount) !== r.amount || v.note !== r.note || v.deduct !== !!r.deductFromPayslip || v.show !== !!r.showOnPayslip || (v.deduct && Number(v.dAmount) !== (r.deductAmount ?? 0)));
    // What is owed before this month's instalment: the most that can be taken.
    const owed = Math.round((totalGiven - ((r.repaid ?? 0) - savedBack)) * 100) / 100;
    return { ...r, v, changed, totalGiven, repaidSoFar, pending: Math.round((totalGiven - repaidSoFar) * 100) / 100, owed };
  }), [rows, drafts]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lines.filter((l) => {
      if (onlyWithAdvance && l.pending <= 0 && (Number(l.v.amount) || 0) <= 0) return false;
      return !q || [l.empNo, l.name, l.department].some((x) => x.toLowerCase().includes(q));
    });
  }, [lines, search, onlyWithAdvance]);

  const changed = lines.filter((l) => l.changed);
  const givenThisMonth = lines.reduce((a, l) => a + (Number(l.v.amount) || 0), 0);
  const withAdvance = lines.filter((l) => (Number(l.v.amount) || 0) > 0).length;
  const totalPending = lines.reduce((a, l) => a + Math.max(0, l.pending), 0);
  const takenThisMonth = lines.reduce((a, l) => a + (l.v.deduct ? Number(l.v.dAmount) || 0 : 0), 0);
  const owing = lines.filter((l) => l.pending > 0).sort((a, b) => b.pending - a.pending).slice(0, 8).map((l) => ({ name: l.name, pending: Math.round(l.pending) }));

  const rememberNote = (v: string) => {
    const note = v.trim().slice(0, 200);
    if (note && !noteOptions.some((n) => n.toLowerCase() === note.toLowerCase())) {
      const next = [...savedNotes, note];
      setSavedNotes(next);
      try { localStorage.setItem("advance.notes", JSON.stringify(next)); } catch { /* private mode */ }
    }
    return note;
  };

  const live = useRef({ set: (_l: Line, _p: Partial<Draft>) => {}, open: (_l: Line) => {}, note: (_v: string): string => "" });
  live.current = {
    set: (l, patch) => setDrafts((prev) => ({ ...prev, [l.empNo]: { ...l.v, ...patch } })),
    open: (l) => setAccount({ empNo: l.empNo, name: l.name }),
    note: rememberNote,
  };

  const columns = useMemo<ColumnDef<Line, any>[]>(() => [
    { id: "empNo", header: "EMPNO", accessorKey: "empNo", cell: ({ getValue }) => <span className="font-mono font-bold text-primary">{getValue() as string}</span> },
    { id: "name", header: "Employee Name", accessorKey: "name", cell: ({ row }) => (
      <button type="button" onClick={() => live.current.open(row.original)} className="text-left font-medium text-foreground hover:text-primary hover:underline" title="Open this person's advance account">{row.original.name}</button>
    ) },
    { id: "department", header: "Department", accessorFn: (l) => l.department || "-", cell: ({ getValue }) => <span className="text-muted-foreground">{getValue() as string}</span> },
    { id: "given", header: "Advance given", accessorFn: (l) => l.totalGiven, meta: { label: "Advance given (all time)" }, cell: ({ getValue }) => <span className="font-mono">{money(getValue() as number)}</span> },
    { id: "repaid", header: "Received back", accessorFn: (l) => l.repaidSoFar, cell: ({ getValue }) => <span className="font-mono">{money(getValue() as number)}</span> },
    { id: "pending", header: "Pending", accessorFn: (l) => l.pending, cell: ({ getValue }) => { const n = getValue() as number; return <span className={`font-mono font-semibold ${n > 0 ? "text-foreground" : "text-muted-foreground"}`}>{money(n)}</span>; } },
    { id: "amount", header: "Given this month (₹)", accessorFn: (l) => Number(l.v.amount) || 0, cell: ({ row }) => (
      <input type="number" min={0} step={100} value={row.original.v.amount} onChange={(e) => live.current.set(row.original, { amount: e.target.value })}
        className="w-28 rounded-field border border-border bg-background px-2 py-1 text-right font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
    ) },
    { id: "note", header: "Note", accessorFn: (l) => l.v.note, enableSorting: false, cell: ({ row }) => (
      <div className="w-44">
        <Combobox value={row.original.v.note} options={noteOptionsRef.current} allowCreate placeholder="Optional" searchPlaceholder="Search, or type a new note" className="h-8 text-caption"
          onChange={(v) => live.current.set(row.original, { note: live.current.note(v) })} />
      </div>
    ) },
    { id: "deduct", header: "Deduct from payslip", enableSorting: false, accessorFn: (l) => (l.v.deduct ? Number(l.v.dAmount) || 0 : 0), cell: ({ row }) => {
      const l = row.original;
      const room = l.owed > 0;
      return (
        <div className="flex items-center gap-2">
          <Checkbox className="size-5 border-2 border-foreground/60" checked={l.v.deduct} disabled={!room && !l.v.deduct} aria-label={`Deduct from the payslip of ${l.name}`}
            onCheckedChange={(c) => live.current.set(l, c === true ? { deduct: true, show: true, dAmount: String(Math.max(0, l.owed)) } : { deduct: false, dAmount: "0" })} />
          {l.v.deduct && (
            <input type="number" min={0} max={Math.max(0, l.owed)} step={100} value={l.v.dAmount} onChange={(e) => live.current.set(l, { dAmount: e.target.value })} aria-label="Amount to take from the payslip"
              className="w-24 rounded-field border border-border bg-background px-2 py-1 text-right font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
          )}
        </div>
      );
    } },
    { id: "show", header: "Show in payslip", enableSorting: false, accessorFn: (l) => (l.v.show ? 1 : 0), cell: ({ row }) => (
      <Checkbox className="size-5 border-2 border-foreground/60" checked={row.original.v.show} aria-label={`Show the advance on the payslip of ${row.original.name}`}
        onCheckedChange={(c) => live.current.set(row.original, { show: c === true })} />
    ) },
  ], []);
  // The note list changes as people add to it; the columns above must not, so they read it from here.
  const noteOptionsRef = useRef(noteOptions);
  noteOptionsRef.current = noteOptions;

  const save = async () => {
    const bad = changed.find((l) => !Number.isFinite(Number(l.v.amount)) || Number(l.v.amount) < 0 || (l.v.deduct && (!(Number(l.v.dAmount) > 0) || Number(l.v.dAmount) > l.owed + 0.005)));
    if (bad) {
      notify.error(bad.v.deduct ? `${bad.name}: take more than zero and no more than ${money(bad.owed)} from the payslip.` : `Enter an amount of zero or more for ${bad.name}.`);
      return;
    }
    setSaving(true);
    try {
      await hrmsApi.saveAdvanceDeductions(month, changed.map((l) => ({ empNo: l.empNo, amount: Number(l.v.amount) || 0, note: l.v.note, showOnPayslip: l.v.show, deductFromPayslip: l.v.deduct, deductAmount: l.v.deduct ? Number(l.v.dAmount) || 0 : 0 })));
      notify.success(`Saved advances for ${changed.length} employee(s).`);
      await load(month);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't save advances just now. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const tile = (label: string, value: string) => (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-section font-semibold leading-none tabular text-foreground">{value}</div>
      <div className="mt-2 text-label font-semibold text-muted-foreground">{label}</div>
    </div>
  );

  return (
    <PageContainer title="Advance Deduction">
      <div className="space-y-4">
        <InsightsSection id="advances">
          <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
            <div className="grid grid-cols-2 gap-3">
              {tile("Given this month", money(givenThisMonth))}
              {tile("People given an advance", String(withAdvance))}
              {tile("Pending in all", money(totalPending))}
              {tile("Taken from payslips this month", money(takenThisMonth))}
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-1 text-label font-semibold text-foreground">Who owes the most</div>
              {owing.length === 0
                ? <p className="py-6 text-center text-caption text-muted-foreground">No advance is pending.</p>
                : <Bars data={owing} xKey="name" series={[{ key: "pending", name: "Pending", tone: "indigo" }]} format={(v) => money(v)} layout="vertical" yWidth={110} height={Math.max(140, owing.length * 28)} />}
            </div>
          </div>
        </InsightsSection>

        <EmiPlansPanel />

        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <div className="md:min-w-[260px] md:flex-1 md:max-w-md">
            <Label className="mb-1 block text-caption">Search</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Name, EMPNO or department" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="mb-1 block text-caption">Month</Label>
            <Input type="month" value={month} onChange={(e) => { setLoading(true); setMonth(e.target.value); }} className="w-full md:w-44" />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-body md:pb-2">
            <Checkbox className="border-2 border-foreground/60" checked={onlyWithAdvance} onCheckedChange={(c) => setOnlyWithAdvance(c === true)} />
            Only people with an advance
          </label>
          <div className="md:ml-auto">
            <Button write onClick={save} disabled={saving || changed.length === 0} className="w-full text-white md:w-auto">
              {saving ? "Saving..." : `Save ${changed.length > 0 ? `${changed.length} change${changed.length === 1 ? "" : "s"}` : "changes"}`}
            </Button>
          </div>
        </div>

        <GridTable<Line>
          data={visible}
          columns={columns}
          getRowId={(l) => l.empNo}
          loading={loading && lines.length === 0}
          emptyText={rows.length === 0 ? "No active employees found." : "No employees match this search."}
          storageKey="advances"
        />
      </div>

      <AdvanceAccountDialog person={account} onClose={() => setAccount(null)} onChanged={() => load(month)} />
    </PageContainer>
  );
}
