import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Combobox } from "../../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { notify } from "../../ui/notify";
import { tasksApi, type DirectoryEmployee } from "../../../services/tasksApi";
import { assetsApi, CRITICALITY, type Asset, type Meta } from "./assetsApi";

export const SHEET = "max-h-[92dvh] max-w-xl overflow-y-auto";
export const say = (e: unknown) => notify.error(e instanceof Error ? e.message : "Could not save.");
export const Field = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={wide ? "sm:col-span-2" : ""}><Label className="mb-1">{label}</Label>{children}</div>
);
export const Pick = ({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder: string }) => (
  <Combobox value={value} onChange={onChange} options={options} placeholder={placeholder} searchPlaceholder="Search..." />
);

/** Add or edit. The extra boxes follow the kind of asset. */
export function AssetForm({ meta, asset, onClose, onSaved }: { meta: Meta; asset: Asset | "new"; onClose: () => void; onSaved: () => void }) {
  const a = asset === "new" ? null : asset;
  const [f, setF] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = { category: "COMPUTER", sourceType: "VENDOR" };
    if (a) for (const [k, v] of Object.entries(a)) if (typeof v === "string" || typeof v === "number") o[k] = String(v);
    if (a && typeof a.spareOnHand === "boolean") o.spareOnHand = a.spareOnHand ? "yes" : "no";
    return o;
  });
  const [details, setDetails] = useState<Record<string, string>>(a?.details ?? {});
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  useEffect(() => { tasksApi.directory().then((r) => setPeople(r.employees)).catch(() => undefined); }, []);
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: string, type = "text") => <Input type={type} inputMode={type === "number" ? "decimal" : undefined} min={type === "number" ? 0 : undefined} value={f[k] ?? ""} onChange={(e) => set(k)(e.target.value)} />;
  const template = meta.categories.find((c) => c.key === f.category)?.fields ?? [];
  const fields = [...template, ...Object.keys(details).filter((k) => !template.includes(k))];

  async function save() {
    setBusy(true);
    try {
      const keys = ["name", "code", "barcode", "category", "department", "inchargeEmpno", "purchaseDate", "sourceType", "vendorName", "vendorContact", "orderRef", "purchaseCost", "warrantyUntil", "serviceContact", "servicePhone", "maintenanceDays", "lastMaintenanceOn", "nextMaintenanceOn", "maintenanceCost", "lifeYears", "replacementCost", "criticality", "spareOnHand", "leadTimeDays", "standby"];
      const body: Record<string, unknown> = Object.fromEntries(keys.map((k) => [k, f[k] ?? ""]));
      if (!a) body.status = "HEALTHY";
      body.details = details;
      if (a) await assetsApi.update(a.id, body); else await assetsApi.create(body);
      notify.success("Saved.");
      onSaved();
    } catch (e) { say(e); } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className={SHEET}>
        <DialogHeader><DialogTitle>{a ? "Edit asset" : "Add asset"}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" wide>{text("name")}</Field>
          <Field label="Kind"><Pick value={f.category} onChange={set("category")} options={meta.categories.map((c) => ({ value: c.key, label: c.label }))} placeholder="Kind" /></Field>
          <Field label="Department"><Pick value={f.department ?? ""} onChange={set("department")} options={meta.departments.map((d) => ({ value: d, label: d }))} placeholder="Choose department" /></Field>
          <Field label="In charge (blank = whoever holds it)"><Pick value={f.inchargeEmpno ?? ""} onChange={set("inchargeEmpno")} options={[{ value: "", label: "Whoever holds it" }, ...people.map((p) => ({ value: p.EMPNO, label: p.name }))]} placeholder="Choose a person" /></Field>
          <Field label="Asset ID (blank = automatic)">{text("code")}</Field>
          <Field label="Barcode on the item (optional)">{text("barcode")}</Field>
          {fields.map((k) => <Field key={k} label={k}><Input value={details[k] ?? ""} onChange={(e) => setDetails((p) => ({ ...p, [k]: e.target.value }))} /></Field>)}
          <Field label="Add another detail" wide>
            <div className="flex gap-2">
              <Input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Name of the detail" />
              <Button variant="outline" disabled={!extra.trim() || fields.includes(extra.trim())} onClick={() => { setDetails((p) => ({ ...p, [extra.trim()]: "" })); setExtra(""); }}>Add</Button>
            </div>
          </Field>

          <h3 className="text-body font-semibold text-foreground sm:col-span-2">Bought</h3>
          <Field label="Date of purchase">{text("purchaseDate", "date")}</Field>
          <Field label="Price (₹)">{text("purchaseCost", "number")}</Field>
          <Field label="Bought from"><Pick value={f.sourceType} onChange={set("sourceType")} options={[{ value: "VENDOR", label: "A vendor or shop" }, { value: "ONLINE", label: "Bought online" }, { value: "OTHER", label: "Other" }]} placeholder="Source" /></Field>
          <Field label={f.sourceType === "ONLINE" ? "Website" : "Vendor name"}>{text("vendorName")}</Field>
          <Field label={f.sourceType === "ONLINE" ? "Order number or link" : "Vendor phone or email"}>{f.sourceType === "ONLINE" ? text("orderRef") : text("vendorContact")}</Field>
          <Field label="Warranty till">{text("warrantyUntil", "date")}</Field>

          <h3 className="text-body font-semibold text-foreground sm:col-span-2">Maintenance and life</h3>
          <Field label="Every how many days">{text("maintenanceDays", "number")}</Field>
          <Field label="Last done on">{text("lastMaintenanceOn", "date")}</Field>
          <Field label="Next due on">{text("nextMaintenanceOn", "date")}</Field>
          <Field label="Expected cost each time (₹)">{text("maintenanceCost", "number")}</Field>
          <Field label="Maintenance contact">{text("serviceContact")}</Field>
          <Field label="Contact phone">{text("servicePhone", "tel")}</Field>
          <Field label="Expected life (years)">{text("lifeYears", "number")}</Field>
          <Field label="Cost to replace (₹)">{text("replacementCost", "number")}</Field>

          <h3 className="text-body font-semibold text-foreground sm:col-span-2">If it fails</h3>
          <Field label="How critical" wide><Pick value={f.criticality ?? ""} onChange={set("criticality")} options={Object.entries(CRITICALITY).map(([value, c]) => ({ value, label: c.label }))} placeholder="Not rated" /></Field>
          {f.criticality === "A" && (
            <>
              <Field label="Spare on the shelf"><Pick value={f.spareOnHand ?? ""} onChange={set("spareOnHand")} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} placeholder="Choose" /></Field>
              <Field label="Days to get a spare">{text("leadTimeDays", "number")}</Field>
              <Field label="What we do while it is down" wide>{text("standby")}</Field>
            </>
          )}
        </div>
        <Button write className="w-full" disabled={busy || !f.name?.trim()} onClick={save}>{busy ? "Saving..." : "Save"}</Button>
      </DialogContent>
    </Dialog>
  );
}

/** Point the camera at the label on a machine; or type the code. */
export function ScanDialog({ onClose, onFound }: { onClose: () => void; onFound: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const found = useRef(onFound);
  found.current = onFound;

  useEffect(() => {
    let stop: (() => void) | null = null;
    let closed = false;
    (async () => {
      try {
        // Loaded only when someone scans (QR codes and the usual barcodes). Licences: MIT and Apache-2.0.
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current!, (result) => {
          if (result && !closed) { closed = true; controls.stop(); found.current(result.getText()); }
        });
        if (closed) controls.stop(); else stop = () => controls.stop();
      } catch {
        if (!closed) setError("The camera could not be opened. Allow the camera, or type the asset ID.");
      }
    })();
    return () => { closed = true; stop?.(); };
  }, []);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto">
        <DialogHeader><DialogTitle>Scan an asset</DialogTitle></DialogHeader>
        {error ? <div className="text-body text-destructive">{error}</div> : <video ref={video} className="aspect-square w-full rounded-card bg-black object-cover" playsInline muted />}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onFound(typed.trim()); }}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type the asset ID" aria-label="Asset ID" />
          <Button type="submit" disabled={!typed.trim()}>Find</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
