import { useEffect, useRef, useState } from "react";
import { Wrench, AlertTriangle, CheckCircle2, ScanLine } from "lucide-react";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { notify } from "../../ui/notify";
import { Field, Pick, say, SHEET } from "./AssetDialogs";
import { assetsApi, todayKey, type Machine } from "./assetsApi";
import { Hint } from "../../ui/hint";

const OUTCOMES = [
  { key: "DONE", label: "Running", hint: "Fixed or serviced", icon: CheckCircle2, tone: "border-good text-good bg-good-soft" },
  { key: "UNDER", label: "Under maintenance", hint: "Being worked on", icon: Wrench, tone: "border-warn text-warn bg-warn-soft" },
  { key: "DOWN", label: "Not working", hint: "Stopped", icon: AlertTriangle, tone: "border-crit text-crit bg-crit-soft" },
] as const;

/**
 * One form for everything that happens to an asset: say what happened and what state it is in now. Whoever looks after it
 * (the person it is with, the department head, a manager) can fill it. A manager can also record a part that was replaced,
 * with its bill: the invoice fills in the new part's name, price, seller and serial number by itself.
 */
export function LogWork({ asset, onClose, onDone }: { asset: { id: string; name: string; code: string }; onClose: () => void; onDone: () => void }) {
  const [m, setM] = useState<Machine | null>(null);
  const [v, setV] = useState<Record<string, string>>({ outcome: "DONE", doneOn: todayKey() });
  const [replace, setReplace] = useState(false);
  const [bill, setBill] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { assetsApi.machine(asset.id).then(setM).catch(() => setM(null)); }, [asset.id]);
  const set = (k: string) => (x: string) => setV((p) => ({ ...p, [k]: x }));
  const input = (k: string, type = "text", ph?: string) => <Input type={type} min={type === "number" ? 0 : undefined} placeholder={ph} value={v[k] ?? ""} onChange={(e) => set(k)(e.target.value)} />;
  const canParts = !!m?.may.work;

  const readBill = async (f: File | undefined) => {
    if (!f) return;
    setBill(f); setReading(true);
    try {
      const r = await assetsApi.readInvoice(f);
      setV((p) => ({ ...p, newName: p.newName || r.name || "", vendor: p.vendor || r.vendorName || "", price: p.price || (r.purchaseCost != null ? String(r.purchaseCost) : ""), serial: p.serial || r.serial || "", warrantyUntil: p.warrantyUntil || r.warrantyUntil || "", doneOn: r.purchaseDate && r.purchaseDate <= todayKey() ? r.purchaseDate : p.doneOn }));
    } catch { /* a bill that cannot be read is still attached; the boxes are filled by hand */ } finally { setReading(false); }
  };

  const oldPart = m?.parts.find((p) => p.id === v.oldId);
  const ready = (!!v.what?.trim() || (replace && (!!v.newName?.trim() || !!oldPart))) && !(replace && !v.newName?.trim() && !oldPart);
  const save = async () => {
    setBusy(true);
    try {
      const what = v.what?.trim() || (oldPart ? `Replaced ${oldPart.name}${v.newName ? ` with ${v.newName}` : ""}` : `Fitted ${v.newName}`);
      let cost = v.cost ?? "";
      if (replace && canParts) {
        const body: Record<string, unknown> = { doneOn: v.doneOn, note: v.why?.trim() || what, spent: cost, performedBy: v.by };
        if (oldPart) { body.removeId = oldPart.id; body.fate = v.fate || "SCRAP"; }
        if (v.newName?.trim()) body.add = { name: v.newName, category: oldPart?.category ?? "COMPONENT", purchaseCost: v.price ?? "", vendorName: v.vendor ?? "", warrantyUntil: v.warrantyUntil ?? "", purchaseDate: v.doneOn, details: v.serial ? { "Serial number": v.serial } : {} };
        const r = await assetsApi.parts(asset.id, body);
        if (bill && r.partId) await assetsApi.upload(r.partId, bill, { kind: "INVOICE", amount: v.price ?? cost, docDate: v.doneOn }).catch(say);
        cost = ""; // the cost now sits on the part's record; the status line below must not count it twice
      } else if (bill) {
        await assetsApi.upload(asset.id, bill, { kind: "INVOICE", amount: cost, docDate: v.doneOn }).catch(say);
      }
      await assetsApi.log(asset.id, { outcome: v.outcome, what, cause: v.why ?? "", cost, performedBy: v.by ?? "", doneOn: v.doneOn });
      notify.success("Logged.");
      onDone();
    } catch (e) { say(e); } finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`${SHEET} sm:max-w-lg`}>
        <DialogHeader><DialogTitle className="pr-8">Log work: {asset.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-label text-foreground">What state is it in now?</div>
            <div className="grid grid-cols-3 gap-2">
              {OUTCOMES.map((o) => (
                <button key={o.key} type="button" aria-pressed={v.outcome === o.key} onClick={() => set("outcome")(o.key)}
                  className={`rounded-card border p-2 text-left transition ${v.outcome === o.key ? o.tone : "border-border bg-card text-foreground hover:bg-muted"}`}>
                  <o.icon className="mb-1 h-4 w-4" aria-hidden />
                  <div className="text-label">{o.label}</div>
                  <div className="text-caption text-muted-foreground">{o.hint}</div>
                </button>
              ))}
            </div>
          </div>
          <Field label={v.outcome === "DONE" ? "What was done" : "What is wrong"}><Textarea rows={2} value={v.what ?? ""} onChange={(e) => set("what")(e.target.value)} autoFocus placeholder={replace ? "Optional: filled from the part if left empty" : ""} /></Field>

          {canParts && (
            <div className="rounded-card border border-border p-3">
              <label className="flex items-center gap-2 text-label text-foreground"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> A part or tool was replaced</label>
              {replace && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <Field label="Bill or invoice (fills the boxes below)" wide>
                    <div className="flex items-center gap-2">
                      <input ref={file} type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void readBill(e.target.files?.[0])} />
                      <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}><ScanLine className="h-4 w-4" /> {bill ? "Change bill" : "Add bill"}</Button>
                      <span className="min-w-0 truncate text-caption text-muted-foreground">{reading ? "Reading the bill..." : bill?.name ?? "Photo or PDF"}</span>
                    </div>
                  </Field>
                  <Field label="Part taken out" wide>
                    <Pick value={v.oldId ?? ""} onChange={set("oldId")} options={[{ value: "", label: "Nothing yet taken out (a new part is added)." }, ...(m?.parts.map((p) => ({ value: p.id, label: `${p.name} · ${p.code}` })) ?? [])]} placeholder="Choose" />
                  </Field>
                  {oldPart && <Field label="The old part goes to" wide><Pick value={v.fate ?? "SCRAP"} onChange={set("fate")} options={[{ value: "SCRAP", label: "Scrap" }, { value: "STORE", label: "Store (still good)" }, { value: "REPAIR", label: "Repair" }]} placeholder="Choose" /></Field>}
                  <Field label="New part">{input("newName")}</Field>
                  <Field label="Bought from">{input("vendor")}</Field>
                  <Field label="Price of the part (₹)">{input("price", "number")}</Field>
                  <Field label="Serial number">{input("serial")}</Field>
                  <Field label="Why it was replaced" wide>{input("why", "text", "What broke or wore out")}</Field>
                </div>
              )}
            </div>
          )}

          {!replace && v.outcome !== "DONE" && <Field label="Cause (if known)">{input("why")}</Field>}
          {(
            <div className="grid gap-2 sm:grid-cols-3">
              <Field label={replace ? "Total spent, part and labour (₹)" : "Cost (₹)"}>{input("cost", "number")}</Field>
              <Field label="Done by">{input("by", "text", "Person or company")}</Field>
              <Field label="Date">{input("doneOn", "date")}</Field>
            </div>
          )}
          {!replace && canParts && (
            <Field label="Bill (optional)">
              <div className="flex items-center gap-2">
                <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setBill(e.target.files?.[0] ?? null)} className="min-w-0 flex-1 text-caption" />
              </div>
            </Field>
          )}
          <div className="flex gap-2">
            <Button disabled={busy || !ready} onClick={() => void save()}>{busy ? "Saving..." : "Save"}</Button>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
          </div>
          <div className="flex justify-end"><Hint>It shows on the asset straight away. Time stopped is counted from now until someone logs it as running.</Hint></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
