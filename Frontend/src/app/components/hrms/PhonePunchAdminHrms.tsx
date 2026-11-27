import { useCallback, useEffect, useState } from "react";
import { MapPin, Trash2, Check, X, LocateFixed } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { hrmsApi } from "../../services/hrmsApi";
import { getPlace } from "../../utils/faceCapture";

interface Site { id: string; name: string; latitude: number; longitude: number; radius_m: number; is_active: boolean }
interface Person { employee_id: string; name: string; department: string | null; enabled: boolean; method: "FACE" | "LOCATION_ONLY"; site_ids: string[]; consent_at: string | null; refused_at: string | null; enrolled_at: string | null }
interface Row { id: string; employee_id: string; name: string; at: string; reason: string | null; result: string; distance_m?: number | null; face_distance?: number | null }
interface Overview { success: boolean; settings: { enabled: boolean; checklistDone: boolean; active: boolean; threshold: number; maxAccuracy: number }; sites: Site[]; people: Person[]; flagged: Row[]; recent: Row[] }

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** HR's side of phone punch: the company switch and legal checklist, work sites, who may punch from a phone, and what to review. */
export default function PhonePunchAdminHrms() {
  const [d, setD] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [site, setSite] = useState({ name: "", latitude: "", longitude: "", radius: "150" });
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ EMPNO: string; name: string; department?: string | null }[]>([]);

  const load = useCallback(async () => {
    try { setD(await request<Overview>("/phone-punch/admin")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load."); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const call = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); notify.success(ok); await load(); } catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
  };
  const json = (method: string, path: string, body?: unknown) => request(path, { method, body: body ? JSON.stringify(body) : undefined });

  const useMyPlace = async () => {
    try { const p = await getPlace(); setSite((s) => ({ ...s, latitude: p.lat.toFixed(6), longitude: p.lng.toFixed(6) })); notify.success(`Location read (accuracy ${Math.round(p.accuracy)} m). Stand at the site's centre when you do this.`); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not read the location."); }
  };

  useEffect(() => {
    if (search.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => { hrmsApi.listEmployees({ search: search.trim(), limit: 8, status: "ACTIVE" }).then((r) => setFound(((r.data ?? []) as unknown as { EMPNO: string; name: string; department?: string | null }[]))).catch(() => setFound([])); }, 250);
    return () => clearTimeout(t);
  }, [search]);

  if (error) return <PageContainer title="Phone Punch"><div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div></PageContainer>;
  if (!d) return <PageContainer title="Phone Punch"><div className="py-16 text-center text-muted-foreground">Loading...</div></PageContainer>;
  const siteName = (id: string) => d.sites.find((s) => s.id === id)?.name ?? "removed";
  const decide = (id: string, decision: "APPROVED" | "REJECTED") => call(() => json("POST", `/phone-punch/admin/log/${id}/decide`, { decision }), decision === "APPROVED" ? "Approved. The punch was recorded." : "Declined.");

  return (
    <PageContainer title="Phone Punch">
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Company switch</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-body text-muted-foreground">Phone punch is off until the company administrator confirms the legal checklist below. Even then, nobody can use it until HR enables them one by one and they accept the notice.</p>
            <label className="flex items-start gap-2 text-body text-foreground">
              <input type="checkbox" className="mt-1" checked={d.settings.checklistDone} onChange={(e) => call(() => json("PUT", "/phone-punch/admin/settings", { checklistDone: e.target.checked }), "Saved.")} />
              <span>We have a lawful reason for this, we offer a non-camera alternative with the same pay effect, staff were told in writing, and any union or employee representative agreement needed is in place.</span>
            </label>
            <div className="flex items-center gap-3">
              <Button variant={d.settings.enabled ? "outline" : "default"} disabled={!d.settings.checklistDone && !d.settings.enabled} onClick={() => call(() => json("PUT", "/phone-punch/admin/settings", { enabled: !d.settings.enabled }), d.settings.enabled ? "Switched off." : "Switched on.")}>
                {d.settings.enabled ? "Switch off" : "Switch on for the company"}
              </Button>
              <Badge variant={d.settings.active ? "default" : "outline"}>{d.settings.active ? "On" : "Off"}</Badge>
              <span className="text-caption text-muted-foreground">Only the company administrator can change this.</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Work sites</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Location</TableHead><TableHead>Allowed distance</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
              <TableBody>
                {d.sites.length === 0 && <TableRow><TableCell colSpan={4} className="text-muted-foreground">No sites yet. Add the office, a plant, or a client site.</TableCell></TableRow>}
                {d.sites.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="tabular text-muted-foreground">{s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}</TableCell>
                    <TableCell>{s.radius_m} m</TableCell>
                    <TableCell><button aria-label="Remove site" className="text-muted-foreground hover:text-crit" onClick={() => window.confirm(`Remove ${s.name}? People using it lose it.`) && call(() => json("DELETE", `/phone-punch/admin/sites/${s.id}`), "Removed.")}><Trash2 className="w-4 h-4" /></button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="grid gap-2 @lg:grid-cols-5 items-end">
              <div className="@lg:col-span-2"><label className="text-caption text-muted-foreground">Name</label><Input value={site.name} onChange={(e) => setSite({ ...site, name: e.target.value })} placeholder="Head office" /></div>
              <div><label className="text-caption text-muted-foreground">Latitude</label><Input inputMode="decimal" value={site.latitude} onChange={(e) => setSite({ ...site, latitude: e.target.value })} /></div>
              <div><label className="text-caption text-muted-foreground">Longitude</label><Input inputMode="decimal" value={site.longitude} onChange={(e) => setSite({ ...site, longitude: e.target.value })} /></div>
              <div><label className="text-caption text-muted-foreground">Metres</label><Input inputMode="numeric" value={site.radius} onChange={(e) => setSite({ ...site, radius: e.target.value })} /></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={useMyPlace}><LocateFixed className="w-3.5 h-3.5" /> Use my current location</Button>
              <Button size="sm" onClick={() => call(async () => { await json("POST", "/phone-punch/admin/sites", { name: site.name, latitude: Number(site.latitude), longitude: Number(site.longitude), radius: Number(site.radius) }); setSite({ name: "", latitude: "", longitude: "", radius: "150" }); }, "Site added.")}><MapPin className="w-3.5 h-3.5" /> Add site</Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Who can punch from a phone</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="relative max-w-sm">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a person to add…" />
              {found.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full rounded-field border border-border bg-card shadow-md">
                  {found.map((p) => (
                    <li key={p.EMPNO}><button type="button" className="w-full text-left px-3 py-2 hover:bg-accent/40 text-body" disabled={d.sites.length === 0}
                      onClick={() => call(() => json("PUT", `/phone-punch/admin/profile/${p.EMPNO}`, { enabled: true, method: "FACE", siteIds: d.sites.slice(0, 1).map((s) => s.id) }), `${p.name} added.`).then(() => { setSearch(""); setFound([]); })}>{p.name} <span className="text-caption text-muted-foreground">{p.EMPNO} {p.department ?? ""}</span></button></li>
                  ))}
                </ul>
              )}
            </div>
            <Table>
              <TableHeader><TableRow><TableHead>Person</TableHead><TableHead>Option</TableHead><TableHead>Sites</TableHead><TableHead>Status</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
              <TableBody>
                {d.people.length === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground">Nobody yet. Add a site first, then search for a person.</TableCell></TableRow>}
                {d.people.map((p) => (
                  <TableRow key={p.employee_id}>
                    <TableCell className="whitespace-normal"><div className="font-medium">{p.name}</div><div className="text-caption text-muted-foreground">{p.employee_id}{p.department ? ` · ${p.department}` : ""}</div></TableCell>
                    <TableCell>
                      <select className="rounded-field border border-border bg-card px-2 py-1 text-body" value={p.method} onChange={(e) => call(() => json("PUT", `/phone-punch/admin/profile/${p.employee_id}`, { enabled: p.enabled, method: e.target.value, siteIds: p.site_ids }), "Saved.")}>
                        <option value="FACE">Face and location</option>
                        <option value="LOCATION_ONLY">Location only (no camera)</option>
                      </select>
                    </TableCell>
                    <TableCell className="whitespace-normal text-caption">
                      {d.sites.map((s) => (
                        <label key={s.id} className="flex items-center gap-1.5">
                          <input type="checkbox" checked={p.site_ids.includes(s.id)} onChange={(e) => call(() => json("PUT", `/phone-punch/admin/profile/${p.employee_id}`, { enabled: p.enabled, method: p.method, siteIds: e.target.checked ? [...p.site_ids, s.id] : p.site_ids.filter((x) => x !== s.id) }), "Saved.")} /> {s.name}
                        </label>
                      ))}
                      {p.site_ids.some((id) => !d.sites.some((s) => s.id === id)) && <span className="text-muted-foreground">{p.site_ids.map(siteName).join(", ")}</span>}
                    </TableCell>
                    <TableCell className="whitespace-normal text-caption">
                      <Badge variant="outline" className="font-normal">{!p.enabled ? "Off" : p.refused_at && !p.consent_at ? "Said no" : !p.consent_at ? "Waiting for consent" : p.method === "FACE" && !p.enrolled_at ? "Needs face set-up" : "Ready"}</Badge>
                    </TableCell>
                    <TableCell><button aria-label="Turn off" className="text-muted-foreground hover:text-crit" onClick={() => call(() => json("PUT", `/phone-punch/admin/profile/${p.employee_id}`, { enabled: false, method: p.method, siteIds: p.site_ids }), "Turned off. Any stored face data was deleted.")}><X className="w-4 h-4" /></button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>To review</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <p className="text-caption text-muted-foreground">Punches the system could not confirm. Nothing is recorded until you approve. The person's department head sees these too.</p>
            <Table>
              <TableHeader><TableRow><TableHead>Person</TableHead><TableHead>When</TableHead><TableHead>Why</TableHead><TableHead className="w-44" /></TableRow></TableHeader>
              <TableBody>
                {d.flagged.length === 0 && <TableRow><TableCell colSpan={4} className="text-muted-foreground">Nothing to review.</TableCell></TableRow>}
                {d.flagged.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-medium whitespace-normal">{f.name}</TableCell>
                    <TableCell className="whitespace-nowrap text-caption">{when(f.at)}</TableCell>
                    <TableCell className="whitespace-normal text-caption text-muted-foreground">{f.reason}</TableCell>
                    <TableCell><div className="flex gap-2 justify-end"><Button size="sm" onClick={() => decide(f.id, "APPROVED")}><Check className="w-3.5 h-3.5" /> Approve</Button><Button size="sm" variant="outline" onClick={() => decide(f.id, "REJECTED")}>Decline</Button></div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Person</TableHead><TableHead>When</TableHead><TableHead>Result</TableHead></TableRow></TableHeader>
              <TableBody>
                {d.recent.length === 0 && <TableRow><TableCell colSpan={3} className="text-muted-foreground">No punches yet.</TableCell></TableRow>}
                {d.recent.map((f) => (
                  <TableRow key={f.id}><TableCell className="whitespace-normal">{f.name}</TableCell><TableCell className="whitespace-nowrap text-caption">{when(f.at)}</TableCell><TableCell className="whitespace-normal text-caption"><Badge variant="outline" className="font-normal">{f.result.toLowerCase()}</Badge> {f.reason}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
