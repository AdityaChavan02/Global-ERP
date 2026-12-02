import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Textarea } from "../../ui/textarea";
import { Combobox } from "../../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { notify } from "../../ui/notify";
import { tasksApi, type DirectoryEmployee } from "../../../services/tasksApi";
import { assetsApi, STATUS_LABEL, STATUS_VARIANT, day, rupees, todayKey, type Asset, type AssetEvent, type Meta } from "./assetsApi";

export const SHEET = "max-h-[92dvh] max-w-xl overflow-y-auto";
const say = (e: unknown) => notify.error(e instanceof Error ? e.message : "Could not save.");
const Field = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={wide ? "sm:col-span-2" : ""}><Label className="mb-1">{label}</Label>{children}</div>
);
const Pick = ({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder: string }) => (
  <Combobox value={value} onChange={onChange} options={options} placeholder={placeholder} searchPlaceholder="Search..." />
);

/** Add or edit. The extra boxes follow the kind of asset. */
export function AssetForm({ meta, asset, onClose, onSaved }: { meta: Meta; asset: Asset | "new"; onClose: () => void; onSaved: () => void }) {
  const a = asset === "new" ? null : asset;
  const [f, setF] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = { category: "COMPUTER", sourceType: "VENDOR" };
    if (a) for (const [k, v] of Object.entries(a)) if (typeof v === "string" || typeof v === "number") o[k] = String(v);
    return o;
  });
  const [details, setDetails] = useState<Record<string, string>>(a?.details ?? {});
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: string, type = "text") => <Input type={type} inputMode={type === "number" ? "decimal" : undefined} min={type === "number" ? 0 : undefined} value={f[k] ?? ""} onChange={(e) => set(k)(e.target.value)} />;
  const template = meta.categories.find((c) => c.key === f.category)?.fields ?? [];
  const fields = [...template, ...Object.keys(details).filter((k) => !template.includes(k))];

  async function save() {
    setBusy(true);
    try {
      const keys = ["name", "code", "barcode", "category", "department", "purchaseDate", "sourceType", "vendorName", "vendorContact", "orderRef", "purchaseCost", "warrantyUntil", "serviceContact", "servicePhone", "maintenanceDays", "lastMaintenanceOn", "nextMaintenanceOn", "maintenanceCost", "lifeYears", "replacementCost"];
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
        </div>
        <Button write className="w-full" disabled={busy || !f.name?.trim()} onClick={save}>{busy ? "Saving..." : "Save"}</Button>
      </DialogContent>
    </Dialog>
  );
}

const EVENT: Record<string, string> = { CREATED: "Added", EDITED: "Changed", ASSIGNED: "Given", REASSIGNED: "Moved", RETURNED: "Returned", STATUS: "Condition", BREAKDOWN: "Breakdown", MAINTENANCE: "Maintenance done", COST_APPROVED: "Cost approved", RAISED: "Raised by management", DELETED: "Deleted" };

