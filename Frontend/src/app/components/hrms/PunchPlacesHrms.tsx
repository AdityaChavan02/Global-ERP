import { Fragment, useCallback, useEffect, useState } from "react";
import { InsightsSection } from "../ui/insights-section";
import { ExternalLink, AlertTriangle, ArrowDownLeft, ArrowUpRight, MapPin, Clock, ChevronRight, Fingerprint, Hourglass, ShieldAlert, Footprints, CircleSlash, type LucideIcon } from "lucide-react";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { usePeople } from "../../utils/reportingManager";
import { isMeasured } from "../../utils/measured";
import { Bars, Donut, Trend } from "../charts/kit";
import { TableToolbar } from "../ui/table-toolbar";
import PageContainer from "../shell/PageContainer";
import SpotMap from "../ui/spot-map";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";

interface Punch {
  id: string; name: string; employee_id: string; at: string; result: string; reason: string | null; face_distance: number | null; has_picture: boolean;
  proof: { direction?: "IN" | "OUT"; lat: number; lng: number; accuracy: number; note: string; warnings: string[]; place: string | null; address: string | null; nearby: { name: string; kind: string; meters: number }[] } | null;
}
interface Attempt { id: string; name: string; empNo: string; at: string; kind: "FAIL" | "NO_PUNCH"; step: string | null; message: string | null; device: string | null }
interface Visit { id: string; name: string; empNo: string; at: string; outAt: string | null; place: string | null; note: string; minutes: number | null; gapMinutes?: number | null; outBy: "Phone" | "Device" | null; back: "IN" | "OUT" | "LEFT" | "LOST" | null }
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const spent = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const STATE: Record<string, string> = { RECORDED: "Counted", APPROVED: "Approved", FLAGGED: "Waiting for HR", DECLINED: "Not counted" };

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
const dayTitle = (iso: string) => {
  const today = dayOf(new Date().toISOString()), yesterday = dayOf(new Date(Date.now() - 86_400_000).toISOString());
  const d = new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return dayOf(iso) === today ? `Today, ${d}` : dayOf(iso) === yesterday ? `Yesterday, ${d}` : d;
};
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const TONE: Record<string, string> = { RECORDED: "bg-good-soft text-good", APPROVED: "bg-good-soft text-good", FLAGGED: "bg-warn-soft text-warn", DECLINED: "bg-crit-soft text-crit" };
type View = "all" | "waiting" | "warnings" | "outside" | "failed";

/** Where each phone punch was made, and how long a person stayed at an outside place. HR, finance and senior management see
 *  everyone with the pictures; a department head sees their own people without them. */
