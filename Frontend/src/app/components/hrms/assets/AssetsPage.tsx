import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useIsMobile } from "../../ui/use-mobile";
import { QuickAdd } from "./QuickAdd";
import { AssetDashboard, CompanyAssets, EmployeeAssets, MaintenanceSchedule, ConsumablesView } from "./AssetViews";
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

const TITLES = { dashboard: "Asset Dashboard", company: "Company Assets", employees: "Employee Assets", maintenance: "Maintenance Schedule", consumables: "Consumables" } as const;
type View = keyof typeof TITLES;
const LINKS: [View, string, string][] = [["dashboard", "Dashboard", "/hrms/asset-register"], ["company", "Company", "/hrms/asset-register/company"], ["employees", "Employees", "/hrms/asset-register/employees"], ["maintenance", "Maintenance", "/hrms/asset-register/maintenance"], ["consumables", "Consumables", "/hrms/asset-register/consumables"]];

/** Assets: what the company owns, who holds what, maintenance, consumables and costs. Each has its own page in the Assets sidebar. */
export default function AssetsPage({ view = "dashboard" }: { view?: View }) {
  const phone = useIsMobile();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [rows, setRows] = useState<Asset[]>([]);
  const [error, setError] = useState("");
  // A notification links straight to one asset.
  const [params] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  const [form, setForm] = useState<Asset | "new" | null>(null);
  const [adding, setAdding] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [version, setVersion] = useState(0);
  const load = () => assetsApi.list().then((r) => setRows(r.data)).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  useEffect(() => { assetsApi.meta().then(setMeta).catch((e) => setError(e instanceof Error ? e.message : "Could not load.")); void load(); }, []);
  useLiveRefresh(() => void load());
  const changed = () => { setVersion((v) => v + 1); void load(); };

  return (
    <PageContainer title={TITLES[view]}>
      {error ? <Empty>{error}</Empty> : !meta ? <Empty>Loading...</Empty> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {meta.me.manage && <Button write onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add asset</Button>}
            {/* Scanning a label needs a camera, so it is on the phone only. */}
            {phone && <Button variant="outline" onClick={() => setScanning(true)}><ScanLine className="h-4 w-4" /> Scan</Button>}
          </div>
          {phone && (
            <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Assets">
              {LINKS.map(([k, label, to]) => <Link key={k} to={to} role="tab" aria-selected={view === k} className={`h-10 shrink-0 rounded-full px-4 text-label font-semibold leading-10 ${view === k ? "bg-primary text-primary-foreground" : "border border-border text-foreground"}`}>{label}</Link>)}
            </div>
          )}
          {view === "dashboard" && <AssetDashboard rows={rows} meta={meta} onOpen={setOpenId} version={version} />}
          {view === "company" && <CompanyAssets rows={rows} meta={meta} onOpen={setOpenId} />}
          {view === "employees" && <EmployeeAssets rows={rows} meta={meta} onOpen={setOpenId} />}
          {view === "maintenance" && <MaintenanceSchedule rows={rows} meta={meta} onOpen={setOpenId} version={version} />}
          {view === "consumables" && <ConsumablesView meta={meta} assets={rows} />}
        </div>
      )}
      {openId && meta && <AssetDetail key={openId} id={openId} meta={meta} onClose={() => setOpenId(null)} onOpen={setOpenId} onChanged={changed} onEdit={(a) => { setOpenId(null); setForm(a); }} />}
      {adding && meta && <QuickAdd meta={meta} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); changed(); }} onByHand={() => { setAdding(false); setForm("new"); }} />}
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
