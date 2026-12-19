import { useEffect, useMemo, useState, type ReactNode } from "react";
import { InsightsSection } from "../../ui/insights-section";
import { ChevronDown, ChevronRight, ExternalLink, FileText, Wrench } from "lucide-react";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../ui/table";
import { Bars } from "../../charts/kit";
import { useLiveRefresh } from "../../../hooks/useLiveRefresh";
import { SplitView, PanelHeader, Tiles, Bar, Who } from "../ReviewKit";
import { LogWork } from "./LogWork";
import { say } from "./AssetDialogs";
import { assetsApi, PLACEMENT, STATUS_LABEL, STATUS_VARIANT, day, downFor, rupees, type Asset, type AssetEvent, type MasterRow, type Machine, type Meta } from "./assetsApi";

/** Re-reads the clock every minute so "down for" keeps counting without a reload. */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(t); }, []);
  return now;
}

const condOf = (r: Pick<MasterRow, "status" | "downSince">) => (r.downSince ? "DOWN" : r.status);
const COND_LABEL: Record<string, string> = { ...STATUS_LABEL, DOWN: "Down" };

function Condition({ r, now }: { r: Pick<MasterRow, "status" | "downSince">; now: number }) {
  const c = condOf(r);
  if (c === "DOWN") return <Badge variant="critical">Down · {downFor(r.downSince, now)}</Badge>;
  return <Badge variant={STATUS_VARIANT[c] ?? "secondary"}>{COND_LABEL[c] ?? c}</Badge>;
}

