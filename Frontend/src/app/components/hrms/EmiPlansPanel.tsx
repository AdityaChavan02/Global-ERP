import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { hrmsApi, type EmiPlan } from "../../services/hrmsApi";
import { usePeople } from "../../utils/reportingManager";
import { Hint } from "../ui/hint";

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const blank = { employeeId: "", lender: "", loanRef: "", monthlyAmount: "", startMonth: new Date().toLocaleDateString("en-CA").slice(0, 7), installments: "" };

/** HR: bank EMIs the company pays and takes back from salary. Counts only when "Advance and EMI" is on in Policy Configuration. */
export function EmiPlansPanel() {
  const { people } = usePeople(true);
  const [plans, setPlans] = useState<EmiPlan[]>([]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);
  const load = () => hrmsApi.listEmiPlans().then((r) => setPlans(r.data ?? [])).catch(() => setPlans([]));
  useEffect(() => { load(); }, []);
  const name = (id: string) => people.find((p) => p.empNo === id)?.name ?? id;

  async function add() {
    setSaving(true);
    try {
      await hrmsApi.saveEmiPlan({ employeeId: f.employeeId, lender: f.lender, loanRef: f.loanRef || null, monthlyAmount: Number(f.monthlyAmount), startMonth: f.startMonth, installments: f.installments ? Number(f.installments) : null });
      notify.success("EMI saved. It comes off salary from the start month.");
      setF(blank); setOpen(false); load();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that. Please try again."); }
    finally { setSaving(false); }
  }
  async function toggle(p: EmiPlan) {
    try { await hrmsApi.saveEmiPlan({ ...p, active: !p.active }); load(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't change that. Please try again."); }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-label font-semibold text-foreground">Bank EMIs paid by the company</div>
          <div className="flex justify-end"><Hint>Taken from salary each month and shown on the payslip. Works once Advance and EMI is switched on in Policy Configuration.</Hint></div>
        </div>
        <Button write size="sm" variant="outline" onClick={() => setOpen((v) => !v)}>{open ? "Close" : "Add EMI"}</Button>
      </div>
      {open && (
        <div className="mb-3 grid gap-2 rounded-field border border-border p-3 md:grid-cols-3">
          <div><Label className="mb-1 block text-caption">Employee</Label>
            <select className="h-10 w-full rounded-field border border-border bg-background px-2 text-body" value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}>
              <option value="">Choose</option>
              {people.map((p) => <option key={p.empNo} value={p.empNo}>{p.name} ({p.empNo})</option>)}
            </select></div>
          <div><Label className="mb-1 block text-caption">Bank or lender</Label><Input value={f.lender} onChange={(e) => setF({ ...f, lender: e.target.value })} /></div>
          <div><Label className="mb-1 block text-caption">Loan reference (optional)</Label><Input value={f.loanRef} onChange={(e) => setF({ ...f, loanRef: e.target.value })} /></div>
          <div><Label className="mb-1 block text-caption">EMI per month (₹)</Label><Input type="number" inputMode="decimal" value={f.monthlyAmount} onChange={(e) => setF({ ...f, monthlyAmount: e.target.value })} /></div>
          <div><Label className="mb-1 block text-caption">Starts from</Label><Input type="month" value={f.startMonth} onChange={(e) => setF({ ...f, startMonth: e.target.value })} /></div>
          <div><Label className="mb-1 block text-caption">Number of EMIs (empty = until stopped)</Label><Input type="number" inputMode="numeric" value={f.installments} onChange={(e) => setF({ ...f, installments: e.target.value })} /></div>
          <div className="md:col-span-3"><Button write disabled={saving || !f.employeeId || !f.lender.trim() || !(Number(f.monthlyAmount) > 0)} onClick={add}>{saving ? "Saving..." : "Save EMI"}</Button></div>
        </div>
      )}
      {plans.length === 0 ? <p className="py-3 text-center text-caption text-muted-foreground">No EMI added.</p> : (
        <ul className="divide-y divide-border">
          {plans.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className="truncate text-body text-foreground">{name(p.employeeId)} · {p.lender}</div>
                <div className="text-caption text-muted-foreground">{money(p.monthlyAmount)} a month from {p.startMonth}{p.installments ? ` for ${p.installments} months` : ""}{p.active ? "" : " · stopped"}</div>
              </div>
              <Button write size="sm" variant="ghost" onClick={() => toggle(p)}>{p.active ? "Stop" : "Resume"}</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
