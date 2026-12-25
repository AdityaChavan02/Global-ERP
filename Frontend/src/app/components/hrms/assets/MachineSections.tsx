import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, FileText, Plus } from "lucide-react";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";
import { notify } from "../../ui/notify";
import { Field, Pick, say } from "./AssetDialogs";
import { assetsApi, CRITICALITY, PLACEMENT, STATUS_LABEL, STATUS_VARIANT, day, rupees, todayKey, type Asset, type AssetEvent, type Emergency, type LoosePart, type Machine, type Meta, type Part } from "./assetsApi";

import { askConfirm } from "../../ui/confirm-dialog";
const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`min-w-0 rounded-card border border-border bg-card p-3 ${className}`}>{children}</div>;
const Nothing = ({ children }: { children: ReactNode }) => <div className="rounded-card border border-dashed border-border p-6 text-center text-body text-muted-foreground">{children}</div>;
const Figure = ({ label, value }: { label: string; value: ReactNode }) => <div className="min-w-0 rounded-card border border-border bg-card p-3"><div className="text-caption text-muted-foreground">{label}</div><div className="break-words text-section font-semibold tabular text-foreground">{value}</div></div>;
/** For a datetime-local box: the time here, to the minute. */
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const clock = (iso: string) => `${day(new Date(iso).toLocaleDateString("en-CA"))}, ${new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
const span = (from: string, to: string | null) => {
  const mins = Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 60_000));
  return mins >= 2880 ? `${Math.round(mins / 1440)} days` : mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
};

export function ReportBreakdown({ assetId, onDone, onCancel }: { assetId: string; onDone: (e: Emergency) => void; onCancel: () => void }) {
  const [problem, setProblem] = useState("");
  const [at, setAt] = useState(nowLocal);
  const [stoppedWork, setStoppedWork] = useState(true);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { const r = await assetsApi.breakdown(assetId, { problem, stoppedAt: new Date(at).toISOString(), stoppedWork }); notify.success("Reported. The people responsible have been told."); onDone(r.emergency); } catch (e) { say(e); } finally { setBusy(false); }
  };
  return (
    <Card className="space-y-2">
      <Field label="What is wrong"><Textarea rows={2} value={problem} onChange={(e) => setProblem(e.target.value)} autoFocus /></Field>
      <Field label="Since"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-body text-foreground"><input type="checkbox" checked={stoppedWork} onChange={(e) => setStoppedWork(e.target.checked)} /> Work has stopped</label>
      <div className="flex gap-2">
        <Button variant="destructive" disabled={busy || !problem.trim() || !at} onClick={send}>Report</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}

/** What is needed in the first ten minutes of a failure. */
export function EmergencyCard({ e, onOpen, onDismiss }: { e: Emergency; onOpen: (id: string) => void; onDismiss: () => void }) {
  const lines = ([
    ["Service", e.contact], ["Bought from", e.vendor], ["Warranty till", e.warrantyUntil ? day(e.warrantyUntil) : null],
    ["While it is down", e.standby], ["Days to get a spare", e.leadTimeDays ? String(e.leadTimeDays) : null],
  ] as [string, string | null][]).filter(([, value]) => value);
  return (
    <Card className="space-y-2 border-primary/50">
      <div className="text-body font-semibold text-foreground">Right now</div>
      {lines.map(([k, value]) => <div key={k} className="flex justify-between gap-3 text-body"><span className="text-muted-foreground">{k}</span><span className="min-w-0 break-words text-right text-foreground">{value}</span></div>)}
      <div className="text-body text-foreground">
        {e.spares.length ? <>Spare in store: {e.spares.map((s) => <button key={s.id} type="button" className="mr-2 text-primary underline" onClick={() => onOpen(s.id)}>{s.name} ({s.code})</button>)}</> : "No matching spare in store."}
      </div>
      <Button size="sm" variant="ghost" onClick={onDismiss}>Close</Button>
    </Card>
  );
}

type Change = { kind: "add" } | { kind: "replace" | "remove"; part: Part };

function ChangePart({ asset, change, meta, onDone, onCancel }: { asset: Asset; change: Change; meta: Meta; onDone: () => void; onCancel: () => void }) {
  const [v, setV] = useState<Record<string, string>>({ doneOn: todayKey(), fate: "STORE", source: "new", category: "COMPONENT" });
  const [loose, setLoose] = useState<LoosePart[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (change.kind !== "remove") assetsApi.looseParts().then((r) => setLoose(r.data.filter((p) => p.id !== asset.id))).catch(say); }, [asset.id, change.kind]);
  const set = (k: string) => (x: string) => setV((p) => ({ ...p, [k]: x }));
  const input = (k: string, type = "text") => <Input type={type} min={type === "number" ? 0 : undefined} value={v[k] ?? ""} onChange={(e) => set(k)(e.target.value)} />;
  const fits = change.kind !== "remove";
  const ready = !fits || (v.source === "store" ? !!v.addId : !!v.name?.trim());
  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { doneOn: v.doneOn, note: v.note, spent: v.spent ?? "", performedBy: v.performedBy };
      if (change.kind !== "add") { body.removeId = change.part.id; body.fate = v.fate; }
      if (fits && v.source === "store") body.addId = v.addId;
      else if (fits) body.add = { name: v.name, category: v.category, purchaseCost: v.price ?? "", vendorName: v.vendor ?? "", warrantyUntil: v.warrantyUntil ?? "", purchaseDate: v.doneOn, details: v.serial ? { "Serial number": v.serial } : {} };
      const r = await assetsApi.parts(asset.id, body);
      // The part is saved first; a bill that fails to upload can be added again from Papers.
      if (file && r.partId) await assetsApi.upload(r.partId, file, { kind: "INVOICE", amount: v.price ?? v.spent ?? "", docDate: v.doneOn }).catch(say);
      notify.success("Saved.");
      onDone();
    } catch (e) { say(e); } finally { setBusy(false); }
  };
  return (
    <Card className="grid gap-2 sm:grid-cols-2">
      <div className="text-body font-semibold text-foreground sm:col-span-2">{change.kind === "add" ? "Add a part" : `${change.kind === "replace" ? "Replace" : "Take out"} ${change.part.name}`}</div>
      {change.kind !== "add" && <Field label="Old part goes to" wide><Pick value={v.fate} onChange={set("fate")} options={[{ value: "STORE", label: "Store (still good)" }, { value: "REPAIR", label: "Repair" }, { value: "SCRAP", label: "Scrap" }]} placeholder="Choose" /></Field>}
      {fits && (
        <>
          <div className="flex gap-1.5 sm:col-span-2">
            {[["new", "New part"], ["store", "From store"]].map(([k, label]) => <Button key={k} size="sm" variant={v.source === k ? "default" : "outline"} onClick={() => set("source")(k)}>{label}</Button>)}
          </div>
          {v.source === "store" ? (
            <Field label="Part" wide><Pick value={v.addId ?? ""} onChange={set("addId")} options={loose.map((p) => ({ value: p.id, label: `${p.name} · ${p.code} · ${PLACEMENT[p.placement]}` }))} placeholder="Choose a part" /></Field>
          ) : (
            <>
              <Field label="Name">{input("name")}</Field>
              <Field label="Kind"><Pick value={v.category} onChange={set("category")} options={meta.categories.map((c) => ({ value: c.key, label: c.label }))} placeholder="Kind" /></Field>
              <Field label="Serial number">{input("serial")}</Field>
              <Field label="Price of the part (₹)">{input("price", "number")}</Field>
              <Field label="Bought from">{input("vendor")}</Field>
              <Field label="Warranty till">{input("warrantyUntil", "date")}</Field>
              <Field label="Invoice (PDF or photo)" wide><Input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
            </>
          )}
          <Field label="Spent now, part and labour (₹)">{input("spent", "number")}</Field>
        </>
      )}
      <Field label="Date">{input("doneOn", "date")}</Field>
      <Field label="Done by">{input("performedBy")}</Field>
      <Field label="Why / note" wide>{input("note")}</Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button disabled={busy || !ready} onClick={save}>{busy ? "Saving..." : "Save"}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}

/** The tree inside this asset. */
export function Parts({ asset, m, meta, onOpen, onChanged }: { asset: Asset; m: Machine; meta: Meta; onOpen: (id: string) => void; onChanged: () => Promise<void> }) {
  const [change, setChange] = useState<Change | null>(null);
  const row = (p: Part, depth: number): ReactNode => (
    <li key={p.id}>
      <div className="flex flex-wrap items-center gap-2 py-2" style={{ paddingLeft: depth * 16 }}>
        {depth > 0 && <span className="h-px w-2 shrink-0 bg-border" />}
        <button type="button" onClick={() => onOpen(p.id)} className="min-w-[9rem] flex-1 text-left">
          <div className="flex items-center gap-1"><span className="truncate text-body font-medium text-foreground">{p.name}</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /></div>
          <div className="break-words text-caption text-muted-foreground">{[p.code, p.serial ? `SN ${p.serial}` : "", p.purchaseCost != null ? rupees(p.purchaseCost) : "", p.warrantyUntil ? `warranty ${day(p.warrantyUntil)}` : ""].filter(Boolean).join(" · ")}</div>
          {(p.status !== "HEALTHY" || p.criticality === "A") && (
            <div className="mt-1 flex flex-wrap gap-1">
              {p.status !== "HEALTHY" && <Badge variant={STATUS_VARIANT[p.status]}>{STATUS_LABEL[p.status]}</Badge>}
              {p.criticality === "A" && <Badge variant="critical">{CRITICALITY.A.label}</Badge>}
            </div>
          )}
        </button>
        {/* Parts of a part are changed from that part's own page. */}
        {m.may.work && depth === 0 && (
          <div className="ml-auto flex shrink-0 gap-1">
            <Button size="sm" variant="outline" onClick={() => setChange({ kind: "replace", part: p })}>Replace</Button>
            <Button size="sm" variant="ghost" onClick={() => setChange({ kind: "remove", part: p })} aria-label={`Take out ${p.name}`}>Take out</Button>
          </div>
        )}
      </div>
      {m.parts.some((x) => x.parentId === p.id) && <ul>{m.parts.filter((x) => x.parentId === p.id).map((x) => row(x, depth + 1))}</ul>}
    </li>
  );
  const top = m.parts.filter((p) => p.parentId === asset.id);
  return (
    <div className="space-y-2">
      {m.may.work && !change && <Button size="sm" onClick={() => setChange({ kind: "add" })}><Plus className="h-3.5 w-3.5" /> Add part</Button>}
      {change && <ChangePart key={change.kind === "add" ? "add" : `${change.kind}${change.part.id}`} asset={asset} change={change} meta={meta} onCancel={() => setChange(null)} onDone={() => { setChange(null); void onChanged(); }} />}
      {top.length ? <Card className="py-1"><ul className="divide-y divide-border">{top.map((p) => row(p, 0))}</ul></Card> : <Nothing>No parts are recorded inside this.</Nothing>}
      {!!m.spares.length && <Card><div className="mb-1 text-caption text-muted-foreground">Spares in store</div>{m.spares.map((s) => <button key={s.id} type="button" className="mr-3 text-body text-primary underline" onClick={() => onOpen(s.id)}>{s.name} ({s.code})</button>)}</Card>}
    </div>
  );
}

function CloseBreakdown({ id, onDone }: { id: string; onDone: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => ({ restoredAt: nowLocal() }));
  const [busy, setBusy] = useState(false);
  const input = (k: string, type = "text") => <Input type={type} value={v[k] ?? ""} onChange={(e) => setV((p) => ({ ...p, [k]: e.target.value }))} />;
  const save = async () => {
    setBusy(true);
    try { await assetsApi.closeBreakdown(id, { ...v, restoredAt: new Date(v.restoredAt).toISOString() }); notify.success("Running again."); onDone(); } catch (e) { say(e); } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 grid gap-2 border-t border-border pt-2 sm:grid-cols-2">
      <Field label="Running again at">{input("restoredAt", "datetime-local")}</Field>
      <Field label="Cost (₹)">{input("cost", "number")}</Field>
      <Field label="Cause">{input("cause")}</Field>
      <Field label="Done by">{input("performedBy")}</Field>
      <Field label="What was done" wide>{input("action")}</Field>
      <Button className="sm:col-span-2" disabled={busy || !v.action?.trim() || !v.restoredAt} onClick={save}>Mark running again</Button>
    </div>
  );
}

export function Breakdowns({ m, onChanged }: { m: Machine; onChanged: () => Promise<void> }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <Figure label="Stops in a year" value={m.downtime.count} />
        <Figure label="Hours stopped" value={m.downtime.hours} />
        <Figure label="Days between stops" value={m.downtime.daysBetween ?? "—"} />
      </div>
      {!m.breakdowns.length && <Nothing>No breakdown has been reported.</Nothing>}
      {m.breakdowns.map((b) => (
        <Card key={b.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 break-words text-body font-semibold text-foreground">{b.problem}</div>
            <Badge variant={b.restoredAt ? "success" : "critical"}>{b.restoredAt ? span(b.stoppedAt, b.restoredAt) : `Open · ${span(b.stoppedAt, null)}`}</Badge>
          </div>
          <div className="break-words text-caption text-muted-foreground">{[b.assetName, clock(b.stoppedAt), b.reportedByName ? `reported by ${b.reportedByName}` : "", b.stoppedWork ? "work stopped" : ""].filter(Boolean).join(" · ")}</div>
          {b.restoredAt && <div className="mt-1 break-words text-body text-foreground">{[b.cause, b.action, b.cost != null ? rupees(b.cost) : "", b.performedBy ? `by ${b.performedBy}` : ""].filter(Boolean).join(" · ")}</div>}
          {!b.restoredAt && m.may.work && <CloseBreakdown id={b.id} onDone={() => void onChanged()} />}
        </Card>
      ))}
    </div>
  );
}

export function Money({ m }: { m: Machine }) {
  const money = m.money!;
  return (
    <div className="space-y-2">
      {money.replaceWorthALook && <div className="rounded-card bg-warn-soft px-3 py-2 text-body text-warn">Repairs in the last year ({rupees(money.lastYear)}) are more than half the price of a new one. Compare replacing it.</div>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Figure label="Bought for" value={rupees(money.price)} />
        <Figure label="Parts inside now" value={rupees(money.partsInside)} />
        <Figure label="Spent on it since" value={rupees(money.spent)} />
        <Figure label="This financial year" value={rupees(money.thisYear)} />
        <Figure label="Expected, next 12 months" value={rupees(money.next12)} />
        <Figure label="To replace" value={rupees(money.replacement)} />
      </div>
      {!!money.coming.length && (
        <Card>
          <div className="mb-1 text-body font-semibold text-foreground">Coming up</div>
          <ul className="divide-y divide-border">
            {money.coming.map((c) => <li key={`${c.assetId}${c.kind}${c.dueOn}`} className="flex justify-between gap-2 py-1.5"><span className="min-w-0 text-body text-foreground">{c.name} · {c.kind === "MAINTENANCE" ? "maintenance" : "replacement"} <span className="text-caption text-muted-foreground">{day(c.dueOn)}{c.overdue ? " · overdue" : ""}</span></span><span className="shrink-0 text-body tabular text-foreground">{rupees(c.cost)}</span></li>)}
          </ul>
        </Card>
      )}
      {!!m.used.length && (
        <Card>
          <div className="mb-1 text-body font-semibold text-foreground">Stock used on it</div>
          <ul className="divide-y divide-border">
            {m.used.map((u) => <li key={u.id} className="flex justify-between gap-2 py-1.5"><span className="min-w-0 text-body text-foreground">{u.name} · {u.quantity} {u.unit} <span className="text-caption text-muted-foreground">{day(u.on.slice(0, 10))}</span></span><span className="shrink-0 text-body tabular text-foreground">{rupees(u.value)}</span></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}

const KIND: Record<string, string> = { INVOICE: "Invoice", WARRANTY: "Warranty", PHOTO: "Photo", MANUAL: "Manual", OTHER: "Other" };

export function Papers({ asset, m, canRemove, onChanged }: { asset: Asset; m: Machine; canRemove: boolean; onChanged: () => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [v, setV] = useState<Record<string, string>>({ kind: "INVOICE", docDate: todayKey() });
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!file) return;
    setBusy(true);
    try { await assetsApi.upload(asset.id, file, { kind: v.kind, amount: v.amount ?? "", docDate: v.docDate, note: v.note ?? "" }); notify.success("Saved."); setFile(null); setRound((r) => r + 1); await onChanged(); } catch (e) { say(e); } finally { setBusy(false); }
  };
  const total = m.files.reduce((s, f) => s + (f.amount ?? 0), 0);
  return (
    <div className="space-y-2">
      {m.may.work && (
        <Card className="grid gap-2 sm:grid-cols-2">
          <Field label="File (PDF or photo, up to 10 MB)" wide><Input key={round} type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
          <Field label="What it is"><Pick value={v.kind} onChange={(x) => setV((p) => ({ ...p, kind: x }))} options={Object.entries(KIND).map(([value, label]) => ({ value, label }))} placeholder="Kind" /></Field>
          <Field label="Amount (₹)"><Input type="number" min={0} value={v.amount ?? ""} onChange={(e) => setV((p) => ({ ...p, amount: e.target.value }))} /></Field>
          <Field label="Dated"><Input type="date" value={v.docDate} onChange={(e) => setV((p) => ({ ...p, docDate: e.target.value }))} /></Field>
          <Field label="Note"><Input value={v.note ?? ""} onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))} /></Field>
          <Button className="sm:col-span-2" disabled={busy || !file} onClick={add}>{busy ? "Saving..." : "Attach"}</Button>
        </Card>
      )}
      {!m.files.length ? <Nothing>No invoices or papers yet.</Nothing> : (
        <Card className="py-1">
          <ul className="divide-y divide-border">
            {m.files.map((f) => (
              <li key={f.id} className="flex items-center gap-2 py-2">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => assetsApi.openFile(f.id).catch(say)}>
                  <div className="truncate text-body font-medium text-primary">{f.filename}</div>
                  <div className="truncate text-caption text-muted-foreground">{[KIND[f.kind], f.assetName, f.docDate ? day(f.docDate) : "", f.note].filter(Boolean).join(" · ")}</div>
                </button>
                {f.amount != null && <span className="shrink-0 text-body tabular text-foreground">{rupees(f.amount)}</span>}
                {canRemove && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if ((await askConfirm(`Remove ${f.filename} from this page?`))) void assetsApi.removeFile(f.id).then(onChanged).catch(say); }}>Remove</Button>}
              </li>
            ))}
          </ul>
          {total > 0 && <div className="flex justify-between border-t border-border py-2 text-body font-semibold text-foreground"><span>Total on these papers</span><span className="tabular">{rupees(total)}</span></div>}
        </Card>
      )}
    </div>
  );
}

const EVENT: Record<string, string> = { CREATED: "Added", EDITED: "Changed", ASSIGNED: "Given", REASSIGNED: "Moved", RETURNED: "Returned", STATUS: "Condition", BREAKDOWN: "Breakdown", MAINTENANCE: "Maintenance done", REPAIR: "Repaired", PART_FITTED: "Part fitted", PART_REMOVED: "Part taken out", FITTED_IN: "Fitted", MOVED: "Moved", COST_APPROVED: "Cost approved", RAISED: "Raised by management", DELETED: "Deleted" };

export function History({ events }: { events: AssetEvent[] }) {
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => (
        <li key={e.id} className="py-1.5">
          <div className="flex items-baseline justify-between gap-2"><span className="text-body text-foreground">{EVENT[e.type] ?? e.type}{e.toName ? ` → ${e.toName}` : ""}{e.fromName && !e.toName ? ` by ${e.fromName}` : ""}</span><span className="shrink-0 text-caption text-muted-foreground">{day(e.doneOn && e.type !== "COST_APPROVED" && e.type !== "RAISED" ? e.doneOn : e.createdAt)}</span></div>
          <div className="break-words text-caption text-muted-foreground">{[e.note?.replace(/^(HEALTHY|NOT_HEALTHY|MAINTENANCE_REQUIRED)/, (s) => STATUS_LABEL[s]).replace(/^(IN_USE|IN_STORE|IN_REPAIR|SCRAPPED)/, (s) => PLACEMENT[s]), e.cost != null ? rupees(e.cost) : "", e.performedBy ? `by ${e.performedBy}` : "", e.byName ? `entered by ${e.byName}` : ""].filter(Boolean).join(" · ")}</div>
        </li>
      ))}
    </ul>
  );
}
