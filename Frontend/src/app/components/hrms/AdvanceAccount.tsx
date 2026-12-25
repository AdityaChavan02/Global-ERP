import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Card, CardContent } from "../ui/card";
import { notify } from "../ui/notify";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { hrmsApi, type AdvanceAccount } from "../../services/hrmsApi";

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const month = (d: string) => new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

/** Each line with what was still pending right after it, so the account reads as a story over time. */
export function withBalance(history: AdvanceAccount["history"]) {
  let bal = 0;
  return [...history].sort((x, y) => x.date.localeCompare(y.date)).map((l) => { bal = Math.round((bal + (l.kind === "GIVEN" ? l.amount : -l.amount)) * 100) / 100; return { ...l, bal }; }).reverse();
}

function Summary({ a }: { a: AdvanceAccount }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center">
        {([["Given", a.given], ["Paid back", a.repaid], ["Left", a.left]] as const).map(([label, value]) => (
          <div key={label} className="rounded-field border border-border p-2">
            <div className="text-caption text-muted-foreground">{label}</div>
            <div className="text-body font-semibold tabular text-foreground">{money(value)}</div>
          </div>
        ))}
      </div>
      <ul className="max-h-64 divide-y divide-border overflow-y-auto">
        {a.history.length === 0 && <li className="py-4 text-center text-muted-foreground">No advance on record.</li>}
        {withBalance(a.history).map((l, i) => (
          <li key={i} className="flex items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <div className="text-body text-foreground">{l.kind === "GIVEN" ? "Given" : "Paid back"}</div>
              {/* Advances are kept by month, so only repayments entered by hand have an exact day. */}
              <div className="truncate text-caption text-muted-foreground">{l.kind === "GIVEN" || l.note === "Taken from the payslip" ? month(l.date) : day(l.date)}{l.note ? ` · ${l.note}` : ""}</div>
            </div>
            <span className="shrink-0 text-right"><span className={`block font-semibold tabular ${l.kind === "GIVEN" ? "text-foreground" : "text-good"}`}>{l.kind === "GIVEN" ? "+" : "−"}{money(l.amount)}</span><span className="block text-caption text-muted-foreground tabular">Pending {money(l.bal)}</span></span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Finance: one person's account, with a place to record money paid back. */
export function AdvanceAccountDialog({ person, onClose, onChanged }: { person: { empNo: string; name: string } | null; onClose: () => void; onChanged: () => void }) {
  const [account, setAccount] = useState<AdvanceAccount | null>(null);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toLocaleDateString("en-CA"));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAccount(null); setAmount(""); setNote("");
    if (person) hrmsApi.getAdvanceAccount(person.empNo).then((r) => setAccount(r.data ?? null)).catch((e) => notify.error(e instanceof Error ? e.message : "We couldn't load that just now. Please try again."));
  }, [person]);

  async function save() {
    if (!person) return;
    setSaving(true);
    try {
      const r = await hrmsApi.addAdvanceRepayment(person.empNo, { amount: Number(amount), paidOn, note: note.trim() || undefined });
      setAccount(r.data ?? null); setAmount(""); setNote("");
      notify.success("Repayment recorded.");
      onChanged();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!person} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto">
        <DialogHeader><DialogTitle>{person?.name}: advance</DialogTitle></DialogHeader>
        {!account && <div className="py-6 text-center text-muted-foreground">Loading...</div>}
        {account && (
          <div className="space-y-3">
            <Summary a={account} />
            {account.left > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <div><Label className="mb-1">Paid back (₹)</Label><Input type="number" min={0} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
                  <div><Label className="mb-1">On</Label><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></div>
                </div>
                <div><Label className="mb-1">Note (required)</Label><Input value={note} onChange={(e) => setNote(e.target.value)} /></div>
                <Button write className="w-full" disabled={saving || !(Number(amount) > 0) || !note.trim()} onClick={save}>{saving ? "Saving..." : "Record repayment"}</Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A person's own account on their salary page; shown only if they have had an advance. */
export function MyAdvanceCard() {
  const [account, setAccount] = useState<AdvanceAccount | null>(null);
  useEffect(() => {
    hrmsApi.getMyAdvanceAccount().then((r) => setAccount(r.data ?? null)).catch(() => setAccount(null));
  }, []);
  if (!account || account.history.length === 0) return null;
  return (
    <Card className="border-border">
      <CardContent className="space-y-3 pt-6">
        <div className="text-overline text-muted-foreground">My advance</div>
        <Summary a={account} />
      </CardContent>
    </Card>
  );
}
