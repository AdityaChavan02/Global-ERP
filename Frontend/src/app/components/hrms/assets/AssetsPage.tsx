import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus, ScanLine, Search } from "lucide-react";
import PageContainer from "../../shell/PageContainer";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Textarea } from "../../ui/textarea";
import { Combobox } from "../../ui/combobox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { notify } from "../../ui/notify";
import { useLiveRefresh } from "../../../hooks/useLiveRefresh";
import { AssetForm, ScanDialog, SHEET } from "./AssetDialogs";
import { AssetDetail } from "./AssetDetail";
import AttentionView from "./Attention";
import { assetsApi, CRITICALITY, PLACEMENT, STATUS_LABEL, STATUS_VARIANT, day, rupees, isDue, todayKey, type Asset, type Consumable, type CostLine, type Meta } from "./assetsApi";

const say = (e: unknown) => notify.error(e instanceof Error ? e.message : "Something went wrong.");
const grid = "grid grid-cols-[minmax(0,1fr)] gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3";
const Empty = ({ children }: { children: React.ReactNode }) => <div className="rounded-card border border-dashed border-border p-8 text-center text-body text-muted-foreground">{children}</div>;
const Stat = ({ label, value }: { label: string; value: React.ReactNode }) => <div className="rounded-card border border-border bg-card p-3"><div className="text-caption text-muted-foreground">{label}</div><div className="text-section font-semibold tabular text-foreground">{value}</div></div>;

function AssetCard({ a, onOpen, parts = 0, inside }: { a: Asset; onOpen: () => void; parts?: number; inside?: string }) {
  return (
    <button type="button" onClick={onOpen} className="min-w-0 rounded-card border border-border bg-card p-3 text-left transition hover:border-primary/50">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-body font-semibold text-foreground">{a.name}</div>
          <div className="truncate text-caption text-muted-foreground">{a.code} · {a.department ?? "No department"}</div>
        </div>
        <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status]}</Badge>
      </div>
      <div className="mt-1 truncate text-caption text-muted-foreground">
        {inside ? `Inside ${inside}` : a.assignedName ? `With ${a.assignedName}` : a.placement && a.placement !== "IN_USE" ? PLACEMENT[a.placement] : "Not with anyone"}
        {a.nextMaintenanceOn ? ` · next maintenance ${day(a.nextMaintenanceOn)}` : ""}
      </div>
      {(a.criticality === "A" || parts > 0) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {a.criticality === "A" && <Badge variant="critical">{CRITICALITY.A.label}</Badge>}
          {parts > 0 && <Badge variant="secondary">{parts} part{parts > 1 ? "s" : ""} inside</Badge>}
        </div>
      )}
    </button>
  );
}

