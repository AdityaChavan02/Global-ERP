import { useCallback, useEffect, useState } from "react";
import { ExternalLink, AlertTriangle, ArrowDownLeft, ArrowUpRight, MapPin, Clock, ChevronRight } from "lucide-react";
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
  const tiles: { id: View; label: string; count: number; tone: string }[] = [
    { id: "all", label: "Punches", count: base.length, tone: "text-primary" },
    { id: "waiting", label: "Waiting for HR", count: base.filter(matches.waiting).length, tone: "text-warn" },
    { id: "warnings", label: "With warnings", count: base.filter(matches.warnings).length, tone: "text-crit" },
    { id: "outside", label: "Outside visits", count: base.filter(matches.outside).length, tone: "text-foreground" },
    { id: "failed", label: "Did not finish", count: tries.length, tone: "text-warn" },
  ];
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {tiles.map((t) => (
              <button key={t.id} type="button" aria-pressed={view === t.id} onClick={() => setView(t.id)}
                className={`last:col-span-2 sm:last:col-span-1 rounded-card border bg-card px-4 py-3 text-left shadow-sm transition-fast hover:border-primary/40 ${view === t.id ? "border-primary ring-1 ring-primary" : "border-border"}`}>
                <span className="block text-caption text-muted-foreground">{t.label}</span>
                <span className={`block text-2xl font-bold tabular leading-tight ${t.count ? t.tone : "text-muted-foreground"}`}>{t.count}</span>
              </button>
            ))}
          </div>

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
            tries.length === 0 ? <Empty text="Nothing failed in this period." /> : (
              <ul className="grid gap-2 lg:grid-cols-2">
                {tries.map((a) => (
                  <li key={a.id} className="rounded-card border border-warn/40 bg-warn-soft px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-body font-semibold text-foreground" translate="no">{a.name}</span>
                      <span className="shrink-0 text-caption text-muted-foreground">{when(a.at)}</span>
                    </div>
                    {a.kind === "FAIL"
                      ? <p className="text-caption text-foreground break-words"><span className="font-semibold">The system reported a problem{a.step ? ` (${a.step})` : ""}:</span> {a.message}</p>
                      : <p className="text-caption text-foreground">Opened phone punch and no punch followed. No error was reported.</p>}
                    {a.device && <p className="mt-1 truncate text-[11px] text-muted-foreground" title={a.device}>{a.device}</p>}
                  </li>
                ))}
              </ul>
            )
          ) : shown.length === 0 ? (
            <Empty text={rows.length === 0 ? "No phone punches in the last 30 days." : "No punches match."} />
          ) : (
            [...groups].map(([key, g]) => (
              <section key={key} aria-label={g.title}>
                <h2 className="mb-1.5 flex items-baseline gap-2 text-label font-semibold text-foreground">
                  <span translate={groupBy === "person" ? "no" : undefined}>{g.title}</span>
                  <span className="text-caption font-normal text-muted-foreground tabular">{g.items.length}</span>
                </h2>
                <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card shadow-sm">
                  {g.items.map((p) => {
                    const v = visitOf.get(p.id);
                    const out = p.proof?.direction === "OUT";
                    return (
                      <li key={p.id}>
                        <button type="button" onClick={() => setOpenId(p.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-fast hover:bg-muted/50">
                          <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-caption font-semibold text-primary">{initials(p.name)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-body font-semibold text-foreground" translate="no">{p.name}</span>
                              {p.proof?.direction && (
                                <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${out ? "bg-muted text-foreground" : "bg-primary/10 text-primary"}`}>
                                  {out ? <ArrowUpRight className="size-3" /> : <ArrowDownLeft className="size-3" />}{out ? "Out" : "In"}
                                </span>
                              )}
                              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE[p.result] ?? "bg-muted text-foreground"}`}>{STATE[p.result] ?? p.result}</span>
                              {p.proof?.warnings.length ? <AlertTriangle className="size-4 text-warn" aria-label="Has warnings" /> : null}
                            </span>
                            <span className="mt-1 block break-words text-caption text-foreground" translate="no">
                              <MapPin className="mr-1 inline size-3.5 align-text-top text-muted-foreground" />{where(p)}
                            </span>
                            {p.proof?.note && <span className="block text-caption text-muted-foreground break-words" translate="no">{p.proof.note}</span>}
                            {v && (
                              <span className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-field bg-muted px-2.5 py-1 text-caption text-foreground">
                                <Clock className="size-3.5" />
                                <span className="font-semibold">Outside {v.minutes === null ? "not closed" : spent(v.minutes)}</span>
                                <span className="text-muted-foreground">{v.outAt ? `${v.back === "IN" ? "next punch" : v.back === "LEFT" ? "left the place" : v.back === "LOST" ? "location went off" : "out"} ${clock(v.outAt)} (${v.outBy})` : "no out punch"}</span>
                              </span>
                            )}
                            {v?.gapMinutes != null && v.gapMinutes > 0 && (
                              <span className={`mt-1 block text-caption ${v.gapMinutes > 45 ? "font-semibold text-warn" : "text-muted-foreground"}`}>
                                Then {spent(v.gapMinutes)} before the next punch{v.gapMinutes > 45 ? ". Long: worth asking." : "."}
                              </span>
                            )}
                          </span>
                          <span className="flex shrink-0 items-center gap-1 text-caption font-medium text-foreground tabular">
                            {groupBy === "day" ? clock(p.at) : when(p.at)}<ChevronRight className="size-4 text-muted-foreground" />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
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
                        <div><p className="font-semibold">Next to this spot</p>
                          <ul translate="no">{found.nearby.map((n) => <li key={n.name + n.meters}>{n.name} ({n.kind}, {n.meters} m)</li>)}</ul></div>
                      )}
                      {found.available && <p className="text-muted-foreground" translate="no">Google Maps</p>}
                    </>
                  )}
                  <p className="text-muted-foreground">Accurate to about {Math.round(open.proof.accuracy)} m.</p>
                  {open.proof.note && <p><span className="font-semibold">They wrote: </span><span translate="no">{open.proof.note}</span></p>}
                  {open.proof.warnings.length > 0 && <ul className="rounded-field border border-warn/40 bg-warn-soft px-3 py-2">{open.proof.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                  <div className="flex flex-wrap gap-2">
                    <a className="inline-flex items-center gap-1 text-primary underline" href={`https://www.google.com/maps/search/?api=1&query=${open.proof.lat},${open.proof.lng}`} target="_blank" rel="noopener noreferrer">Open this spot in Google Maps <ExternalLink className="w-3.5 h-3.5" /></a>
                  </div>
                </div>
              )}
              {!pictures ? null : open.has_picture
                ? picture ? <img src={`data:image/jpeg;base64,${picture}`} alt="Picture taken at the punch" className="mx-auto w-40 rounded-field border border-border" /> : <p className="text-center text-caption text-muted-foreground">Loading picture...</p>
                : <p className="text-center text-caption text-muted-foreground">The picture has been deleted.</p>}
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
