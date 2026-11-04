import { useEffect, useMemo, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { notify } from "../ui/notify";
import { hrmsApi, AdvanceDeductionRow } from "../../services/hrmsApi";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Advance recoveries for one month. The amount typed here is taken out of that
 * month's pay when payslips are generated. Only rows that change are saved.
 */
export default function AdvancesHrms() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<AdvanceDeductionRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { amount: string; note: string }>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyWithAdvance, setOnlyWithAdvance] = useState(false);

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

  const valueOf = (r: AdvanceDeductionRow) => drafts[r.empNo] ?? { amount: String(r.amount), note: r.note };

  const changedRows = useMemo(
    () => rows.filter((r) => drafts[r.empNo] && (Number(drafts[r.empNo].amount) !== r.amount || drafts[r.empNo].note !== r.note)),
    [rows, drafts],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const amount = Number(valueOf(r).amount) || 0;
      if (onlyWithAdvance && amount <= 0) return false;
      if (!q) return true;
      return [r.empNo, r.name, r.department, r.designation].some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, drafts, search, onlyWithAdvance]);

  const total = useMemo(
    () => rows.reduce((sum, r) => sum + (Number(valueOf(r).amount) || 0), 0),
    [rows, drafts],
  );
  const withAdvance = rows.filter((r) => (Number(valueOf(r).amount) || 0) > 0).length;

  const setDraft = (r: AdvanceDeductionRow, patch: Partial<{ amount: string; note: string }>) => {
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
        changedRows.map((r) => ({ empNo: r.empNo, amount: Number(drafts[r.empNo].amount) || 0, note: drafts[r.empNo].note })),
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
      <div className="flex flex-wrap items-end gap-4 mb-4">
        <div>
          <Label className="text-caption mb-1 block">Month</Label>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
        </div>
        <div className="flex-1 min-w-[220px]">
          <Label className="text-caption mb-1 block">Search</Label>
          <Input
            placeholder="Name, EMPNO, department or designation"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-body cursor-pointer pb-2">
          <Checkbox checked={onlyWithAdvance} onCheckedChange={(c) => setOnlyWithAdvance(c === true)} />
          Only employees with an advance
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-6 mb-4 text-body">
        <div>
          <span className="text-muted-foreground">Total this month: </span>
          <span className="font-mono font-bold">{money(total)}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Employees with an advance: </span>
          <span className="font-mono font-bold">{withAdvance}</span>
        </div>
        <div className="ml-auto">
          <Button onClick={save} disabled={saving || changedRows.length === 0} className="text-white">
            {saving ? "Saving..." : `Save ${changedRows.length > 0 ? `${changedRows.length} change${changedRows.length === 1 ? "" : "s"}` : "changes"}`}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="bg-table-header border-b border-border">
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">EMPNO</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Employee Name</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Department</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Designation</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-semibold whitespace-nowrap">Advance this month (₹)</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">Loading...</td>
                  </tr>
                ) : visible.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                      {rows.length === 0 ? "No active employees found." : "No employees match this search."}
                    </td>
                  </tr>
                ) : (
                  visible.map((r) => {
                    const v = valueOf(r);
                    const isChanged = !!drafts[r.empNo] && (Number(v.amount) !== r.amount || v.note !== r.note);
                    return (
                      <tr key={r.empNo} className={`transition-colors ${isChanged ? "bg-primary/5" : "hover:bg-muted/30"}`}>
                        <td className="px-4 py-2.5 font-mono font-bold text-primary">{r.empNo}</td>
                        <td className="px-4 py-2.5 font-medium text-foreground">{r.name}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{r.department || "-"}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{r.designation || "-"}</td>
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
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            value={v.note}
                            onChange={(e) => setDraft(r, { note: e.target.value })}
                            placeholder="Optional"
                            className="w-56 border border-border rounded-field px-2 py-1 bg-background text-foreground focus:ring-1 focus:ring-primary focus:outline-none"
                          />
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