function Filters({ meta, f, set }: { meta: Meta; f: Record<string, string>; set: (k: string, v: string) => void }) {
  const all = (label: string) => [{ value: "ALL", label }];
  return (
    <div className="grid gap-2 @xl:grid-cols-4">
      <div className="relative"><Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-8" placeholder="Search name, ID, person" value={f.q} onChange={(e) => set("q", e.target.value)} aria-label="Search assets" /></div>
      <Combobox value={f.department} onChange={(v) => set("department", v)} options={[...all("All departments"), ...meta.departments.map((d) => ({ value: d, label: d }))]} placeholder="Department" aria-label="Department" />
      <Combobox value={f.category} onChange={(v) => set("category", v)} options={[...all("All kinds"), ...meta.categories.map((c) => ({ value: c.key, label: c.label }))]} placeholder="Kind" aria-label="Kind" />
      <Combobox value={f.status} onChange={(v) => set("status", v)} options={[...all("Any condition"), ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} placeholder="Condition" aria-label="Condition" />
    </div>
  );
}

function Costs({ meta, onOpen }: { meta: Meta; onOpen: (id: string) => void }) {
  const [months, setMonths] = useState(6);
  const [data, setData] = useState<{ total: number; spentLastYear: number; data: CostLine[] } | null>(null);
  const [raise, setRaise] = useState<CostLine | null>(null);
  const [note, setNote] = useState("");
  const load = () => assetsApi.costs(months).then(setData).catch(say);
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [months]);
  const decide = async (l: CostLine, decision: "APPROVED" | "RAISED", why?: string) => {
    try { await assetsApi.costDecision(l.assetId, { decision, dueOn: l.dueOn, cost: l.cost, note: why }); notify.success(decision === "APPROVED" ? "Approved." : "Sent to HR and the department head."); setRaise(null); setNote(""); void load(); } catch (e) { say(e); }
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">{[3, 6, 12].map((m) => <Button key={m} size="sm" variant={months === m ? "default" : "outline"} onClick={() => setMonths(m)}>{m} months</Button>)}</div>
      <div className="grid grid-cols-2 gap-2"><Stat label={`Expected in ${months} months`} value={rupees(data?.total ?? 0)} /><Stat label="Spent on maintenance, last 12 months" value={rupees(data?.spentLastYear ?? 0)} /></div>
      {data && data.data.length === 0 && <Empty>Nothing is expected in this period.</Empty>}
      <ul className="space-y-2">
        {data?.data.map((l) => (
          <li key={`${l.assetId}${l.kind}${l.dueOn}`} className="rounded-card border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <button type="button" className="min-w-0 text-left" onClick={() => onOpen(l.assetId)}>
                <div className="truncate text-body font-semibold text-foreground">{l.name}</div>
                <div className="text-caption text-muted-foreground">{l.code} · {l.department ?? "No department"} · {l.kind === "MAINTENANCE" ? "Maintenance" : "Replacement"} {day(l.dueOn)}</div>
              </button>
              <div className="shrink-0 text-right"><div className="text-body font-semibold tabular text-foreground">{rupees(l.cost)}</div><div className="text-caption text-muted-foreground">{l.basis}</div></div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {l.overdue && <Badge variant="critical">Overdue</Badge>}
              {l.decision ? <Badge variant={l.decision === "RAISED" ? "warning" : "success"}>{l.decision === "RAISED" ? "Raised" : "Approved"}</Badge> : meta.me.senior && (
                <><Button size="sm" onClick={() => decide(l, "APPROVED")}>Approve</Button><Button size="sm" variant="outline" onClick={() => setRaise(l)}>Raise to HOD and HR</Button></>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!raise} onOpenChange={(o) => !o && setRaise(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Raise: {raise?.name}</DialogTitle></DialogHeader>
          <Label>What should be looked at</Label>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button disabled={!note.trim()} onClick={() => raise && decide(raise, "RAISED", note)}>Send</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Consumables({ meta, assets }: { meta: Meta; assets: Asset[] }) {
  const [rows, setRows] = useState<Consumable[] | null>(null);
  const [form, setForm] = useState<"new" | { item: Consumable; type: "IN" | "OUT" | "COUNT" } | null>(null);
  const [v, setV] = useState<Record<string, string>>({});
  const load = () => assetsApi.consumables().then((r) => setRows(r.data)).catch(say);
  useEffect(() => { void load(); }, []);
  useLiveRefresh(() => void load());
  const field = (k: string, label: string, type = "text") => <div><Label className="mb-1">{label}</Label><Input type={type} value={v[k] ?? ""} onChange={(e) => setV((p) => ({ ...p, [k]: e.target.value }))} /></div>;
  const save = async () => {
    try {
      if (form === "new") await assetsApi.addConsumable(v);
      else if (form) await assetsApi.move(form.item.id, { ...v, type: form.type });
      notify.success("Saved."); setForm(null); setV({}); void load();
    } catch (e) { say(e); }
  };
  const WORD = { IN: "Received", OUT: "Issue", COUNT: "Stock count" } as const;
  return (
    <div className="space-y-3">
      {meta.me.manage && <Button write size="sm" onClick={() => { setV({}); setForm("new"); }}><Plus className="h-3.5 w-3.5" /> Add item</Button>}
      {rows && rows.length === 0 && <Empty>Add things that get used up, such as cleaning liquid, and record what comes in and goes out.</Empty>}
      <div className={grid}>
        {rows?.map((c) => (
          <div key={c.id} className="space-y-2 rounded-card border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><div className="truncate text-body font-semibold text-foreground">{c.name}</div><div className="text-caption text-muted-foreground">{c.department ?? "Whole company"}{c.supplier ? ` · ${c.supplier}` : ""}</div></div>
              {c.low && <Badge variant="warning">Running low</Badge>}
            </div>
            <div className="text-section font-semibold tabular text-foreground">{c.stock} <span className="text-caption font-normal text-muted-foreground">{c.unit} · reorder at {c.reorderLevel}</span></div>
            <div className="text-caption text-muted-foreground">{c.usedPerMonth ? `About ${c.usedPerMonth} ${c.unit} a month · ${c.daysLeft} days left` : "No use recorded yet"}</div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => { setV({}); setForm({ item: c, type: "OUT" }); }}>Issue</Button>
              {meta.me.manage && <Button size="sm" variant="outline" onClick={() => { setV({}); setForm({ item: c, type: "IN" }); }}>Received</Button>}
              <Button size="sm" variant="outline" onClick={() => { setV({}); setForm({ item: c, type: "COUNT" }); }}>Count</Button>
              {meta.me.manage && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { if (window.confirm(`Remove ${c.name}?`)) void assetsApi.removeConsumable(c.id).then(load).catch(say); }}>Remove</Button>}
            </div>
          </div>
        ))}
      </div>
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className={SHEET}>
          <DialogHeader><DialogTitle>{form === "new" ? "Add item" : form ? `${WORD[form.type]}: ${form.item.name}` : ""}</DialogTitle></DialogHeader>
          {form === "new" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {field("name", "Name")}{field("unit", "Counted in (pieces, litres)")}
              <div><Label className="mb-1">Department</Label><Combobox value={v.department ?? ""} onChange={(x) => setV((p) => ({ ...p, department: x }))} options={meta.departments.map((d) => ({ value: d, label: d }))} placeholder="Whole company" /></div>
              {field("stock", "In stock now", "number")}{field("reorderLevel", "Reorder when it falls to", "number")}{field("unitCost", "Price of one (₹)", "number")}{field("supplier", "Bought from")}
            </div>
          ) : form && (
            <div className="space-y-2">
              {field("quantity", form.type === "COUNT" ? "How many are there now" : `How many (${form.item.unit})`, "number")}
              {form.type === "IN" && field("cost", "Bill amount (₹)", "number")}
              {form.type === "OUT" && <div><Label className="mb-1">Used on machine (optional)</Label><Combobox value={v.assetId ?? ""} onChange={(x) => setV((p) => ({ ...p, assetId: x }))} options={assets.map((a) => ({ value: a.id, label: `${a.name} · ${a.code}` }))} placeholder="Not on a machine" /></div>}
              {field("note", form.type === "OUT" ? "Given to / used where" : "Note")}
            </div>
          )}
          <Button disabled={form === "new" ? !v.name?.trim() : v.quantity === undefined || v.quantity === ""} onClick={save}>Save</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Assets: what the company owns, who holds what, maintenance, consumables and expected costs. */
export default function AssetsPage() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [rows, setRows] = useState<Asset[]>([]);
  const [error, setError] = useState("");
  // A notification links straight to one asset.
  const [params] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  const [form, setForm] = useState<Asset | "new" | null>(null);
  const [scanning, setScanning] = useState(false);
  const [version, setVersion] = useState(0);
  const [f, setF] = useState({ q: "", department: "ALL", category: "ALL", status: "ALL" });
  const load = () => assetsApi.list().then((r) => setRows(r.data)).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  useEffect(() => { assetsApi.meta().then(setMeta).catch((e) => setError(e instanceof Error ? e.message : "Could not load.")); void load(); }, []);
  useLiveRefresh(() => void load());
  const changed = () => { setVersion((v) => v + 1); void load(); };

  const q = f.q.trim().toLowerCase();
  const nameOf = new Map(rows.map((a) => [a.id, a.name]));
  const countInside = (id: string): number => rows.filter((x) => x.parentId === id).reduce((n, x) => n + 1 + countInside(x.id), 0);
  // Parts stay inside their machine's card; a search finds them wherever they are.
  const shown = rows.filter((a) => (q || (!a.parentId && a.placement !== "SCRAPPED")) && (f.department === "ALL" || a.department === f.department) && (f.category === "ALL" || a.category === f.category) && (f.status === "ALL" || a.status === f.status)
    && (!q || [a.name, a.code, a.barcode, a.assignedName].some((x) => x?.toLowerCase().includes(q))));
  const held = shown.filter((a) => a.assignedTo);
  const people = [...new Set(held.map((a) => a.assignedTo!))].map((id) => ({ id, items: held.filter((a) => a.assignedTo === id) })).sort((a, b) => (a.items[0].assignedName ?? "").localeCompare(b.items[0].assignedName ?? ""));
  const watches = !!meta && (meta.me.manage || meta.me.senior || meta.me.head);
  const due = rows.filter((a) => isDue(a) || a.status !== "HEALTHY").sort((a, b) => (a.nextMaintenanceOn ?? "9").localeCompare(b.nextMaintenanceOn ?? "9"));

  return (
    <PageContainer title="Assets">
      {error ? <Empty>{error}</Empty> : !meta ? <Empty>Loading...</Empty> : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setScanning(true)}><ScanLine className="h-4 w-4" /> Scan</Button>
            {meta.me.manage && <Button write variant="outline" onClick={() => setForm("new")}><Plus className="h-4 w-4" /> Add asset</Button>}
          </div>
          <Tabs defaultValue={watches ? "now" : "company"}>
            <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit [&>button]:h-7 [&>button]:flex-none">
              {watches && <TabsTrigger value="now">Needs attention</TabsTrigger>}
              <TabsTrigger value="company">Company assets</TabsTrigger>
              <TabsTrigger value="people">Employee assets</TabsTrigger>
              <TabsTrigger value="maint">Maintenance{due.length ? ` (${due.length})` : ""}</TabsTrigger>
              <TabsTrigger value="stock">Consumables</TabsTrigger>
              {(meta.me.manage || meta.me.senior) && <TabsTrigger value="costs">Costs</TabsTrigger>}
            </TabsList>
            {watches && <TabsContent value="now" className="mt-3"><AttentionView version={version} onOpen={setOpenId} /></TabsContent>}
            <TabsContent value="company" className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
                <Stat label="Assets" value={shown.length} /><Stat label="With people" value={held.length} />
                <Stat label="Not healthy" value={shown.filter((a) => a.status === "NOT_HEALTHY").length} /><Stat label="Need maintenance" value={shown.filter((a) => a.status === "MAINTENANCE_REQUIRED").length} />
              </div>
              <Filters meta={meta} f={f} set={(k, v) => setF((p) => ({ ...p, [k]: v }))} />
              {shown.length === 0 ? <Empty>{rows.length ? "Nothing matches." : "No assets yet."}</Empty> : <div className={grid}>{shown.map((a) => <AssetCard key={a.id} a={a} parts={countInside(a.id)} inside={a.parentId ? nameOf.get(a.parentId) : undefined} onOpen={() => setOpenId(a.id)} />)}</div>}
            </TabsContent>
            <TabsContent value="people" className="mt-3 space-y-3">
              <Filters meta={meta} f={f} set={(k, v) => setF((p) => ({ ...p, [k]: v }))} />
              {people.length === 0 && <Empty>No asset is with anyone.</Empty>}
              {people.map((p) => (
                <section key={p.id} className="space-y-2">
                  <h3 className="text-body font-semibold text-foreground">{p.items[0].assignedName} <span className="text-caption font-normal text-muted-foreground">{p.items.length} asset{p.items.length > 1 ? "s" : ""}</span></h3>
                  <div className={grid}>{p.items.map((a) => <AssetCard key={a.id} a={a} onOpen={() => setOpenId(a.id)} />)}</div>
                </section>
              ))}
            </TabsContent>
            <TabsContent value="maint" className="mt-3 space-y-3">
              {due.length === 0 && <Empty>Nothing is due or reported.</Empty>}
              <div className={grid}>
                {due.map((a) => (
                  <div key={a.id} className="space-y-1">
                    <AssetCard a={a} onOpen={() => setOpenId(a.id)} />
                    {a.nextMaintenanceOn && a.nextMaintenanceOn < todayKey() && <Badge variant="critical">Maintenance overdue</Badge>}
                  </div>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="stock" className="mt-3"><Consumables meta={meta} assets={rows} /></TabsContent>
            <TabsContent value="costs" className="mt-3"><Costs key={version} meta={meta} onOpen={setOpenId} /></TabsContent>
          </Tabs>
        </div>
      )}
      {openId && meta && <AssetDetail key={openId} id={openId} meta={meta} onClose={() => setOpenId(null)} onOpen={setOpenId} onChanged={changed} onEdit={(a) => { setOpenId(null); setForm(a); }} />}
      {form && meta && <AssetForm meta={meta} asset={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); changed(); }} />}
      {scanning && <ScanDialog onClose={() => setScanning(false)} onFound={(code) => { setScanning(false); setOpenId(code); }} />}
    </PageContainer>
  );
}

/** A person's own assets, with a way to say something is wrong. */
export function MyAssets() {
  const [rows, setRows] = useState<Asset[] | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [report, setReport] = useState<Asset | null>(null);
  const [status, setStatus] = useState("MAINTENANCE_REQUIRED");
  const [note, setNote] = useState("");
  const load = () => assetsApi.mine().then((r) => setRows(r.data)).catch((e) => { setRows([]); say(e); });
  useEffect(() => { void load(); assetsApi.meta().then(setMeta).catch(() => undefined); }, []);
  useLiveRefresh(() => void load());
  const send = async () => {
    if (!report) return;
    try { await assetsApi.status(report.id, { status, note }); notify.success("Saved."); setReport(null); setNote(""); void load(); } catch (e) { say(e); }
  };
  return (
    <PageContainer title="My Assets">
      {rows === null ? <Empty>Loading...</Empty> : rows.length === 0 ? <Empty>No assets are with you.</Empty> : (
        <ul className={grid}>
          {rows.map((a) => (
            <li key={a.id} className="space-y-2 rounded-card border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="truncate text-body font-semibold text-foreground">{a.name}</div><div className="text-caption text-muted-foreground">{a.code} · {meta?.categories.find((c) => c.key === a.category)?.label ?? ""}</div></div>
                <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status]}</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                {[["Given on", day(a.issueDate)], ["Warranty till", day(a.warrantyUntil)], ...Object.entries(a.details ?? {})].map(([k, v]) => (
                  <div key={k} className="min-w-0"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="break-words text-body text-foreground">{v}</dd></div>
                ))}
              </dl>
              {!!a.parts?.length && (
                <div className="min-w-0"><div className="text-caption text-muted-foreground">Inside it</div><div className="break-words text-body text-foreground">{a.parts.map((p) => p.name).join(", ")}</div></div>
              )}
              <Button size="sm" variant="outline" onClick={() => { setReport(a); setStatus("MAINTENANCE_REQUIRED"); setNote(""); }}>Report a problem</Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!report} onOpenChange={(o) => !o && setReport(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{report?.name}</DialogTitle></DialogHeader>
          <Label>Condition</Label>
          <Combobox value={status} onChange={setStatus} options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} placeholder="Condition" />
          <Label>{status === "HEALTHY" ? "Note (optional)" : "What is wrong"}</Label>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button disabled={status !== "HEALTHY" && !note.trim()} onClick={send}>Save</Button>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