export default function PunchPlacesHrms() {
  const { people } = usePeople();
  const deptOf = new Map(people.map((p) => [p.empNo, p.department]));
  const [rows, setRows] = useState<Punch[] | null>(null);
  const [canDecide, setCanDecide] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [pictures, setPictures] = useState(false);
  const [mapsKey, setMapsKey] = useState<string | null>(null);
  const [found, setFound] = useState<{ address: string | null; nearby: { name: string; kind: string; meters: number }[]; available: boolean } | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("30");
  const [direction, setDirection] = useState("ALL");
  const [state, setState] = useState("ALL");
  const [groupBy, setGroupBy] = useState("day");

  const load = useCallback(async () => {
    try { const r = await request<{ punches: Punch[]; canDecide: boolean; visits: Visit[]; attempts: Attempt[]; pictures: boolean; mapsKey: string | null }>("/phone-punch/proof?days=30"); setMapsKey(r.mapsKey); setRows(r.punches); setVisits(r.visits ?? []); setAttempts(r.attempts ?? []); setPictures(!!r.pictures); setCanDecide(r.canDecide); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(load);

  const open = rows?.find((r) => r.id === openId) ?? null;
  useEffect(() => {
    setPicture(null);
    setFound(null);
    // The address is asked of Google each time a punch is opened, and not kept.
    if (openId) request<NonNullable<typeof found>>(`/phone-punch/proof/${openId}/place`, { method: "POST" }).then(setFound).catch(() => setFound({ address: null, nearby: [], available: false }));
    if (!openId || !rows?.find((r) => r.id === openId)?.has_picture) return;
    request<{ picture: string }>(`/phone-punch/proof/${openId}/picture`).then((r) => setPicture(r.picture)).catch(() => {});
    // The picture is fetched once for each punch opened; every view is recorded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const act = async (work: () => Promise<unknown>, said: string) => {
    try { await work(); notify.success(said); await load(); } catch (e) { notify.error(e instanceof Error ? e.message : "Could not do that."); }
  };
  const decide = (id: string, decision: "APPROVED" | "REJECTED") =>
    act(() => request(`/phone-punch/admin/log/${id}/decide`, { method: "POST", body: JSON.stringify({ decision }) }), decision === "APPROVED" ? "Approved and counted." : "Not counted.");

  const visitOf = new Map(visits.map((v) => [v.id, v]));
  const short = (p: Punch) => {
    const t = p.proof?.place || p.proof?.address;
    return t ? (p.proof?.place ? t : t.split(",").slice(0, 2).join(",").trim()) : p.proof ? "Away from the office" : "Not readable";
  };
  const where = (p: Punch) => p.proof?.place || p.proof?.address || (p.proof ? "Away from the office" : "Not readable");

  const since = Date.now() - Number(period) * 86_400_000;
  const inPeriod = (iso: string) => (period === "0" ? dayOf(iso) === dayOf(new Date().toISOString()) : new Date(iso).getTime() >= since);
  const needle = search.trim().toLowerCase();
  const base = (rows ?? []).filter((p) => inPeriod(p.at)
    && (direction === "ALL" || p.proof?.direction === direction)
    && (state === "ALL" || p.result === state)
    && (!needle || [p.name, p.employee_id, where(p), p.proof?.note].some((v) => v?.toLowerCase().includes(needle))));
  const tries = attempts.filter((a) => inPeriod(a.at) && (!needle || [a.name, a.empNo, a.message].some((v) => v?.toLowerCase().includes(needle))));
  const matches: Record<Exclude<View, "failed">, (p: Punch) => boolean> = {
    all: () => true,
    waiting: (p) => p.result === "FLAGGED",
    warnings: (p) => !!p.proof?.warnings.length,
    outside: (p) => visitOf.has(p.id),
  };
  const shown = view === "failed" ? [] : base.filter(matches[view]);
  const tiles: { id: View; label: string; count: number; icon: LucideIcon; chip: string }[] = [
    { id: "all", label: "Punches", count: base.length, icon: Fingerprint, chip: "bg-primary/10 text-primary" },
    { id: "waiting", label: "Waiting for HR", count: base.filter(matches.waiting).length, icon: Hourglass, chip: "bg-warn-soft text-warn" },
    { id: "warnings", label: "With warnings", count: base.filter(matches.warnings).length, icon: ShieldAlert, chip: "bg-crit-soft text-crit" },
    { id: "outside", label: "Outside visits", count: base.filter(matches.outside).length, icon: Footprints, chip: "bg-good-soft text-good" },
    { id: "failed", label: "Did not finish", count: tries.length, icon: CircleSlash, chip: "bg-muted text-muted-foreground" },
  ];
  // Numbers about the period: only real departments (senior management is not measured), whatever the tiles or search show.
  const counted = base.filter((p) => isMeasured(deptOf.get(p.employee_id)));
  const countedVisits = counted.map((p) => visitOf.get(p.id)).filter((v): v is Visit => !!v);
  const closed = countedVisits.filter((v) => v.minutes !== null && v.minutes >= 0);
  const outMin = closed.reduce((t, v) => t + (v.minutes ?? 0), 0);
  const longest = closed.reduce((m, v) => Math.max(m, v.minutes ?? 0), 0);
  const roll = (key: (p: Punch, v: Visit) => string) => {
    const m = new Map<string, number>();
    for (const p of counted) { const v = visitOf.get(p.id); if (v && v.minutes !== null && v.minutes >= 0) m.set(key(p, v), (m.get(key(p, v)) ?? 0) + v.minutes); }
    return [...m].map(([name, minutes]) => ({ name, hours: Math.round((minutes / 60) * 10) / 10 })).sort((a, b) => b.hours - a.hours).slice(0, 8);
  };
  const hoursByDept = roll((p) => deptOf.get(p.employee_id) || "No department");
  const hoursByPerson = roll((p) => p.name);
  const perDay = new Map<string, number>();
  for (const p of counted) perDay.set(dayOf(p.at), (perDay.get(dayOf(p.at)) ?? 0) + 1);
  const dayData = [...perDay].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([d, n]) => ({ day: new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), punches: n }));
  const resultData = Object.entries(STATE).map(([k, name]) => ({ name, value: counted.filter((p) => p.result === k).length, tone: (k === "FLAGGED" ? "amber" : k === "DECLINED" ? "rose" : "green") as "amber" | "rose" | "green" })).filter((d) => d.value > 0);
  const peopleOut = new Set(countedVisits.map((v) => v.empNo)).size;
  const groups = new Map<string, { title: string; items: Punch[] }>();
  for (const p of shown) {
    const k = groupBy === "day" ? dayOf(p.at) : p.employee_id;
    const g = groups.get(k) ?? { title: groupBy === "day" ? dayTitle(p.at) : p.name, items: [] };
    g.items.push(p);
    groups.set(k, g);
  }
  const filtersOn = [period !== "30", direction !== "ALL", state !== "ALL"].filter(Boolean).length;

  return (
    <PageContainer title="Punch Places">
      {error && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
      {!rows && !error && <p className="py-12 text-center text-muted-foreground">Loading...</p>}
      {rows && (
        <div className="space-y-4">
          <InsightsSection id="punch-places">
          <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {tiles.map((t) => (
              <button key={t.id} type="button" aria-pressed={view === t.id} onClick={() => setView(t.id)}
                className={`last:col-span-2 sm:last:col-span-1 rounded-xl border bg-card p-4 text-left shadow-[0_1px_1px_rgb(0_0_0/0.05)] transition-all hover:shadow-md active:scale-[0.99] ${view === t.id ? "border-primary ring-1 ring-primary" : "border-border"}`}>
                <span className="flex items-start justify-between gap-2">
                  <span className="text-section font-semibold leading-none tabular text-foreground">{t.count}</span>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.chip}`}><t.icon className="h-[18px] w-[18px]" aria-hidden /></span>
                </span>
                <span className="mt-2 block text-label font-semibold text-foreground">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {([
              ["Time outside", outMin ? spent(outMin) : "0 h 00 m", `across ${closed.length} visit${closed.length === 1 ? "" : "s"}`],
              ["Average visit", closed.length ? spent(Math.round(outMin / closed.length)) : "-", "per outside visit"],
              ["Longest stay", longest ? spent(longest) : "-", "at one place"],
              ["People out", String(peopleOut), "made an outside visit"],
              ["Not closed", String(countedVisits.length - closed.length), "no leaving time yet"],
            ] as const).map(([label, value, hint]) => (
              <div key={label} className="rounded-card border border-border bg-card p-3">
                <div className="text-caption text-muted-foreground">{label}</div>
                <div className="mt-1 text-section font-semibold tabular text-foreground">{value}</div>
                <div className="text-caption text-muted-foreground">{hint}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-3">
            <div className="rounded-card border border-border bg-card p-4">
              <div className="mb-1 text-label text-foreground">Hours outside, by department</div>
              {hoursByDept.length === 0 ? <p className="py-6 text-center text-caption text-muted-foreground">No finished visits yet.</p> : <Bars data={hoursByDept} xKey="name" series={[{ key: "hours", name: "Hours", tone: "teal" }]} format={(v) => `${v} h`} layout="vertical" yWidth={110} height={Math.max(160, hoursByDept.length * 30)} />}
            </div>
            <div className="rounded-card border border-border bg-card p-4">
              <div className="mb-1 text-label text-foreground">Most time outside, by person</div>
              {hoursByPerson.length === 0 ? <p className="py-6 text-center text-caption text-muted-foreground">No finished visits yet.</p> : <Bars data={hoursByPerson} xKey="name" series={[{ key: "hours", name: "Hours", tone: "indigo" }]} format={(v) => `${v} h`} layout="vertical" yWidth={110} height={Math.max(160, hoursByPerson.length * 30)} />}
            </div>
            <div className="rounded-card border border-border bg-card p-4">
              <div className="mb-1 text-label text-foreground">Punches by result</div>
              {resultData.length === 0 ? <p className="py-6 text-center text-caption text-muted-foreground">No punches.</p> : <Donut data={resultData} center={{ value: String(counted.length), label: "punches" }} height={160} />}
            </div>
          </div>
          {dayData.length > 1 && (
            <div className="rounded-card border border-border bg-card p-4">
              <div className="mb-1 text-label text-foreground">Punches by day</div>
              <Trend data={dayData} xKey="day" series={[{ key: "punches", name: "Punches", tone: "indigo" }]} height={150} />
            </div>
          )}
          </div>
          </InsightsSection>

          <TableToolbar
            search={search}
            onSearch={setSearch}
            searchPlaceholder="Search name, place or note"
            activeFilterCount={filtersOn}
            onClearFilters={() => { setPeriod("30"); setDirection("ALL"); setState("ALL"); }}
            filterFields={[
              { id: "period", label: "When", kind: "select", value: period, onChange: setPeriod, options: [{ value: "0", label: "Today" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }] },
              { id: "direction", label: "Direction", kind: "select", value: direction, onChange: setDirection, options: [{ value: "ALL", label: "In and out" }, { value: "IN", label: "In only" }, { value: "OUT", label: "Out only" }] },
              { id: "state", label: "Result", kind: "select", value: state, onChange: setState, options: [{ value: "ALL", label: "Any result" }, ...Object.entries(STATE).map(([value, label]) => ({ value, label }))] },
            ]}
            group={view === "failed" ? undefined : { value: groupBy, onChange: setGroupBy, options: [{ value: "day", label: "Day" }, { value: "person", label: "Person" }] }}
          />

          {view === "failed" ? (
            tries.length === 0 ? <Empty text="Everything went through in this period." /> : (
              <ul className="grid gap-2 lg:grid-cols-2">
                {tries.map((a) => (
                  <li key={a.id} className="rounded-card border border-warn/40 bg-warn-soft px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-body font-semibold text-foreground" translate="no">{a.name}</span>
                      <span className="shrink-0 text-caption text-muted-foreground">{when(a.at)}</span>
                    </div>
                    {a.kind === "FAIL"
                      ? <p className="text-caption text-foreground break-words"><span className="font-semibold">The system reported a problem{a.step ? ` (${a.step})` : ""}:</span> {a.message}</p>
                      : <p className="text-caption text-foreground">Phone punch was opened, but no punch followed.</p>}
                    {a.device && <p className="mt-1 truncate text-caption text-muted-foreground" title={a.device}>{a.device}</p>}
                  </li>
                ))}
              </ul>
            )
          ) : shown.length === 0 ? (
            <Empty text={rows.length === 0 ? "No phone punches in the last 30 days." : "No punches match."} />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>When</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Time at place</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...groups].map(([key, g]) => (
                    <Fragment key={key}>
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <TableCell colSpan={8} className="py-1.5 text-label font-semibold text-foreground">
                          <span translate={groupBy === "person" ? "no" : undefined}>{g.title}</span>
                          <span className="ml-2 text-caption font-normal text-muted-foreground tabular">{g.items.length}</span>
                        </TableCell>
                      </TableRow>
                      {g.items.map((p) => {
                        const v = visitOf.get(p.id);
                        const out = p.proof?.direction === "OUT";
                        const gap = v?.gapMinutes != null && v.gapMinutes > 0 ? v.gapMinutes : null;
                        return (
                          <TableRow key={p.id} onClick={() => setOpenId(p.id)} className="cursor-pointer">
                            <TableCell>
                              <span className="flex items-center gap-2.5">
                                <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-caption font-semibold text-primary">{initials(p.name)}</span>
                                <span className="min-w-0">
                                  <span className="block truncate text-body font-medium text-foreground" translate="no">{p.name}</span>
                                  <span className="block font-mono text-caption text-muted-foreground">{p.employee_id}</span>
                                </span>
                              </span>
                            </TableCell>
                            <TableCell className="text-body text-foreground">{deptOf.get(p.employee_id) || "-"}</TableCell>
                            <TableCell className="whitespace-nowrap">
                              <span className="flex items-center gap-1.5">
                                {p.proof?.direction && (
                                  <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-caption font-semibold ${out ? "bg-muted text-foreground" : "bg-primary/10 text-primary"}`}>
                                    {out ? <ArrowUpRight className="size-3" /> : <ArrowDownLeft className="size-3" />}{out ? "Out" : "In"}
                                  </span>
                                )}
                                <span className="tabular text-body text-foreground">{groupBy === "day" ? clock(p.at) : when(p.at)}</span>
                              </span>
                            </TableCell>
                            <TableCell className="max-w-[240px]">
                              <span className="flex items-start gap-1.5 text-body text-foreground" translate="no" title={where(p)}>
                                <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /><span className="line-clamp-2">{short(p)}</span>
                              </span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {v ? (
                                <span className="inline-flex items-center gap-1 text-body">
                                  <Clock className="size-3.5 text-muted-foreground" />
                                  <span className="font-semibold tabular">{v.minutes === null ? "Not closed" : spent(v.minutes)}</span>
                                </span>
                              ) : <span className="text-muted-foreground">-</span>}
                            </TableCell>
                            <TableCell><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-caption font-medium ${TONE[p.result] ?? "bg-muted text-foreground"}`}>{STATE[p.result] ?? p.result}</span></TableCell>
                            <TableCell className="min-w-[200px] max-w-[300px] text-caption text-muted-foreground">
                              {p.proof?.note && <span className="block break-words text-foreground" translate="no">{p.proof.note}</span>}
                              {v?.outAt && <span className="block">{v.back === "IN" ? "Next punch" : v.back === "LEFT" ? "Left the place" : v.back === "LOST" ? "Location went off" : "Out"} {clock(v.outAt)} ({v.outBy})</span>}
                              {v && !v.outAt && <span className="block">No out punch yet</span>}
                              {gap && <span className={`block ${gap > 45 ? "font-semibold text-warn" : ""}`}>{spent(gap)} before next punch{gap > 45 ? ": worth asking" : ""}</span>}
                              {p.proof?.warnings.length ? <span className="mt-0.5 flex items-center gap-1 font-medium text-warn"><AlertTriangle className="size-3.5" />{p.proof.warnings.length} warning{p.proof.warnings.length > 1 ? "s" : ""}</span> : null}
                            </TableCell>
                            <TableCell><ChevronRight className="size-4 text-muted-foreground" /></TableCell>
                          </TableRow>
                        );
                      })}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {open && (
            <>
              <DialogHeader><DialogTitle translate="no">{open.name}, {when(open.at)}</DialogTitle></DialogHeader>
              {open.proof && <SpotMap key={open.id} lat={open.proof.lat} lng={open.proof.lng} mapKey={mapsKey} className="h-64" />}
              {open.proof && (
                <div className="space-y-2 text-caption text-foreground">
                  {!found ? <p className="text-muted-foreground">Asking Google Maps...</p> : (
                    <>
                      <p translate="no">{found.address ?? open.proof.address ?? (found.available ? "No street address for this spot." : "Google Maps did not answer.")}</p>
                      {found.nearby.length > 0 && (
                        <div><p className="font-semibold">Companies and places near this spot</p>
                          <ul translate="no">{found.nearby.map((n) => <li key={n.name + n.meters}>{n.name} ({n.kind}, {n.meters} m)</li>)}</ul></div>
                      )}
                      {found.available && <p className="text-muted-foreground" translate="no">Google Maps</p>}
                    </>
                  )}
                  <p className="text-muted-foreground">Accurate to about {Math.round(open.proof.accuracy)} m.</p>
                  {open.proof.note && <p><span className="font-semibold">They wrote: </span><span translate="no">{open.proof.note}</span></p>}
                  {open.proof.warnings.length > 0 && <ul className="rounded-field border border-warn/40 bg-warn-soft px-3 py-2">{open.proof.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                  <div className="flex flex-wrap gap-2">
                    <a className="inline-flex items-center gap-1 text-primary underline" href={`https://www.google.com/maps/search/companies/@${open.proof.lat},${open.proof.lng},19z`} target="_blank" rel="noopener noreferrer">See companies around it on Google Maps</a>
                    <a className="inline-flex items-center gap-1 text-primary underline" href={`https://www.google.com/maps?q=${open.proof.lat},${open.proof.lng}&z=18`} target="_blank" rel="noopener noreferrer">Open this spot in Google Maps <ExternalLink className="w-3.5 h-3.5" /></a>
                  </div>
                </div>
              )}
              {!pictures ? null : open.has_picture
                ? picture ? <img src={`data:image/jpeg;base64,${picture}`} alt="Picture taken at the punch" className="mx-auto w-40 rounded-field border border-border" /> : <p className="text-center text-caption text-muted-foreground">Loading picture...</p>
                : <p className="text-center text-caption text-muted-foreground">The picture has been removed.</p>}
              {canDecide && (
                <div className="flex justify-end gap-2">
                  {open.result === "FLAGGED" && <Button write onClick={() => decide(open.id, "APPROVED")}>Approve</Button>}
                  {["FLAGGED", "RECORDED", "APPROVED"].includes(open.result) && <Button write variant="outline" onClick={() => decide(open.id, "REJECTED")}>{open.result === "FLAGGED" ? "Decline" : "Not genuine: remove"}</Button>}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-card border border-dashed border-border py-12 text-center text-muted-foreground">{text}</p>;
}
