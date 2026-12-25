import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { notify } from "../ui/notify";
import Loader from "../ui/loader";
import { hrmsApi, type MyAdvanceEmi } from "../../services/hrmsApi";
import { withBalance } from "../hrms/AdvanceAccount";

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const tile = (label: string, value: string) => (
  <div className="rounded-field border border-border p-2 text-center">
    <div className="text-caption text-muted-foreground">{label}</div>
    <div className="text-body font-semibold tabular text-foreground">{value}</div>
  </div>
);

/** A person's own Advance and EMI page: what they owe, what came off, and how they want to pay the advance back. */
export function MyAdvanceEmiTab() {
  const [d, setD] = useState<MyAdvanceEmi | null | undefined>(undefined);
  const [rupees, setRupees] = useState("");
  const [days, setDays] = useState({ LEAVE: "", ARREAR: "" });
  const [busy, setBusy] = useState(false);
  const apply = (x: MyAdvanceEmi | null) => { setD(x); setRupees(x && x.advance.salaryThisMonth ? String(x.advance.salaryThisMonth) : ""); };
  useEffect(() => { hrmsApi.getMyAdvanceEmi().then((r) => apply(r.data ?? null)).catch(() => setD(null)); }, []);
  if (d === undefined) return <Loader />;
  if (!d) return <p className="p-4 text-body text-muted-foreground">Nothing to show here.</p>;

  async function choose(kind: "SALARY" | "LEAVE" | "ARREAR", value: number) {
    setBusy(true);
    try { const r = await hrmsApi.chooseAdvanceRepayment(kind, value); apply(r.data ?? null); setDays({ LEAVE: "", ARREAR: "" }); notify.success("Saved."); }
    catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that. Please try again."); }
    finally { setBusy(false); }
  }
  const adv = d.advance;
  const deducted = adv.history.filter((h) => h.kind === "REPAID" && h.note === "Taken from the payslip").reduce((a, h) => a + h.amount, 0);
  const byDays = adv.history.filter((h) => h.kind === "REPAID" && /day\(s\) of/.test(h.note)).reduce((a, h) => a + h.amount, 0);
  const usedKind = (k: string) => d.choices.some((c) => c.kind === k);
  const dayCard = (kind: "LEAVE" | "ARREAR", label: string, have: number) => {
    const n = Number(days[kind]);
    return (
      <div className="rounded-field border border-border p-3">
        <div className="text-body font-medium text-foreground">{label}</div>
        <p className="text-caption text-muted-foreground">You have {have} day(s). Each day is worth about {money(d.dayRate)}.</p>
        {usedKind(kind) ? <p className="mt-2 text-caption text-good">Used this month.</p> : (
          <div className="mt-2 flex items-center gap-2">
            <Input className="w-24" type="number" inputMode="decimal" step="0.5" min="0" max={have} placeholder="Days" value={days[kind]} onChange={(e) => setDays({ ...days, [kind]: e.target.value })} />
            <span className="text-caption text-muted-foreground">{n > 0 ? `= ${money(Math.round(n * d.dayRate * 100) / 100)}` : ""}</span>
            <Button className="ml-auto" disabled={busy || d.closed || !(n > 0) || n > have || adv.left <= 0} onClick={() => choose(kind, n)}>Use days</Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {d.showAdvance && (
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-3 text-section font-semibold text-foreground">Salary advance</h3>
          <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
            {tile("Total taken", money(adv.given))}{tile("Pending", money(adv.left))}{tile("Taken from payslips", money(deducted))}{tile("Paid with days", money(byDays))}
          </div>
          {adv.left > 0 && (
            <div className="mt-4 space-y-3">
              <p className="text-body font-medium text-foreground">How do you want to pay back this month?{d.closed ? " This month is confirmed, so choose again next month." : ""}</p>
              <div className="rounded-field border border-border p-3">
                <div className="text-body font-medium text-foreground">From salary</div>
                <p className="text-caption text-muted-foreground">Amount taken from this month's payslip. Use 0 to take nothing.</p>
                <div className="mt-2 flex items-center gap-2">
                  <Input className="w-32" type="number" inputMode="decimal" min="0" value={rupees} onChange={(e) => setRupees(e.target.value)} placeholder="₹" />
                  <Button className="ml-auto" disabled={busy || d.closed || rupees === "" || Number(rupees) < 0} onClick={() => choose("SALARY", Number(rupees))}>Save</Button>
                </div>
              </div>
              {dayCard("LEAVE", "From earned leave", d.balances.leaveDays)}
              {dayCard("ARREAR", "From arrears", d.balances.arrearDays)}
            </div>
          )}
          <ul className="mt-4 max-h-56 divide-y divide-border overflow-y-auto">
            {withBalance(adv.history).map((l, i) => (
              <li key={i} className="flex items-center justify-between gap-2 py-2 text-body">
                <span className="min-w-0 truncate text-muted-foreground">{l.kind === "GIVEN" ? "Given" : "Paid back"} · {l.date.slice(0, 7)}{l.note ? ` · ${l.note}` : ""}</span>
                <span className="shrink-0 text-right"><span className={`block font-semibold tabular ${l.kind === "GIVEN" ? "text-foreground" : "text-good"}`}>{l.kind === "GIVEN" ? "+" : "−"}{money(l.amount)}</span><span className="block text-caption text-muted-foreground tabular">Pending {money(l.bal)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.showEmi && (
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-3 text-section font-semibold text-foreground">Bank EMI paid by the company</h3>
          <div className="grid grid-cols-2 gap-2">{tile("Comes off this month", money(d.emi.thisMonth))}{tile("Paid so far", money(d.emi.paid))}</div>
          <ul className="mt-3 divide-y divide-border">
            {d.emi.plans.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-body">
                <span className="min-w-0 truncate text-foreground">{p.lender}{p.loanRef ? ` · ${p.loanRef}` : ""}<span className="block text-caption text-muted-foreground">{money(p.monthlyAmount)} a month from {p.startMonth}{p.installments ? ` for ${p.installments} months` : ""}{p.active ? "" : " · stopped"}</span></span>
                <span className="shrink-0 font-semibold tabular text-foreground">{p.dueThisMonth ? `−${money(p.dueThisMonth)}` : "None this month"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
