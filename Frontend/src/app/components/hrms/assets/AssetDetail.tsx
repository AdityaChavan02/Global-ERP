import { useEffect, useState } from "react";
import { AlertTriangle, ChevronRight, Phone } from "lucide-react";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { notify } from "../../ui/notify";
import { tasksApi, type DirectoryEmployee } from "../../../services/tasksApi";
import { Field, Pick, say, SHEET } from "./AssetDialogs";
import { Breakdowns, EmergencyCard, History, Money, Papers, Parts, ReportBreakdown } from "./MachineSections";
import { assetsApi, CRITICALITY, PLACEMENT, STATUS_LABEL, STATUS_VARIANT, day, rupees, todayKey, type Asset, type AssetEvent, type Emergency, type Machine, type Meta } from "./assetsApi";

import { askConfirm } from "../../ui/confirm-dialog";
type Mode = "" | "give" | "status" | "maint" | "label" | "break";

/** Everything about one asset: what is inside it, what broke, what it cost, its papers and its history. */
export function AssetDetail({ id, meta, onClose, onChanged, onEdit, onOpen }: { id: string; meta: Meta; onClose: () => void; onChanged: () => void; onEdit: (a: Asset) => void; onOpen: (id: string) => void }) {
  const [a, setA] = useState<(Asset & { events: AssetEvent[] }) | null>(null);
  const [m, setM] = useState<Machine | null>(null);
  const [tab, setTab] = useState("overview");
  const [mode, setMode] = useState<Mode>("");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  const [v, setV] = useState<Record<string, string>>({});
  const [qr, setQr] = useState<{ code: string; name: string; qr: string } | null>(null);
  const [emergency, setEmergency] = useState<Emergency | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => assetsApi.one(id)
    .then(async (r) => { setA(r.data); setError(""); setM(await assetsApi.machine(r.data.id).catch(() => null)); })
    .catch((e) => setError(e instanceof Error ? e.message : "Not found."));
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);
  const changed = async () => { await load(); onChanged(); };

  const work = m?.may.work ?? false;
  const open = (next: Mode) => {
    setMode(next); setV({ date: todayKey(), doneOn: todayKey(), status: a?.status ?? "HEALTHY", maintenanceDays: a?.maintenanceDays ? String(a.maintenanceDays) : "" });
    if (next === "give" && !people.length) tasksApi.directory().then((r) => setPeople(r.employees)).catch(say);
    if (next === "label") assetsApi.label(id).then(setQr).catch(say);
  };
  const act = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await job(); notify.success(done); setMode(""); await changed(); } catch (e) { say(e); } finally { setBusy(false); }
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
    ["Asset ID", a.code], ["Kind", meta.categories.find((c) => c.key === a.category)?.label ?? a.category], ["Department", a.department ?? "—"],
    a.parentId ? ["Fitted on", day(a.issueDate)] : ["With", a.assignedName ?? "Not with anyone"],
    ["Date of purchase", day(a.purchaseDate)], ["Warranty till", day(a.warrantyUntil)],
    ...(!a.parentId && a.assignedTo ? [["Date of issue", day(a.issueDate)]] : []),
    ...Object.entries(a.details ?? {}),
    ["Bought from", [a.sourceType === "ONLINE" ? "Online" : a.sourceType === "VENDOR" ? "Vendor" : "Other", a.vendorName, a.vendorContact, a.orderRef].filter(Boolean).join(" · ")],
    ["Price", rupees(a.purchaseCost)], ["Maintenance every", a.maintenanceDays ? `${a.maintenanceDays} days` : "—"], ["Last maintenance", day(a.lastMaintenanceOn)], ["Next due", day(a.nextMaintenanceOn)],
    ["Maintenance contact", [a.serviceContact, a.servicePhone].filter(Boolean).join(" · ") || "—"],
    ...(a.criticality === "A" ? [["Spare on the shelf", a.spareOnHand === null ? "—" : a.spareOnHand ? "Yes" : "No"], ["Days to get a spare", a.leadTimeDays ? String(a.leadTimeDays) : "—"], ["While it is down", a.standby ?? "—"]] : []),
  ] as [string, string][]) : [];
  const stopped = m?.breakdowns.find((b) => !b.restoredAt && b.assetId === a?.id);
  const loose = !!a && !a.parentId && a.placement !== "IN_USE";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`${SHEET} sm:max-w-2xl`}>
        <DialogHeader><DialogTitle className="break-words pr-8">{a?.name ?? "Asset"}</DialogTitle></DialogHeader>
        {error && <div className="py-4 text-body text-destructive">{error}</div>}
        {!a && !error && <div className="py-6 text-center text-muted-foreground">Loading...</div>}
        {a && (
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status]}</Badge>
              {a.criticality && <Badge variant={CRITICALITY[a.criticality].variant}>{CRITICALITY[a.criticality].label}</Badge>}
              {a.placement !== "IN_USE" && <Badge variant="secondary">{PLACEMENT[a.placement]}</Badge>}
              <span className="text-caption text-muted-foreground">{a.code}{a.department ? ` · ${a.department}` : ""}</span>
            </div>
            {m?.parent && (
              <button type="button" onClick={() => onOpen(m.parent!.id)} className="flex w-full items-center gap-1 rounded-card border border-border bg-muted/40 px-3 py-2 text-left text-body text-foreground hover:border-primary/50">
                <span className="min-w-0 flex-1 truncate">Part of <strong>{m.parent.name}</strong> · {m.parent.code}</span><ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            )}
            {stopped && (
              <button type="button" onClick={() => setTab("breakdowns")} className="flex w-full items-start gap-2 rounded-card bg-crit-soft px-3 py-2 text-left text-crit">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words text-body"><strong>Stopped:</strong> {stopped.problem}</span>
              </button>
            )}
            {!!m?.gaps.length && <div className="rounded-card bg-warn-soft px-3 py-2 text-body text-warn"><strong>Not ready for a failure:</strong> {m.gaps.join(" · ")}</div>}
            {emergency && <EmergencyCard e={emergency} onOpen={onOpen} onDismiss={() => setEmergency(null)} />}

            {mode === "" && (
              <div className="flex flex-wrap gap-2">
                {m && !stopped && a.placement === "IN_USE" && <Button size="sm" variant="destructive" onClick={() => open("break")}><AlertTriangle className="h-3.5 w-3.5" /> Report breakdown</Button>}
                {work && <Button size="sm" onClick={() => open("maint")}>Log maintenance</Button>}
                {(work || meta.me.manage) && <Button size="sm" variant="outline" onClick={() => open("status")}>Condition</Button>}
                {meta.me.manage && !a.parentId && <Button size="sm" variant="outline" onClick={() => open("give")}>{a.assignedTo ? "Reassign or return" : "Give to a person"}</Button>}
                {meta.me.manage && loose && a.placement !== "IN_STORE" && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => assetsApi.placement(a.id, "IN_STORE"), "Back in store.")}>Back in store</Button>}
                {meta.me.manage && <Button size="sm" variant="outline" onClick={() => onEdit(a)}>Edit</Button>}
                {a.servicePhone && <Button size="sm" variant="outline" asChild><a href={`tel:${a.servicePhone}`}><Phone className="h-3.5 w-3.5" /> Call service</a></Button>}
                <Button size="sm" variant="outline" onClick={() => open("label")}>QR label</Button>
                {meta.me.manage && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if ((await askConfirm(`Delete ${a.name}? It leaves the lists; its history is kept.`))) void assetsApi.remove(a.id).then(() => { notify.success("Deleted."); onChanged(); onClose(); }).catch(say); }}>Delete</Button>}
              </div>
            )}

            {mode === "break" && <ReportBreakdown assetId={a.id} onCancel={() => setMode("")} onDone={(e) => { setMode(""); setEmergency(e); void changed(); }} />}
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
                <Field label={v.status === "HEALTHY" ? "Note (optional)" : "What is not quite right"}><Textarea rows={2} value={v.note ?? ""} onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))} /></Field>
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

            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="h-auto w-full flex-wrap justify-start [&>button]:h-7 [&>button]:flex-none">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                {m && <TabsTrigger value="parts">Parts{m.parts.length ? ` (${m.parts.length})` : ""}</TabsTrigger>}
                {m && <TabsTrigger value="breakdowns">Breakdowns{m.breakdowns.length ? ` (${m.breakdowns.length})` : ""}</TabsTrigger>}
                {m?.money && <TabsTrigger value="money">Money</TabsTrigger>}
                {m?.may.money && <TabsTrigger value="papers">Papers{m.files.length ? ` (${m.files.length})` : ""}</TabsTrigger>}
                <TabsTrigger value="history">History</TabsTrigger>
              </TabsList>
              <TabsContent value="overview" className="mt-2">
                <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
                  {rows.map(([k, val]) => <div key={k} className="min-w-0"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="break-words text-body text-foreground">{val || "—"}</dd></div>)}
                </dl>
              </TabsContent>
              {m && <TabsContent value="parts" className="mt-2"><Parts asset={a} m={m} meta={meta} onOpen={onOpen} onChanged={changed} /></TabsContent>}
              {m && <TabsContent value="breakdowns" className="mt-2"><Breakdowns m={m} onChanged={changed} /></TabsContent>}
              {m?.money && <TabsContent value="money" className="mt-2"><Money m={m} /></TabsContent>}
              {m?.may.money && <TabsContent value="papers" className="mt-2"><Papers asset={a} m={m} canRemove={meta.me.manage} onChanged={changed} /></TabsContent>}
              <TabsContent value="history" className="mt-2"><History events={a.events} /></TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
