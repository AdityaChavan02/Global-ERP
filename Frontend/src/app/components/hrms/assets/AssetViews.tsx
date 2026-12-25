import { useEffect, useState, type ReactNode } from "react";
import { InsightsSection } from "../../ui/insights-section";
import { Plus } from "lucide-react";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Textarea } from "../../ui/textarea";
import { Combobox } from "../../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../ui/table";
import { notify } from "../../ui/notify";
import { Bars, Donut } from "../../charts/kit";
import { useLiveRefresh } from "../../../hooks/useLiveRefresh";
import { Tiles, Bar, Who } from "../ReviewKit";
import AttentionView from "./Attention";
import { SHEET } from "./AssetDialogs";
import { assetsApi, PLACEMENT, STATUS_LABEL, STATUS_VARIANT, day, rupees, isDue, todayKey, type Asset, type Attention, type Consumable, type CostLine, type Meta } from "./assetsApi";

import { askConfirm } from "../../ui/confirm-dialog";
const say = (e: unknown) => notify.error(e instanceof Error ? e.message : "Something went wrong.");
const Card = ({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) => (
  <div className={`rounded-xl border border-border bg-card p-5 ${className}`}><div className="mb-2 text-section font-semibold text-foreground">{title}</div>{children}</div>
);
const Empty = ({ children }: { children: ReactNode }) => <div className="rounded-xl border border-dashed border-border p-10 text-center text-body text-muted-foreground">{children}</div>;
const count = (rows: Asset[], key: (a: Asset) => string | null | undefined) => {
  const m = new Map<string, number>();
  for (const a of rows) { const k = key(a) || "Not set"; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
};
const money = (m: Meta) => m.me.manage || m.me.senior;
const monthKey = (d: string) => d.slice(0, 7);
const monthShort = (ym: string) => new Date(`${ym}-01T12:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
const lastMonths = (n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (n - 1 - i)); return d.toLocaleDateString("en-CA").slice(0, 7); });
type Extra = { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] };

function Filter({ meta, q, setQ, dept, setDept, extra }: { meta: Meta; q: string; setQ: (v: string) => void; dept: string; setDept: (v: string) => void; extra?: Extra[] }) {
  return (
    <Bar search={q} onSearch={setQ} placeholder="Search name, ID, serial or person" onClear={q || dept !== "ALL" ? () => { setQ(""); setDept("ALL"); } : undefined}
      selects={[{ id: "dept", label: "Department", value: dept, onChange: setDept, options: [{ value: "ALL", label: "All departments" }, ...meta.departments.map((d) => ({ value: d, label: d }))] }, ...(extra ?? [])]} />
  );
}

const holder = (a: Asset) => (a.assignedName ? `With ${a.assignedName}` : a.placement !== "IN_USE" ? PLACEMENT[a.placement] : "Company");
const statusCell = (a: Asset) => <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status]}</Badge>;
const healthData = (rows: Asset[]) => ["HEALTHY", "MAINTENANCE_REQUIRED", "UNDER_MAINTENANCE", "NOT_HEALTHY"].map((s) => ({ name: STATUS_LABEL[s], value: rows.filter((a) => a.status === s).length, tone: (s === "HEALTHY" ? "green" : s === "NOT_HEALTHY" ? "rose" : "amber") as "green" | "rose" | "amber" })).filter((d) => d.value);

/** The numbers first, as on the HR Dashboard; managers only. */
export function AssetDashboard({ rows, meta, onOpen, version }: { rows: Asset[]; meta: Meta; onOpen: (id: string) => void; version: number }) {
  const live = rows.filter((a) => a.placement !== "SCRAPPED");
  const kind = (k: string) => meta.categories.find((c) => c.key === k)?.label ?? k;
  const [att, setAtt] = useState<Attention | null>(null);
  const [cost, setCost] = useState<{ total: number; spentLastYear: number } | null>(null);
  useEffect(() => {
    assetsApi.attention().then(setAtt).catch(() => setAtt(null));
    if (money(meta)) assetsApi.costs(6).then(setCost).catch(() => setCost(null));
  }, [meta, version]);
  const value = live.reduce((t, a) => t + (a.purchaseCost ?? 0), 0);
  const overdue = live.filter((a) => a.nextMaintenanceOn && a.nextMaintenanceOn < todayKey()).length;
  const unhealthy = live.filter((a) => a.status !== "HEALTHY").length;
  const warrantySoon = live.filter((a) => a.warrantyUntil && a.warrantyUntil >= todayKey() && a.warrantyUntil <= new Date(Date.now() + 60 * 86_400_000).toLocaleDateString("en-CA"));
  const byKind = count(live, (a) => kind(a.category)).slice(0, 8);
  const byDept = count(live, (a) => a.department).slice(0, 8);
  const bought = lastMonths(12).map((m) => ({ name: monthShort(m), spend: live.filter((a) => a.purchaseDate && monthKey(a.purchaseDate) === m).reduce((t, a) => t + (a.purchaseCost ?? 0), 0) }));
  const forecast = (att?.months ?? []).map((m) => ({ name: monthShort(m.month), maintenance: m.maintenance, replacement: m.replacement }));
  const recent = [...live].sort((a, b) => (b.purchaseDate ?? "").localeCompare(a.purchaseDate ?? "")).slice(0, 8);
  const needs = att ? att.down.length + att.overdue.length + att.low.length : 0;
  return (
    <div className="space-y-4">
      <InsightsSection id="assets-dashboard">
      <div className="space-y-4">
      <Tiles items={[
        { label: "Assets", value: live.length, hint: `${live.filter((a) => a.assignedTo).length} with employees` },
        { label: "Need attention", value: needs || unhealthy, tone: needs || unhealthy ? "text-warn" : "text-good", hint: `${overdue} maintenance overdue` },
        money(meta) ? { label: "Value bought", value: rupees(value), hint: `${warrantySoon.length} warranties end within 60 days` } : { label: "Warranty ending", value: warrantySoon.length, hint: "within 60 days" },
        money(meta) && cost ? { label: "Maintenance, next 6 months", value: rupees(cost.total), hint: `${rupees(cost.spentLastYear)} spent last 12 months` } : { label: "Maintenance overdue", value: overdue, tone: overdue ? "text-crit" : "text-good" },
      ]} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card title="Condition of assets" className="lg:col-span-2"><Donut data={healthData(live)} center={{ value: String(live.length), label: "assets" }} height={210} /></Card>
        <Card title="By kind" className="lg:col-span-3">{byKind.length ? <Bars data={byKind} xKey="name" series={[{ key: "value", name: "Assets", tone: "indigo" }]} layout="vertical" yWidth={150} height={Math.max(200, byKind.length * 32)} /> : <Empty>No assets yet.</Empty>}</Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Assets by department">{byDept.length ? <Bars data={byDept} xKey="name" series={[{ key: "value", name: "Assets", tone: "teal" }]} height={220} /> : <Empty>No departments yet.</Empty>}</Card>
        {money(meta)
          ? <Card title="Bought, last 12 months"><Bars data={bought} xKey="name" series={[{ key: "spend", name: "Spent", tone: "violet" }]} format={(v) => rupees(v)} height={220} yWidth={70} /></Card>
          : <Card title="Warranty ending soon">{warrantySoon.length ? <ul className="divide-y divide-border">{warrantySoon.slice(0, 6).map((a) => <li key={a.id}><button type="button" className="flex w-full justify-between py-2 text-left text-body" onClick={() => onOpen(a.id)}><span>{a.name}</span><span className="text-muted-foreground">{day(a.warrantyUntil)}</span></button></li>)}</ul> : <Empty>None in the next 60 days.</Empty>}</Card>}
      </div>
      {money(meta) && forecast.length > 0 && (
        <Card title="To budget for maintenance and replacement, next 12 months">
          <Bars data={forecast} xKey="name" stacked legend format={(v) => rupees(v)} height={220} yWidth={70} series={[{ key: "maintenance", name: "Maintenance", tone: "amber" }, { key: "replacement", name: "Replacement", tone: "rose" }]} />
        </Card>
      )}
      </div>
      </InsightsSection>
      <Card title="Recently bought">
        <Table>
          <TableHeader><TableRow><TableHead>Asset</TableHead><TableHead>Kind</TableHead><TableHead>Department</TableHead><TableHead>With</TableHead><TableHead>Bought</TableHead>{money(meta) && <TableHead className="text-right">Price</TableHead>}</TableRow></TableHeader>
          <TableBody>
            {recent.map((a) => (
              <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                <TableCell><Who name={a.name} sub={a.code} /></TableCell><TableCell>{kind(a.category)}</TableCell><TableCell>{a.department ?? "-"}</TableCell><TableCell>{holder(a)}</TableCell><TableCell>{day(a.purchaseDate)}</TableCell>{money(meta) && <TableCell className="text-right tabular">{rupees(a.purchaseCost)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {recent.length === 0 && <p className="py-6 text-center text-muted-foreground">Nothing yet added yet. Use Add asset and drop in an invoice.</p>}
      </Card>
      <div><h2 className="mb-2 text-section font-semibold text-foreground">Needs attention</h2><AttentionView version={version} onOpen={onOpen} /></div>
    </div>
  );
}

export function CompanyAssets({ rows, meta, onOpen }: { rows: Asset[]; meta: Meta; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(""); const [dept, setDept] = useState("ALL"); const [cat, setCat] = useState("ALL"); const [st, setSt] = useState("ALL");
  const kind = (k: string) => meta.categories.find((c) => c.key === k)?.label ?? k;
  const nameOf = new Map(rows.map((a) => [a.id, a.name]));
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((a) => (needle || (!a.parentId && a.placement !== "SCRAPPED")) && (dept === "ALL" || a.department === dept) && (cat === "ALL" || a.category === cat) && (st === "ALL" || a.status === st)
    && (!needle || [a.name, a.code, a.barcode, a.assignedName, a.vendorName].some((x) => x?.toLowerCase().includes(needle))));
  const value = shown.reduce((t, a) => t + (a.purchaseCost ?? 0), 0);
  return (
    <div className="space-y-4">
      <InsightsSection id="assets-company">
      <div className="space-y-4">
      <Tiles items={[
        { label: "Assets", value: shown.length },
        { label: "With employees", value: shown.filter((a) => a.assignedTo).length },
        { label: "Not healthy", value: shown.filter((a) => a.status === "NOT_HEALTHY").length, tone: "text-crit" },
        money(meta) ? { label: "Value bought", value: rupees(value) } : { label: "Need maintenance", value: shown.filter((a) => a.status === "MAINTENANCE_REQUIRED").length, tone: "text-warn" },
      ]} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card title="By kind" className="lg:col-span-3"><Bars data={count(shown, (a) => kind(a.category)).slice(0, 8)} xKey="name" series={[{ key: "value", name: "Assets", tone: "indigo" }]} height={200} /></Card>
        <Card title="Condition" className="lg:col-span-2"><Donut data={healthData(shown)} center={{ value: String(shown.length), label: "assets" }} height={200} /></Card>
      </div>
      </div>
      </InsightsSection>
      <Filter meta={meta} q={q} setQ={setQ} dept={dept} setDept={setDept} extra={[
        { id: "cat", label: "Kind", value: cat, onChange: setCat, options: [{ value: "ALL", label: "All kinds" }, ...meta.categories.map((c) => ({ value: c.key, label: c.label }))] },
        { id: "st", label: "Condition", value: st, onChange: setSt, options: [{ value: "ALL", label: "Any condition" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))] },
      ]} />
      {shown.length === 0 ? <Empty>{rows.length ? "Nothing matches." : "No assets yet. Use Add asset and drop in an invoice."}</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Asset</TableHead><TableHead>Kind</TableHead><TableHead>Department</TableHead><TableHead>With</TableHead><TableHead>Condition</TableHead><TableHead>Bought</TableHead><TableHead>Warranty</TableHead><TableHead>Next maintenance</TableHead>{money(meta) && <TableHead className="text-right">Price</TableHead>}</TableRow></TableHeader>
            <TableBody>
              {shown.map((a) => (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                  <TableCell><Who name={a.name} sub={a.parentId ? `${a.code} · inside ${nameOf.get(a.parentId) ?? "a machine"}` : a.code} /></TableCell>
                  <TableCell>{kind(a.category)}</TableCell><TableCell>{a.department ?? "-"}</TableCell><TableCell>{holder(a)}</TableCell><TableCell>{statusCell(a)}</TableCell>
                  <TableCell className="whitespace-nowrap">{day(a.purchaseDate)}</TableCell><TableCell className="whitespace-nowrap">{day(a.warrantyUntil)}</TableCell><TableCell className="whitespace-nowrap">{day(a.nextMaintenanceOn)}</TableCell>
                  {money(meta) && <TableCell className="text-right tabular">{rupees(a.purchaseCost)}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export function EmployeeAssets({ rows, meta, onOpen }: { rows: Asset[]; meta: Meta; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(""); const [dept, setDept] = useState("ALL");
  const kind = (k: string) => meta.categories.find((c) => c.key === k)?.label ?? k;
  const live = rows.filter((a) => a.placement !== "SCRAPPED" && !a.parentId);
  const held = live.filter((a) => a.assignedTo);
  const needle = q.trim().toLowerCase();
  const shown = held.filter((a) => (dept === "ALL" || a.department === dept) && (!needle || [a.name, a.code, a.assignedName].some((x) => x?.toLowerCase().includes(needle)))).sort((a, b) => (a.assignedName ?? "").localeCompare(b.assignedName ?? ""));
  const top = (() => { const m = new Map<string, number>(); for (const a of shown) m.set(a.assignedName ?? "", (m.get(a.assignedName ?? "") ?? 0) + 1); return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8); })();
  return (
    <div className="space-y-4">
      <InsightsSection id="assets-employees">
      <div className="space-y-4">
      <Tiles items={[
        { label: "Assets with employees", value: shown.length }, { label: "Employees holding assets", value: new Set(shown.map((a) => a.assignedTo)).size },
        { label: "Not healthy", value: shown.filter((a) => a.status !== "HEALTHY").length, tone: "text-warn" },
        { label: "Kept by the company", value: live.length - held.length },
      ]} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card title="Who holds the most" className="lg:col-span-3"><Bars data={top} xKey="name" series={[{ key: "value", name: "Assets", tone: "teal" }]} layout="vertical" yWidth={140} height={Math.max(180, top.length * 32)} /></Card>
        <Card title="With employees or not" className="lg:col-span-2"><Donut data={[{ name: "With employees", value: held.length, tone: "indigo" as const }, { name: "With the company", value: live.length - held.length, tone: "slate" as const }].filter((d) => d.value)} center={{ value: String(live.length), label: "assets" }} height={200} /></Card>
      </div>
      </div>
      </InsightsSection>
      <Filter meta={meta} q={q} setQ={setQ} dept={dept} setDept={setDept} />
      {shown.length === 0 ? <Empty>No asset is with anyone.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Department</TableHead><TableHead>Asset</TableHead><TableHead>Kind</TableHead><TableHead>Given on</TableHead><TableHead>Condition</TableHead><TableHead>Warranty</TableHead></TableRow></TableHeader>
            <TableBody>
              {shown.map((a) => (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                  <TableCell><Who name={a.assignedName ?? "-"} sub={a.assignedTo} /></TableCell><TableCell>{a.department ?? "-"}</TableCell>
                  <TableCell><span className="block font-medium text-foreground">{a.name}</span><span className="block text-caption text-muted-foreground">{a.code}</span></TableCell>
                  <TableCell>{kind(a.category)}</TableCell><TableCell className="whitespace-nowrap">{day(a.issueDate)}</TableCell><TableCell>{statusCell(a)}</TableCell><TableCell className="whitespace-nowrap">{day(a.warrantyUntil)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function Costs({ meta, onOpen, version }: { meta: Meta; onOpen: (id: string) => void; version: number }) {
  const [data, setData] = useState<{ total: number; spentLastYear: number; data: CostLine[] } | null>(null);
  const [raise, setRaise] = useState<CostLine | null>(null);
  const [note, setNote] = useState("");
  const load = () => assetsApi.costs(6).then(setData).catch(() => setData(null));
  useEffect(() => { void load(); }, [version]);
  const decide = async (l: CostLine, decision: "APPROVED" | "RAISED", why?: string) => {
    try { await assetsApi.costDecision(l.assetId, { decision, dueOn: l.dueOn, cost: l.cost, note: why }); notify.success(decision === "APPROVED" ? "Approved." : "Sent to HR and the department head."); setRaise(null); setNote(""); void load(); } catch (e) { say(e); }
  };
  if (!data || data.data.length === 0) return null;
  return (
    <div className="space-y-2">
      <h2 className="text-section font-semibold text-foreground">Expected costs, next 6 months <span className="ml-2 text-body font-normal text-muted-foreground">{rupees(data.total)}</span></h2>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Asset</TableHead><TableHead>For</TableHead><TableHead>Due</TableHead><TableHead className="text-right">Cost</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {data.data.map((l) => (
              <TableRow key={`${l.assetId}${l.kind}${l.dueOn}`}>
                <TableCell><button type="button" className="text-left" onClick={() => onOpen(l.assetId)}><span className="block font-medium text-foreground">{l.name}</span><span className="block text-caption text-muted-foreground">{l.code} · {l.department ?? "No department"}</span></button></TableCell>
                <TableCell>{l.kind === "MAINTENANCE" ? "Maintenance" : "Replacement"}</TableCell>
                <TableCell className="whitespace-nowrap">{day(l.dueOn)} {l.overdue && <Badge variant="critical">Overdue</Badge>}</TableCell>
                <TableCell className="text-right tabular">{rupees(l.cost)}</TableCell>
                <TableCell className="text-right">{l.decision ? <Badge variant={l.decision === "RAISED" ? "warning" : "success"}>{l.decision === "RAISED" ? "Raised" : "Approved"}</Badge> : meta.me.senior && <span className="inline-flex gap-1.5"><Button size="sm" onClick={() => decide(l, "APPROVED")}>Approve</Button><Button size="sm" variant="outline" onClick={() => setRaise(l)}>Raise</Button></span>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!raise} onOpenChange={(o) => !o && setRaise(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Raise: {raise?.name}</DialogTitle></DialogHeader>
          <Label>What should be looked at</Label><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button disabled={!note.trim()} onClick={() => raise && decide(raise, "RAISED", note)}>Send</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function MaintenanceSchedule({ rows, meta, onOpen, version }: { rows: Asset[]; meta: Meta; onOpen: (id: string) => void; version: number }) {
  const [q, setQ] = useState(""); const [dept, setDept] = useState("ALL"); const [when, setWhen] = useState("ALL");
  const live = rows.filter((a) => a.placement !== "SCRAPPED");
  const stateOf = (a: Asset) => (a.nextMaintenanceOn && a.nextMaintenanceOn < todayKey() ? "OVERDUE" : isDue(a) || a.status !== "HEALTHY" ? "SOON" : a.nextMaintenanceOn ? "LATER" : "NONE");
  const needle = q.trim().toLowerCase();
  const withPlan = live.filter((a) => a.nextMaintenanceOn || a.status !== "HEALTHY");
  const shown = withPlan.filter((a) => (dept === "ALL" || a.department === dept) && (when === "ALL" || stateOf(a) === when) && (!needle || [a.name, a.code, a.assignedName].some((x) => x?.toLowerCase().includes(needle))))
    .sort((a, b) => (a.nextMaintenanceOn ?? "9").localeCompare(b.nextMaintenanceOn ?? "9"));
  const n = (s: string) => withPlan.filter((a) => stateOf(a) === s).length;
  const none = live.filter((a) => !a.nextMaintenanceOn && !a.maintenanceDays).length;
  const byMonth = (() => { const m = new Map<string, number>(); for (const a of withPlan) if (a.nextMaintenanceOn) m.set(monthKey(a.nextMaintenanceOn), (m.get(monthKey(a.nextMaintenanceOn)) ?? 0) + 1); return [...m].sort().slice(0, 12).map(([k, value]) => ({ name: monthShort(k), value })); })();
  return (
    <div className="space-y-4">
      <InsightsSection id="assets-maintenance">
      <div className="space-y-4">
      <Tiles items={[
        { label: "Overdue", value: n("OVERDUE"), tone: n("OVERDUE") ? "text-crit" : "text-good" }, { label: "Due this week or reported", value: n("SOON"), tone: n("SOON") ? "text-warn" : "text-foreground" },
        { label: "Scheduled later", value: n("LATER") }, { label: "No schedule set", value: none, hint: "give the asset a gap in days" },
      ]} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card title="Due, month by month" className="lg:col-span-3"><Bars data={byMonth} xKey="name" series={[{ key: "value", name: "Assets due", tone: "amber" }]} height={200} /></Card>
        <Card title="Where things stand" className="lg:col-span-2"><Donut data={[{ name: "Overdue", value: n("OVERDUE"), tone: "rose" as const }, { name: "Due soon", value: n("SOON"), tone: "amber" as const }, { name: "Scheduled", value: n("LATER"), tone: "green" as const }].filter((d) => d.value)} center={{ value: String(withPlan.length), label: "tracked" }} height={200} /></Card>
      </div>
      </div>
      </InsightsSection>
      <Filter meta={meta} q={q} setQ={setQ} dept={dept} setDept={setDept} extra={[{ id: "when", label: "Status", value: when, onChange: setWhen, options: [{ value: "ALL", label: "All" }, { value: "OVERDUE", label: "Overdue" }, { value: "SOON", label: "Due soon" }, { value: "LATER", label: "Scheduled" }] }]} />
      {shown.length === 0 ? <Empty>Nothing yet is due or reported.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Asset</TableHead><TableHead>Department</TableHead><TableHead>With</TableHead><TableHead>Every</TableHead><TableHead>Last done</TableHead><TableHead>Next due</TableHead><TableHead>Status</TableHead>{money(meta) && <TableHead className="text-right">Cost each time</TableHead>}</TableRow></TableHeader>
            <TableBody>
              {shown.map((a) => {
                const s = stateOf(a);
                return (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                    <TableCell><Who name={a.name} sub={a.code} /></TableCell><TableCell>{a.department ?? "-"}</TableCell><TableCell>{holder(a)}</TableCell>
                    <TableCell>{a.maintenanceDays ? `${a.maintenanceDays} days` : "-"}</TableCell><TableCell className="whitespace-nowrap">{day(a.lastMaintenanceOn)}</TableCell><TableCell className="whitespace-nowrap">{day(a.nextMaintenanceOn)}</TableCell>
                    <TableCell>{s === "OVERDUE" ? <Badge variant="critical">Overdue</Badge> : s === "SOON" ? <Badge variant="warning">{a.status !== "HEALTHY" ? STATUS_LABEL[a.status] : "Due soon"}</Badge> : <Badge variant="success">Scheduled</Badge>}</TableCell>
                    {money(meta) && <TableCell className="text-right tabular">{rupees(a.maintenanceCost)}</TableCell>}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {money(meta) && <Costs meta={meta} onOpen={onOpen} version={version} />}
    </div>
  );
}

export function ConsumablesView({ meta, assets }: { meta: Meta; assets: Asset[] }) {
  const [rows, setRows] = useState<Consumable[] | null>(null);
  const [form, setForm] = useState<"new" | { item: Consumable; type: "IN" | "OUT" | "COUNT" } | null>(null);
  const [v, setV] = useState<Record<string, string>>({});
  const [q, setQ] = useState(""); const [dept, setDept] = useState("ALL");
  const load = () => assetsApi.consumables().then((r) => setRows(r.data)).catch(say);
  useEffect(() => { void load(); }, []);
  useLiveRefresh(() => void load());
  const field = (k: string, label: string, type = "text") => <div><Label className="mb-1">{label}</Label><Input type={type} value={v[k] ?? ""} onChange={(e) => setV((p) => ({ ...p, [k]: e.target.value }))} /></div>;
  const save = async () => {
    try {
      if (form === "new") await assetsApi.addConsumable(v); else if (form) await assetsApi.move(form.item.id, { ...v, type: form.type });
      notify.success("Saved."); setForm(null); setV({}); void load();
    } catch (e) { say(e); }
  };
  const WORD = { IN: "Received", OUT: "Issue", COUNT: "Stock count" } as const;
  const list = rows ?? [];
  const needle = q.trim().toLowerCase();
  const shown = list.filter((c) => (dept === "ALL" || c.department === dept) && (!needle || `${c.name} ${c.supplier ?? ""}`.toLowerCase().includes(needle)));
  const low = shown.filter((c) => c.low);
  const stockValue = shown.reduce((t, c) => t + c.stock * (c.unitCost ?? 0), 0);
  const runway = shown.filter((c) => c.daysLeft != null).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)).slice(0, 8).map((c) => ({ name: c.name, value: c.daysLeft ?? 0 }));
  return (
    <div className="space-y-4">
      <InsightsSection id="assets-consumables">
      <div className="space-y-4">
      <Tiles items={[
        { label: "Items", value: shown.length }, { label: "Running low", value: low.length, tone: low.length ? "text-warn" : "text-good" },
        { label: "Stock value", value: rupees(stockValue) }, { label: "Used per month", value: shown.reduce((t, c) => t + (c.usedPerMonth || 0), 0), hint: "units across all items" },
      ]} />
      {runway.length > 0 && <Card title="Days of stock left"><Bars data={runway} xKey="name" series={[{ key: "value", name: "Days", tone: "teal" }]} colorBy={(r) => (Number(r.value) < 15 ? "rose" : Number(r.value) < 30 ? "amber" : "green")} layout="vertical" yWidth={150} height={Math.max(180, runway.length * 32)} /></Card>}
      </div>
      </InsightsSection>
      <Bar search={q} onSearch={setQ} placeholder="Search item or supplier" onClear={q || dept !== "ALL" ? () => { setQ(""); setDept("ALL"); } : undefined}
        selects={[{ id: "d", label: "Department", value: dept, onChange: setDept, options: [{ value: "ALL", label: "All" }, ...meta.departments.map((d) => ({ value: d, label: d }))] }]}>
        {meta.me.manage && <Button write className="h-11" onClick={() => { setV({}); setForm("new"); }}><Plus className="h-4 w-4" /> Add item</Button>}
      </Bar>
      {rows && shown.length === 0 ? <Empty>Add things that get used up, such as cleaning liquid, and record what comes in and goes out.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Department</TableHead><TableHead>In stock</TableHead><TableHead>Reorder at</TableHead><TableHead>Use per month</TableHead><TableHead>Days left</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {shown.map((c) => (
                <TableRow key={c.id}>
                  <TableCell><span className="block font-medium text-foreground">{c.name} {c.low && <Badge variant="warning">Running low</Badge>}</span><span className="block text-caption text-muted-foreground">{c.supplier ?? ""}</span></TableCell>
                  <TableCell>{c.department ?? "Whole company"}</TableCell><TableCell className="tabular font-semibold">{c.stock} <span className="font-normal text-muted-foreground">{c.unit}</span></TableCell>
                  <TableCell className="tabular">{c.reorderLevel}</TableCell><TableCell className="tabular">{c.usedPerMonth || "-"}</TableCell><TableCell className="tabular">{c.daysLeft ?? "-"}</TableCell>
                  <TableCell className="text-right"><span className="inline-flex flex-wrap justify-end gap-1.5">
                    <Button size="sm" onClick={() => { setV({}); setForm({ item: c, type: "OUT" }); }}>Issue</Button>
                    {meta.me.manage && <Button size="sm" variant="outline" onClick={() => { setV({}); setForm({ item: c, type: "IN" }); }}>Received</Button>}
                    <Button size="sm" variant="outline" onClick={() => { setV({}); setForm({ item: c, type: "COUNT" }); }}>Count</Button>
                    {meta.me.manage && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if ((await askConfirm(`Remove ${c.name}?`))) void assetsApi.removeConsumable(c.id).then(load).catch(say); }}>Remove</Button>}
                  </span></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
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
