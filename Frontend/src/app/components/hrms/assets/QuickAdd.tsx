import { useRef, useState } from "react";
import { Camera, FileText, Loader2, PencilLine, Sparkles, Upload, X } from "lucide-react";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { notify } from "../../ui/notify";
import { usePeople } from "../../../utils/reportingManager";
import { SHEET, Field, Pick, say } from "./AssetDialogs";
import { assetsApi, todayKey, type Meta, type ReadInvoice } from "./assetsApi";
import { Hint } from "../../ui/hint";

type Step = "pick" | "reading" | "check";

/**
 * Adding an asset in one go: put the invoice in and the details fill themselves; check them, say who it is for, add a photo, save.
 * The invoice and photo are filed on the asset automatically. Reading is only a suggestion: the person confirms it.
 */
export function QuickAdd({ meta, onClose, onSaved, onByHand }: { meta: Meta; onClose: () => void; onSaved: () => void; onByHand: () => void }) {
  const [step, setStep] = useState<Step>("pick");
  const [invoice, setInvoice] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [read, setRead] = useState<ReadInvoice | null>(null);
  const [f, setF] = useState<Record<string, string>>({ category: "COMPUTER" });
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const { people } = usePeople(true);
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  async function take(file: File | undefined) {
    if (!file) return;
    setInvoice(file);
    setStep("reading");
    let r: ReadInvoice | null = null;
    try { r = await assetsApi.readInvoice(file); } catch (e) { say(e); }
    setRead(r);
    setF((p) => ({
      ...p,
      category: r?.category ?? p.category,
      name: r?.name ?? "", vendorName: r?.vendorName ?? "", invoiceNumber: r?.invoiceNumber ?? "", purchaseDate: r?.purchaseDate ?? todayKey(),
      purchaseCost: r?.purchaseCost != null ? String(r.purchaseCost) : "", warrantyUntil: r?.warrantyUntil ?? "", serial: r?.serial ?? "",
    }));
    setStep("check");
  }

  async function save() {
    setBusy(true);
    try {
      const template = meta.categories.find((c) => c.key === f.category)?.fields ?? [];
      const serialKey = template.find((k) => /serial|imei|registration/i.test(k));
      const details: Record<string, string> = {};
      if (f.serial?.trim()) details[serialKey ?? "Serial number"] = f.serial.trim();
      const body = {
        name: f.name, category: f.category, department: f.department ?? "", sourceType: "VENDOR", vendorName: f.vendorName ?? "", orderRef: f.invoiceNumber ?? "",
        purchaseDate: f.purchaseDate ?? "", purchaseCost: f.purchaseCost ?? "", warrantyUntil: f.warrantyUntil ?? "", status: "HEALTHY", details,
      };
      const made = (await assetsApi.create(body)).data;
      void assetsApi.confirmRead(read?.readId ?? null, { name: f.name, category: f.category, vendorName: f.vendorName, vendorGstin: read?.vendorGstin, invoiceNumber: f.invoiceNumber, purchaseDate: f.purchaseDate, purchaseCost: f.purchaseCost, serial: f.serial, warrantyUntil: f.warrantyUntil });
      const dept = people.find((p) => p.empNo === who)?.department;
      if (who) await assetsApi.assign(made.id, { employeeId: who, date: todayKey() });
      void dept;
      if (invoice) await assetsApi.upload(made.id, invoice, { kind: "INVOICE", amount: f.purchaseCost ?? "", docDate: f.purchaseDate ?? "", note: f.invoiceNumber ? `Invoice ${f.invoiceNumber}` : "" }).catch(say);
      for (const p of photos) await assetsApi.upload(made.id, p, { kind: "PHOTO" }).catch(say);
      notify.success(who ? "Added and given out." : "Added.");
      onSaved();
    } catch (e) { say(e); } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className={SHEET}>
        <DialogHeader><DialogTitle>Add an asset</DialogTitle></DialogHeader>

        {step === "pick" && (
          <div className="space-y-3">
            <button type="button" onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void take(e.dataTransfer.files[0]); }}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 px-6 py-10 text-center transition hover:border-primary/60 hover:bg-primary/5">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Upload className="h-6 w-6" /></span>
              <span className="text-body font-semibold text-foreground">Drop the invoice here, or choose it</span>
              <span className="text-caption text-muted-foreground">A PDF or a photo. The details fill in by themselves; you only check them.</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => camera.current?.click()}><Camera className="h-4 w-4" /> Take a photo of it</Button>
              <Button variant="outline" onClick={onByHand}><PencilLine className="h-4 w-4" /> No invoice, type it</Button>
            </div>
            <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => void take(e.target.files?.[0])} />
            <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void take(e.target.files?.[0])} />
          </div>
        )}

        {step === "reading" && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-body font-semibold text-foreground">Reading the invoice...</p>
            <div className="flex justify-end"><Hint>This takes a few seconds, a little longer the first time. The invoice is read on your device and on our own server, nowhere else.</Hint></div>
          </div>
        )}

        {step === "check" && (
          <div className="space-y-4">
            <div className={`flex items-start gap-2 rounded-field p-3 text-caption ${read && read.readWith !== "none" ? "bg-primary/5 text-foreground" : "bg-warn-soft text-foreground"}`}>
              {read && read.readWith !== "none" ? <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <FileText className="mt-0.5 h-4 w-4 shrink-0 text-warn" />}
              <span>{read && read.readWith !== "none" ? "Filled in from the invoice. Please check each box before saving." : "The invoice could not be read, so type the details. It will still be filed with the asset."}</span>
            </div>
            {!!read?.warnings?.length && (
              <ul className="space-y-1 rounded-field bg-warn-soft p-3 text-caption text-foreground">
                {read.warnings.map((w) => <li key={w} className="flex gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-warn" />{w}</li>)}
              </ul>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="What is it" wide><Input value={f.name ?? ""} onChange={(e) => set("name")(e.target.value)} /></Field>
              <Field label="Kind"><Pick value={f.category} onChange={set("category")} options={meta.categories.map((c) => ({ value: c.key, label: c.label }))} placeholder="Kind" /></Field>
              <Field label="Serial number"><Input value={f.serial ?? ""} onChange={(e) => set("serial")(e.target.value)} /></Field>
              <Field label="Given to (leave empty if it stays with the company)" wide>
                <Pick value={who} onChange={(v) => { setWho(v); const d = people.find((p) => p.empNo === v)?.department; if (d && !f.department) set("department")(d); }}
                  options={[{ value: "", label: "Nobody, keep it in the company" }, ...people.map((p) => ({ value: p.empNo, label: `${p.name} (${p.empNo})` }))]} placeholder="Nobody, keep it in the company" />
              </Field>
              <Field label="Department"><Pick value={f.department ?? ""} onChange={set("department")} options={meta.departments.map((d) => ({ value: d, label: d }))} placeholder="Choose department" /></Field>
              <Field label="Bought from"><Input value={f.vendorName ?? ""} onChange={(e) => set("vendorName")(e.target.value)} /></Field>
              <Field label="Invoice number"><Input value={f.invoiceNumber ?? ""} onChange={(e) => set("invoiceNumber")(e.target.value)} /></Field>
              <Field label="Date of purchase"><Input type="date" value={f.purchaseDate ?? ""} onChange={(e) => set("purchaseDate")(e.target.value)} /></Field>
              <Field label="Price (₹)"><Input type="number" inputMode="decimal" value={f.purchaseCost ?? ""} onChange={(e) => set("purchaseCost")(e.target.value)} /></Field>
              <Field label="Warranty till"><Input type="date" value={f.warrantyUntil ?? ""} onChange={(e) => set("warrantyUntil")(e.target.value)} /></Field>
            </div>
            <div>
              <div className="mb-1 text-label font-medium text-foreground">Photos (optional)</div>
              <div className="flex flex-wrap items-center gap-2">
                {photos.map((p, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-caption">{p.name.slice(0, 22)}<button type="button" aria-label="Remove" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button></span>
                ))}
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-field border border-border px-3 text-label font-semibold hover:bg-muted">
                  <Camera className="h-4 w-4" /> Add photo
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setPhotos((x) => [...x, ...Array.from(e.target.files ?? [])])} />
                </label>
              </div>
              {invoice && <p className="mt-2 text-caption text-muted-foreground">Invoice filed with it: {invoice.name}</p>}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("pick")} disabled={busy}>Back</Button>
              <Button write className="flex-1" disabled={busy || !f.name?.trim()} onClick={save}>{busy ? "Saving..." : who ? "Save and give out" : "Save"}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