/** Everything about one asset, and what can be done with it. */
export function AssetDetail({ id, meta, onClose, onChanged, onEdit }: { id: string; meta: Meta; onClose: () => void; onChanged: () => void; onEdit: (a: Asset) => void }) {
  const [a, setA] = useState<(Asset & { events: AssetEvent[] }) | null>(null);
  const [mode, setMode] = useState<"" | "give" | "status" | "maint" | "label">("");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  const [v, setV] = useState<Record<string, string>>({});
  const [qr, setQr] = useState<{ code: string; name: string; qr: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => assetsApi.one(id).then((r) => { setA(r.data); setError(""); }).catch((e) => setError(e instanceof Error ? e.message : "Not found."));
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  const mine = meta.me;
  const sameDept = !!a?.department && a.department.toLowerCase() === (mine.department ?? "").toLowerCase();
  const canReport = mine.manage || (mine.head && sameDept);
  const open = (m: typeof mode) => {
    setMode(m); setV({ date: todayKey(), doneOn: todayKey(), status: a?.status ?? "HEALTHY", maintenanceDays: a?.maintenanceDays ? String(a.maintenanceDays) : "" });
    if (m === "give" && !people.length) tasksApi.directory().then((r) => setPeople(r.employees)).catch(say);
    if (m === "label") assetsApi.label(id).then(setQr).catch(say);
  };
  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await work(); notify.success(done); setMode(""); await load(); onChanged(); } catch (e) { say(e); } finally { setBusy(false); }
  };
  const input = (k: string, type = "text") => <Input type={type} value={v[k] ?? ""} onChange={(e) => setV((p) => ({ ...p, [k]: e.target.value }))} />;
  const print = () => {
    if (!qr) return;
    const w = window.open("", "_blank");
    if (!w) { notify.error("Allow pop-ups to print the label."); return; }
    w.document.title = qr.code;
    const img = w.document.createElement("img"); img.src = qr.qr; img.style.width = "55mm";
    const cap = w.document.createElement("div"); cap.textContent = `${qr.code}  ${qr.name}`; cap.style.cssText = "font:600 14px sans-serif";
    w.document.body.append(img, cap);
    img.onload = () => w.print();
  };

  const rows = a ? ([
    ["Asset ID", a.code], ["Kind", meta.categories.find((c) => c.key === a.category)?.label ?? a.category], ["Department", a.department ?? "—"], ["With", a.assignedName ?? "Not with anyone"],
    ["Date of purchase", day(a.purchaseDate)], ["Date of issue", day(a.issueDate)], ["Date of return", day(a.returnDate)], ["Warranty till", day(a.warrantyUntil)],
    ...Object.entries(a.details ?? {}),
    ["Bought from", [a.sourceType === "ONLINE" ? "Online" : a.sourceType === "VENDOR" ? "Vendor" : "Other", a.vendorName, a.vendorContact, a.orderRef].filter(Boolean).join(" · ")],
    ["Price", rupees(a.purchaseCost)], ["Maintenance every", a.maintenanceDays ? `${a.maintenanceDays} days` : "—"], ["Last maintenance", day(a.lastMaintenanceOn)], ["Next due", day(a.nextMaintenanceOn)],
    ["Maintenance contact", [a.serviceContact, a.servicePhone].filter(Boolean).join(" · ") || "—"],
  ] as [string, string][]) : [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={SHEET}>
        <DialogHeader><DialogTitle>{a?.name ?? "Asset"}</DialogTitle></DialogHeader>
        {error && <div className="py-4 text-body text-destructive">{error}</div>}
        {!a && !error && <div className="py-6 text-center text-muted-foreground">Loading...</div>}
        {a && (
          <div className="space-y-3">
            <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status]}</Badge>
            {mode === "" && (
              <div className="flex flex-wrap gap-2">
                {canReport && <Button size="sm" onClick={() => open("maint")}>Log maintenance</Button>}
                {(canReport || mine.manage) && <Button size="sm" variant="outline" onClick={() => open("status")}>Change condition</Button>}
                {mine.manage && <Button size="sm" variant="outline" onClick={() => open("give")}>{a.assignedTo ? "Reassign or return" : "Give to a person"}</Button>}
                {mine.manage && <Button size="sm" variant="outline" onClick={() => onEdit(a)}>Edit</Button>}
                <Button size="sm" variant="outline" onClick={() => open("label")}>QR label</Button>
                {mine.manage && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { if (window.confirm(`Delete ${a.name}? It leaves the lists; its history is kept.`)) void assetsApi.remove(a.id).then(() => { notify.success("Deleted."); onChanged(); onClose(); }).catch(say); }}>Delete</Button>}
              </div>
            )}

            {mode === "give" && (
              <div className="space-y-2 rounded-card border border-border p-3">
                <Field label="Person"><Pick value={v.employeeId ?? ""} onChange={(x) => setV((p) => ({ ...p, employeeId: x }))} options={people.map((p) => ({ value: p.EMPNO, label: p.name }))} placeholder="Choose a person" /></Field>
                <Field label="Date">{input("date", "date")}</Field>
                <Field label="Note (optional)">{input("note")}</Field>
                <div className="flex flex-wrap gap-2">
                  <Button write disabled={busy || !v.employeeId} onClick={() => act(() => assetsApi.assign(a.id, { employeeId: v.employeeId, date: v.date, note: v.note }), "Given.")}>{a.assignedTo ? "Reassign" : "Give"}</Button>
                  {a.assignedTo && <Button write variant="outline" disabled={busy} onClick={() => act(() => assetsApi.assign(a.id, { employeeId: "", date: v.date, note: v.note }), "Returned.")}>Take back</Button>}
                  <Button variant="ghost" onClick={() => setMode("")}>Cancel</Button>
                </div>
              </div>
            )}
            {mode === "status" && (
              <div className="space-y-2 rounded-card border border-border p-3">
                <Field label="Condition"><Pick value={v.status} onChange={(x) => setV((p) => ({ ...p, status: x }))} options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} placeholder="Condition" /></Field>
                <Field label={v.status === "HEALTHY" ? "Note (optional)" : "What is wrong"}><Textarea rows={2} value={v.note ?? ""} onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))} /></Field>
                <div className="flex gap-2">
                  <Button disabled={busy || (v.status !== "HEALTHY" && !v.note?.trim())} onClick={() => act(() => assetsApi.status(a.id, { status: v.status, note: v.note }), "Saved.")}>Save</Button>
                  <Button variant="ghost" onClick={() => setMode("")}>Cancel</Button>
                </div>
              </div>
            )}
            {mode === "maint" && (
              <div className="grid gap-2 rounded-card border border-border p-3 sm:grid-cols-2">
                <Field label="Done on">{input("doneOn", "date")}</Field>
                <Field label="Cost (₹)">{input("cost", "number")}</Field>
                <Field label="Done by">{input("performedBy")}</Field>
                <Field label="Repeat every (days)">{input("maintenanceDays", "number")}</Field>
                <Field label="What was done" wide><Textarea rows={2} value={v.note ?? ""} onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))} /></Field>
                <div className="flex gap-2 sm:col-span-2">
                  <Button disabled={busy || !v.note?.trim() || !v.doneOn} onClick={() => act(() => assetsApi.maintenance(a.id, { doneOn: v.doneOn, cost: v.cost ?? "", performedBy: v.performedBy, note: v.note, maintenanceDays: v.maintenanceDays }), "Maintenance recorded.")}>Save</Button>
                  <Button variant="ghost" onClick={() => setMode("")}>Cancel</Button>
                </div>
              </div>
            )}
            {mode === "label" && (
              <div className="space-y-2 rounded-card border border-border p-3 text-center">
                {qr ? <img src={qr.qr} alt={`QR code ${qr.code}`} className="mx-auto h-48 w-48" /> : <div className="py-6 text-muted-foreground">Loading...</div>}
                <div className="text-body font-semibold">{a.code}</div>
                <div className="flex justify-center gap-2"><Button onClick={print} disabled={!qr}>Print</Button><Button variant="ghost" onClick={() => setMode("")}>Close label</Button></div>
              </div>
            )}

            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              {rows.map(([k, val]) => <div key={k} className="min-w-0"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="break-words text-body text-foreground">{val || "—"}</dd></div>)}
            </dl>
            <div>
              <h3 className="mb-1 text-body font-semibold text-foreground">History</h3>
              <ul className="divide-y divide-border">
                {a.events.map((e) => (
                  <li key={e.id} className="py-1.5">
                    <div className="flex items-baseline justify-between gap-2"><span className="text-body text-foreground">{EVENT[e.type] ?? e.type}{e.toName ? ` → ${e.toName}` : ""}{e.fromName && !e.toName ? ` by ${e.fromName}` : ""}</span><span className="shrink-0 text-caption text-muted-foreground">{day(e.doneOn && e.type === "MAINTENANCE" ? e.doneOn : e.createdAt)}</span></div>
                    <div className="break-words text-caption text-muted-foreground">{[e.note?.replace(/^(HEALTHY|NOT_HEALTHY|MAINTENANCE_REQUIRED)/, (s) => STATUS_LABEL[s]), e.cost != null ? rupees(e.cost) : "", e.performedBy ? `by ${e.performedBy}` : "", e.byName ? `entered by ${e.byName}` : ""].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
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
