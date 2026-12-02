import { useCallback, useEffect, useState } from "react";
import { ExternalLink, AlertTriangle } from "lucide-react";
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

  return (
    <PageContainer title="Punch Places">
      {error && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
      {!rows && !error && <p className="py-12 text-center text-muted-foreground">Loading...</p>}
      {rows && rows.length === 0 && <p className="py-12 text-center text-muted-foreground">No phone punches in the last 30 days.</p>}
      {attempts.length > 0 && (
        <section className="mb-4 space-y-2" aria-label="Tries that did not finish">
          <h2 className="text-label font-semibold text-foreground">Tries that did not finish ({attempts.length})</h2>
          <p className="text-caption text-muted-foreground">Written down by the phone and the server as they happen, so a person's "it did not work" can be checked.</p>
          <ul className="space-y-2">
            {attempts.map((a) => (
              <li key={a.id} className="rounded-card border border-warn/40 bg-warn-soft px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-body font-semibold text-foreground" translate="no">{a.name}</span>
                  <span className="shrink-0 text-caption text-muted-foreground">{when(a.at)}</span>
                </div>
                {a.kind === "FAIL"
                  ? <p className="text-caption text-foreground break-words"><span className="font-semibold">The system reported a problem{a.step ? ` (${a.step})` : ""}:</span> {a.message}</p>
                  : <p className="text-caption text-foreground">Opened phone punch and no punch followed. No error was reported by the phone or the server.</p>}
                {a.device && <p className="text-[11px] text-muted-foreground break-words">{a.device}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="space-y-2">
        {rows?.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => setOpenId(p.id)} className="w-full rounded-card border border-border bg-card px-4 py-3 text-left hover:bg-muted/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body font-semibold text-foreground" translate="no">{p.name}</span>
                <span className="flex items-center gap-2 text-caption text-muted-foreground">
                  {p.proof?.warnings.length ? <AlertTriangle className="w-4 h-4 text-warn" aria-label="Has warnings" /> : null}
                  {p.proof?.direction && <Badge variant="outline" className="font-semibold">{p.proof.direction === "IN" ? "In" : "Out"}</Badge>}
                  <Badge variant="outline" className="font-normal">{STATE[p.result] ?? p.result}</Badge>
                  {when(p.at)}
                </span>
              </div>
              <p className="text-caption text-foreground break-words" translate="no">{where(p)}</p>
              {p.proof?.note && <p className="text-caption text-muted-foreground break-words" translate="no">{p.proof.note}</p>}
              {visitOf.get(p.id) && (() => { const v = visitOf.get(p.id)!; return (
                <p className="mt-1.5 rounded-field bg-muted px-2.5 py-1.5 text-caption text-foreground">
                  <span className="font-semibold">Time outside: {v.minutes === null ? "not closed" : spent(v.minutes)}</span>
                  {v.outAt ? `, ${v.back === "IN" ? "next punch" : v.back === "LEFT" ? "left the place" : v.back === "LOST" ? "location went off" : "out"} ${clock(v.outAt)} (${v.outBy})` : ", no out punch"}
                </p>); })()}
              {visitOf.get(p.id)?.gapMinutes != null && (visitOf.get(p.id)!.gapMinutes as number) > 0 && (
                <p className={`mt-1 text-caption ${(visitOf.get(p.id)!.gapMinutes as number) > 45 ? "font-semibold text-warn" : "text-muted-foreground"}`}>
                  Then {spent(visitOf.get(p.id)!.gapMinutes as number)} before the next punch (travel, or a stop nobody punched for){(visitOf.get(p.id)!.gapMinutes as number) > 45 ? ". Long: worth asking." : "."}
                </p>
              )}
            </button>
          </li>
        ))}
      </ul>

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