/** A section that opens and closes. */
function Fold({ title, hint, open: start = false, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <section className="rounded-card border border-border">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
        {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
        <span className="min-w-0 flex-1 truncate text-label text-foreground">{title}</span>
        {hint && <span className="shrink-0 text-caption text-muted-foreground">{hint}</span>}
      </button>
      {open && <div className="border-t border-border px-3 py-2.5">{children}</div>}
    </section>
  );
}

const Fact = ({ k, v }: { k: string; v: ReactNode }) => <div className="min-w-0"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="break-words text-body text-foreground">{v || "—"}</dd></div>;
const Mini = ({ k, v }: { k: string; v: ReactNode }) => <div className="rounded-field border border-border bg-muted/40 px-2.5 py-2"><div className="text-caption text-muted-foreground">{k}</div><div className="text-label tabular text-foreground">{v}</div></div>;

const EVENT: Record<string, string> = { CREATED: "Added", EDITED: "Changed", ASSIGNED: "Given", REASSIGNED: "Moved", RETURNED: "Returned", STATUS: "Update", BREAKDOWN: "Stopped", MAINTENANCE: "Maintenance", REPAIR: "Repaired", PART_FITTED: "Part fitted", PART_REMOVED: "Part taken out", FITTED_IN: "Fitted", MOVED: "Moved", COST_APPROVED: "Cost approved", RAISED: "Raised" };

/** Everything about one asset in a side panel: how it is now, what it costs, what is inside, and its whole history. */
function AssetProfile({ id, incharge, meta, kind, now, onClose, onOpen, onMore }: { id: string; incharge?: string; meta: Meta; kind: (k: string) => string; now: number; onClose: () => void; onOpen: (id: string) => void; onMore: (id: string) => void }) {
  const [a, setA] = useState<(Asset & { events: AssetEvent[] }) | null>(null);
  const [m, setM] = useState<Machine | null>(null);
  const [log, setLog] = useState(false);
  const [error, setError] = useState("");
  const load = () => assetsApi.one(id).then(async (r) => { setA(r.data); setError(""); setM(await assetsApi.machine(r.data.id).catch(() => null)); }).catch((e) => setError(e instanceof Error ? e.message : "Not found."));
  useEffect(() => { setA(null); setM(null); void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);
  useLiveRefresh(() => void load());
  const stop = m?.breakdowns.find((b) => !b.restoredAt && b.stoppedWork);
  const cond = stop ? "DOWN" : a?.status;
  const stats = useMemo(() => new Map((m?.partStats ?? []).map((p) => [p.id, p])), [m]);
  const topParts = m?.parts.filter((p) => p.parentId === id) ?? [];
  const mayLog = !!a && (meta.me.manage || meta.me.head || !!m?.may.work || !!a.assignedTo);

  return (
    <>
      <PanelHeader title={a?.name ?? "Asset"} sub={a ? `${a.code}${a.department ? ` · ${a.department}` : ""} · ${kind(a.category)}` : ""} onClose={onClose} />
      {error && <div className="p-5 text-body text-crit">{error}</div>}
      {!a && !error && <div className="p-8 text-center text-muted-foreground">Loading...</div>}
      {a && (
        <div className="space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            {cond === "DOWN" ? <Badge variant="critical">Down · {downFor(stop!.stoppedAt, now)}</Badge> : <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status] ?? a.status}</Badge>}
            {a.placement !== "IN_USE" && <Badge variant="secondary">{PLACEMENT[a.placement]}</Badge>}
            {a.criticality === "A" && <Badge variant="critical">Work stops without it</Badge>}
          </div>
          {stop && <div className="rounded-card bg-crit-soft px-3 py-2 text-body text-crit"><strong>Stopped {downFor(stop.stoppedAt, now)} ago</strong> (since {day(stop.stoppedAt.slice(0, 10))}): {stop.problem}{stop.assetId !== a.id ? ` · in ${stop.assetName}` : ""}</div>}
          <div className="flex flex-wrap gap-2">
            {mayLog && <Button size="sm" onClick={() => setLog(true)}><Wrench className="h-3.5 w-3.5" /> Log work</Button>}
            <Button size="sm" variant="outline" onClick={() => onMore(a.id)}><ExternalLink className="h-3.5 w-3.5" /> Edit, give, label</Button>
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Fact k="In charge" v={incharge} />
            <Fact k="With" v={a.assignedName ?? (a.parentId ? "Part of another asset" : "Not with anyone")} />
            <Fact k="Bought" v={[day(a.purchaseDate), a.vendorName].filter((x) => x && x !== "—").join(" · ")} />
            <Fact k="Warranty till" v={day(a.warrantyUntil)} />
            <Fact k="Last maintenance" v={day(a.lastMaintenanceOn)} />
            <Fact k="Next due" v={day(a.nextMaintenanceOn)} />
          </dl>

          {m?.money && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <Mini k="Spent in total" v={rupees(m.money.spent)} />
                <Mini k="This financial year" v={rupees(m.money.thisYear)} />
                <Mini k="Next 12 months" v={rupees(m.money.next12)} />
                <Mini k="Stops, last year" v={m.downtime.count} />
                <Mini k="Hours stopped" v={m.downtime.hours} />
                <Mini k="Bought for" v={rupees(m.money.price)} />
              </div>
              {m.money.replaceWorthALook && <div className="rounded-card bg-warn-soft px-3 py-2 text-body text-warn">Repairs in the last year ({rupees(m.money.lastYear)}) are more than half the price of a new one.</div>}
              {m.monthly && m.monthly.some((x) => x.cost > 0) && (
                <div className="rounded-card border border-border p-3">
                  <div className="mb-1 text-label text-foreground">Spent on maintenance, by month</div>
                  <Bars data={m.monthly.map((x) => ({ name: new Date(`${x.month}-01T12:00:00`).toLocaleDateString("en-GB", { month: "short" }), cost: x.cost }))} xKey="name" series={[{ key: "cost", name: "Spent", tone: "amber" }]} format={(v) => rupees(v)} height={150} />
                </div>
              )}
            </>
          )}
          {!m?.money && m && <div className="grid grid-cols-2 gap-2"><Mini k="Stops, last year" v={m.downtime.count} /><Mini k="Hours stopped" v={m.downtime.hours} /></div>}

          <Fold title="Sub-components" hint={m ? `${m.parts.length}` : ""} open={!!topParts.length}>
            {!m || !m.parts.length ? <p className="text-caption text-muted-foreground">Nothing yet is recorded inside this.</p> : (
              <div className="space-y-2">
                {topParts.map((p) => {
                  const s = stats.get(p.id);
                  return (
                    <Fold key={p.id} title={p.name} hint={p.purchaseCost != null ? rupees(p.purchaseCost) : p.code}>
                      <div className="grid grid-cols-2 gap-2">
                        <Mini k="Code" v={p.code} />
                        <Mini k="Condition" v={STATUS_LABEL[p.status] ?? p.status} />
                        <Mini k="Fitted on" v={day(s?.fittedOn)} />
                        <Mini k="Bought from" v={s?.vendorName || "—"} />
                        <Mini k="Bought on" v={day(s?.purchaseDate)} />
                        <Mini k="Price" v={rupees(p.purchaseCost)} />
                        <Mini k="Spent on it since" v={rupees(s?.spent)} />
                        <Mini k="Stops · hours" v={`${s?.stops ?? 0} · ${s?.hoursDown ?? 0}`} />
                        <Mini k="Serial" v={p.serial || "—"} />
                        <Mini k="Invoices" v={s?.invoices ?? 0} />
                      </div>
                      {m.parts.some((x) => x.parentId === p.id) && <p className="mt-2 text-caption text-muted-foreground">Has {m.parts.filter((x) => x.parentId === p.id).length} part(s) of its own.</p>}
                      <Button size="sm" variant="ghost" className="mt-2" onClick={() => onOpen(p.id)}>Open its page <ChevronRight className="h-3.5 w-3.5" /></Button>
                    </Fold>
                  );
                })}
              </div>
            )}
          </Fold>

          {!!m?.retired.length && (
            <Fold title="Parts replaced earlier" hint={`${m.retired.length}`}>
              <ul className="divide-y divide-border">
                {m.retired.map((r) => (
                  <li key={r.id} className="py-2">
                    <div className="flex items-baseline justify-between gap-2"><button type="button" className="min-w-0 truncate text-left text-body font-medium text-primary" onClick={() => onOpen(r.id)}>{r.name} · {r.code}</button><span className="shrink-0 text-caption text-muted-foreground">{day(r.removedOn)}</span></div>
                    <div className="break-words text-caption text-muted-foreground">{[r.why?.replace(/^Taken out of [^:]*:? ?/, ""), r.vendorName ? `from ${r.vendorName}` : "", r.purchaseDate ? `bought ${day(r.purchaseDate)}` : "", r.purchaseCost != null ? rupees(r.purchaseCost) : "", `now ${PLACEMENT[r.placement]}`, r.invoices ? `${r.invoices} invoice(s)` : ""].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            </Fold>
          )}

          <Fold title="Maintenance and breakdown log" hint={m ? `${m.history.length}` : ""}>
            {!m || !m.history.length ? <p className="text-caption text-muted-foreground">No history yet.</p> : (
              <ul className="divide-y divide-border">
                {m.history.map((e) => (
                  <li key={e.id} className="py-1.5">
                    <div className="flex items-baseline justify-between gap-2"><span className="text-body text-foreground">{EVENT[e.type] ?? e.type}{e.assetId !== a.id ? ` · ${e.assetName}` : ""}</span><span className="shrink-0 text-caption text-muted-foreground">{day(e.doneOn ?? e.createdAt.slice(0, 10))}</span></div>
                    <div className="break-words text-caption text-muted-foreground">{[e.note?.replace(/^(HEALTHY|NOT_HEALTHY|MAINTENANCE_REQUIRED|UNDER_MAINTENANCE)/, (x) => STATUS_LABEL[x] ?? x), e.cost != null ? rupees(e.cost) : "", e.performedBy ? `by ${e.performedBy}` : "", e.byName ? `entered by ${e.byName}` : ""].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            )}
          </Fold>

          {m?.may.money && (
            <Fold title="Invoices and papers" hint={`${m.files.length}`}>
              {!m.files.length ? <p className="text-caption text-muted-foreground">No papers yet.</p> : (
                <ul className="divide-y divide-border">
                  {m.files.map((f) => (
                    <li key={f.id} className="flex items-center gap-2 py-2">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => assetsApi.openFile(f.id).catch(say)}><div className="truncate text-body text-primary">{f.filename}</div><div className="truncate text-caption text-muted-foreground">{[f.assetId !== a.id ? f.assetName : "", f.docDate ? day(f.docDate) : ""].filter(Boolean).join(" · ")}</div></button>
                      {f.amount != null && <span className="shrink-0 text-body tabular">{rupees(f.amount)}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </Fold>
          )}
        </div>
      )}
      {log && a && <LogWork asset={a} onClose={() => setLog(false)} onDone={() => { setLog(false); void load(); }} />}
    </>
  );
}

/** The Asset Master: every asset in one searchable table. Opening one shows its full record in a panel beside the list. */
export function AssetMaster({ meta, onMore, version }: { meta: Meta; onMore: (id: string) => void; version: number }) {
  const [rows, setRows] = useState<MasterRow[] | null>(null);
  const [showMoney, setShowMoney] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState(""); const [dept, setDept] = useState("ALL"); const [cat, setCat] = useState("ALL"); const [cond, setCond] = useState("ALL"); const [who, setWho] = useState("ALL");
  const [parts, setParts] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow();
  const load = () => assetsApi.master().then((r) => { setRows(r.data); setShowMoney(r.money); setError(""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  useEffect(() => { void load(); }, [version]);
  useLiveRefresh(() => void load());

  const kind = (k: string) => meta.categories.find((c) => c.key === k)?.label ?? k;
  const all = rows ?? [];
  const nameOf = new Map(all.map((r) => [r.id, r.name]));
  const people = [...new Map(all.filter((r) => r.incharge).map((r) => [r.incharge!.empno, r.incharge!.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const needle = q.trim().toLowerCase();
  const shown = all.filter((r) => (parts || needle || !r.parentId) && r.placement !== "SCRAPPED" || (needle && r.placement === "SCRAPPED"))
    .filter((r) => (dept === "ALL" || r.department === dept) && (cat === "ALL" || r.category === cat) && (who === "ALL" || r.incharge?.empno === who)
      && (cond === "ALL" || condOf(r) === cond) && (!needle || [r.name, r.code, r.incharge?.name, r.assignedName, r.vendorName, r.department].some((x) => x?.toLowerCase().includes(needle))));
  const down = shown.filter((r) => r.downSince).length;
  const under = shown.filter((r) => !r.downSince && r.status === "UNDER_MAINTENANCE").length;
  const overdue = shown.filter((r) => r.nextMaintenanceOn && r.nextMaintenanceOn < new Date().toLocaleDateString("en-CA")).length;
  const spentYear = shown.reduce((t, r) => t + (r.spentYear ?? 0), 0);
  const filtersOn = q || dept !== "ALL" || cat !== "ALL" || cond !== "ALL" || who !== "ALL";

  const table = (
    <>
      <InsightsSection id="assets-master">
      <div className="space-y-4">
      <Tiles items={[
        { label: "Assets", value: shown.length },
        { label: "Down now", value: down, tone: down ? "text-crit" : undefined },
        { label: "Under maintenance", value: under, tone: under ? "text-warn" : undefined },
        showMoney ? { label: "Spent this year", value: rupees(spentYear), hint: `${overdue} maintenance overdue` } : { label: "Maintenance waiting longest", value: overdue },
      ]} />
      </div>
      </InsightsSection>
      <Bar search={q} onSearch={setQ} placeholder="Search name, code, person or seller"
        onClear={filtersOn ? () => { setQ(""); setDept("ALL"); setCat("ALL"); setCond("ALL"); setWho("ALL"); } : undefined}
        selects={[
          { id: "dept", label: "Department", value: dept, onChange: setDept, options: [{ value: "ALL", label: "All departments" }, ...meta.departments.map((d) => ({ value: d, label: d }))] },
          { id: "cat", label: "Kind", value: cat, onChange: setCat, options: [{ value: "ALL", label: "All kinds" }, ...meta.categories.map((c) => ({ value: c.key, label: c.label }))] },
          { id: "cond", label: "Condition", value: cond, onChange: setCond, options: [{ value: "ALL", label: "Any condition" }, { value: "HEALTHY", label: "Healthy" }, { value: "NOT_HEALTHY", label: "Not healthy" }, { value: "UNDER_MAINTENANCE", label: "Under maintenance" }, { value: "DOWN", label: "Down" }, { value: "MAINTENANCE_REQUIRED", label: "Needs maintenance" }] },
          { id: "who", label: "In charge", value: who, onChange: setWho, options: [{ value: "ALL", label: "Anyone" }, ...people.map(([value, label]) => ({ value, label }))] },
        ]}>
        <label className="flex h-11 items-center gap-2 text-body text-foreground"><input type="checkbox" checked={parts} onChange={(e) => setParts(e.target.checked)} /> Show parts too</label>
      </Bar>
      {error ? <div className="rounded-xl border border-dashed border-border p-10 text-center text-crit">{error}</div>
        : rows === null ? <div className="p-10 text-center text-muted-foreground">Loading...</div>
        : shown.length === 0 ? <div className="rounded-xl border border-dashed border-border p-10 text-center text-body text-muted-foreground">{all.length ? "Nothing matches." : "No assets yet. Use Add asset and drop in an invoice."}</div> : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader><TableRow><TableHead>Asset</TableHead><TableHead>Department</TableHead><TableHead>In charge</TableHead><TableHead>Condition</TableHead><TableHead>Last maintenance</TableHead><TableHead>Next due</TableHead>{showMoney && <TableHead className="text-right">Spent this year</TableHead>}</TableRow></TableHeader>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id} className={`cursor-pointer ${openId === r.id ? "bg-primary/5" : ""}`} onClick={() => setOpenId(r.id)}>
                    <TableCell><Who name={r.name} sub={r.parentId ? `${r.code} · inside ${nameOf.get(r.parentId) ?? "an asset"}` : `${r.code} · ${kind(r.category)}${r.parts ? ` · ${r.parts} part${r.parts > 1 ? "s" : ""}` : ""}`} /></TableCell>
                    <TableCell className="text-body">{r.department ?? "—"}</TableCell>
                    <TableCell className="text-body">{r.incharge?.name ?? "—"}</TableCell>
                    <TableCell><Condition r={r} now={now} />{r.downWhat && <div className="mt-0.5 max-w-[220px] truncate text-caption text-muted-foreground" title={r.downWhat}>{r.downWhat}</div>}</TableCell>
                    <TableCell className="whitespace-nowrap text-body">{day(r.lastMaintenanceOn)}</TableCell>
                    <TableCell className={`whitespace-nowrap text-body ${r.nextMaintenanceOn && r.nextMaintenanceOn < new Date().toLocaleDateString("en-CA") ? "font-semibold text-crit" : ""}`}>{day(r.nextMaintenanceOn)}</TableCell>
                    {showMoney && <TableCell className="text-right text-body tabular">{rupees(r.spentYear)}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
    </>
  );

  return (
    <SplitView panel={openId ? <AssetProfile key={openId} id={openId} incharge={all.find((r) => r.id === openId)?.incharge?.name} meta={meta} kind={kind} now={now} onClose={() => setOpenId(null)} onOpen={setOpenId} onMore={onMore} /> : null}>
      {table}
    </SplitView>
  );
}
