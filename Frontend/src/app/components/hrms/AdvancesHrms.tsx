import { useEffect, useMemo, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { notify } from "../ui/notify";
import { hrmsApi, AdvanceDeductionRow } from "../../services/hrmsApi";
import { AdvanceAccountDialog } from "./AdvanceAccount";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Advances given to employees, one month at a time. The amount is a record (accounts handle the money). Tick
 * "Deduct from payslip" only for people who want it taken out of that month's pay: it then shows as an Advance
 * row under deductions and changes nothing else on the payslip. Only rows that change are saved.
 */
export default function AdvancesHrms() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<AdvanceDeductionRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { amount: string; note: string; deduct: boolean }>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyWithAdvance, setOnlyWithAdvance] = useState(false);
  const [account, setAccount] = useState<{ empNo: string; name: string } | null>(null);

  const load = async (m: string) => {
    setLoading(true);
    try {
      const res = await hrmsApi.getAdvanceDeductions(m);
      setRows(res.data ?? []);
      setDrafts({});
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not load advances.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month);
  }, [month]);

  const valueOf = (r: AdvanceDeductionRow) => drafts[r.empNo] ?? { amount: String(r.amount), note: r.note, deduct: !!r.deductFromPayslip };

  const changedRows = useMemo(
    () => rows.filter((r) => drafts[r.empNo] && (Number(drafts[r.empNo].amount) !== r.amount || drafts[r.empNo].note !== r.note || drafts[r.empNo].deduct !== !!r.deductFromPayslip)),
    [rows, drafts],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const amount = Number(valueOf(r).amount) || 0;
      if (onlyWithAdvance && amount <= 0 && !(r.left && r.left > 0)) return false;
      if (!q) return true;
      return [r.empNo, r.name, r.department, r.designation].some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, drafts, search, onlyWithAdvance]);

  const total = useMemo(
    () => rows.reduce((sum, r) => sum + (Number(valueOf(r).amount) || 0), 0),
    [rows, drafts],
  );
  const withAdvance = rows.filter((r) => (Number(valueOf(r).amount) || 0) > 0).length;

  const setDraft = (r: AdvanceDeductionRow, patch: Partial<{ amount: string; note: string; deduct: boolean }>) => {
    setDrafts((prev) => ({ ...prev, [r.empNo]: { ...valueOf(r), ...patch } }));
  };

  const save = async () => {
    const invalid = changedRows.find((r) => {
      const n = Number(drafts[r.empNo].amount);
      return !Number.isFinite(n) || n < 0;
    });
    if (invalid) {
      notify.error(`Enter an amount of zero or more for ${invalid.name}.`);
      return;
    }
    setSaving(true);
    try {
      await hrmsApi.saveAdvanceDeductions(
        month,
        changedRows.map((r) => ({ empNo: r.empNo, amount: Number(drafts[r.empNo].amount) || 0, note: drafts[r.empNo].note, deductFromPayslip: drafts[r.empNo].deduct })),
      );
      notify.success(`Saved advances for ${changedRows.length} employee(s).`);
      await load(month);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save advances.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer title="Advance Deduction">
      <div className="mb-3 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end md:gap-4">
        <div>
          <Label className="text-caption mb-1 block">Month</Label>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-full md:w-44" />
        </div>
        <div className="md:min-w-[220px] md:flex-1">
          <Label className="text-caption mb-1 block">Search</Label>
          <Input
            placeholder="Name, EMPNO, department or designation"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-body md:pb-2">
          <Checkbox checked={onlyWithAdvance} onCheckedChange={(c) => setOnlyWithAdvance(c === true)} />
          Only people with an advance
        </label>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center md:gap-6">
        <div className="rounded-card border border-border bg-card px-3 py-2.5 md:border-0 md:bg-transparent md:p-0">
          <div className="text-caption uppercase tracking-wide text-muted-foreground md:hidden">Given this month</div>
          <span className="hidden text-muted-foreground md:inline">Total given this month: </span>
          <span className="font-mono text-section font-bold md:text-body">{money(total)}</span>
        </div>
        <div className="rounded-card border border-border bg-card px-3 py-2.5 md:border-0 md:bg-transparent md:p-0">
          <div className="text-caption uppercase tracking-wide text-muted-foreground md:hidden">With an advance</div>
          <span className="hidden text-muted-foreground md:inline">Employees with an advance: </span>
          <span className="font-mono text-section font-bold md:text-body">{withAdvance}</span>
        </div>
        <div className="col-span-2 md:ml-auto">
          <Button write onClick={save} disabled={saving || changedRows.length === 0} className="w-full text-white md:w-auto">
            {saving ? "Saving..." : `Save ${changedRows.length > 0 ? `${changedRows.length} change${changedRows.length === 1 ? "" : "s"}` : "changes"}`}
          </Button>
        </div>
      </div>

      <AdvanceAccountDialog person={account} onClose={() => setAccount(null)} onChanged={() => load(month)} />

      <ul className="space-y-3 md:hidden">
        {loading && <li className="py-8 text-center text-muted-foreground">Loading...</li>}
        {!loading && visible.length === 0 && <li className="rounded-card border border-dashed border-border bg-card px-4 py-10 text-center text-caption text-muted-foreground">{rows.length === 0 ? "No active employees found." : "No employees match this search."}</li>}
        {!loading && visible.map((r) => {
          const v = valueOf(r);
          const isChanged = !!drafts[r.empNo] && (Number(v.amount) !== r.amount || v.note !== r.note || v.deduct !== !!r.deductFromPayslip);
          return (
            <li key={r.empNo} className={`rounded-card border bg-card p-4 shadow-sm ${isChanged ? "border-primary" : "border-border"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-body font-semibold text-foreground">{r.name}</div>
                  <div className="truncate text-caption text-muted-foreground">{[r.department, r.designation].filter(Boolean).join(" · ") || r.empNo}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-caption uppercase tracking-wide text-muted-foreground">Left to repay</div>
                  <div className="font-mono text-body font-semibold">{money(r.left ?? 0)}</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-[8rem_1fr] items-end gap-3 border-t border-border pt-3">
                <label className="block">
                  <span className="mb-1 block text-caption text-muted-foreground">Given this month (₹)</span>
                  <input type="number" inputMode="numeric" min={0} step={100} value={v.amount} onChange={(e) => setDraft(r, { amount: e.target.value })}
                    className="h-11 w-full rounded-field border border-border bg-background px-3 text-right font-mono text-section text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-caption text-muted-foreground">Note</span>
                  <input type="text" value={v.note} onChange={(e) => setDraft(r, { note: e.target.value })} placeholder="Optional"
                    className="h-11 w-full rounded-field border border-border bg-background px-3 text-section text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                </label>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-body">
                  <Checkbox checked={v.deduct && (Number(v.amount) || 0) > 0} disabled={(Number(v.amount) || 0) <= 0} onCheckedChange={(c) => setDraft(r, { deduct: c === true })} aria-label={`Deduct the advance for ${r.name}`} />
                  Deduct from payslip
                </label>
                <Button size="sm" variant="outline" onClick={() => setAccount({ empNo: r.empNo, name: r.name })}>History</Button>
              </div>
            </li>
          );
        })}
      </ul>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="bg-table-header border-b border-border">
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">EMPNO</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Employee Name</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Department</th>
                  <th className="hidden px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap 2xl:table-cell max-md:table-cell">Designation</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-semibold whitespace-nowrap">Advance given this month (₹)</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap" title="Tick to also take this amount out of the payslip">Deduct from payslip</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Note</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-semibold whitespace-nowrap">Left to repay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Loading...</td>
                  </tr>
                ) : visible.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                      {rows.length === 0 ? "No active employees found." : "No employees match this search."}
                    </td>
                  </tr>
                ) : (
                  visible.map((r) => {
                    const v = valueOf(r);
                    const isChanged = !!drafts[r.empNo] && (Number(v.amount) !== r.amount || v.note !== r.note || v.deduct !== !!r.deductFromPayslip);
                    return (
                      <tr key={r.empNo} className={`transition-colors ${isChanged ? "bg-primary/5" : "hover:bg-muted/30"}`}>
                        <td className="px-4 py-2.5 font-mono font-bold text-primary">{r.empNo}</td>
                        <td className="px-4 py-2.5 font-medium text-foreground">{r.name}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{r.department || "-"}</td>
                        <td className="hidden px-4 py-2.5 text-muted-foreground 2xl:table-cell max-md:block">{r.designation || "-"}</td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            value={v.amount}
                            onChange={(e) => setDraft(r, { amount: e.target.value })}
                            className="w-28 text-right font-mono border border-border rounded-field px-2 py-1 bg-background text-foreground focus:ring-1 focus:ring-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <Checkbox
                            checked={v.deduct && (Number(v.amount) || 0) > 0}
                            disabled={(Number(v.amount) || 0) <= 0}
                            onCheckedChange={(c) => setDraft(r, { deduct: c === true })}
                            aria-label={`Deduct the advance for ${r.name}`}
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            value={v.note}
                            onChange={(e) => setDraft(r, { note: e.target.value })}
                            placeholder="Optional"
                            className="w-32 border border-border rounded-field px-2 py-1 bg-background text-foreground focus:ring-1 focus:ring-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <span className="mr-2 font-mono">{money(r.left ?? 0)}</span>
                          <Button size="xs" variant="outline" onClick={() => setAccount({ empNo: r.empNo, name: r.name })}>History</Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
