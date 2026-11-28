import { useEffect, useState } from "react";
import { RefreshCw, Plus } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

interface Cycle { id: string; name: string; fy: string; status: string; total: number; byStatus: Record<string, number> }
interface Appr {
  id: string; employeeId: string; name: string; designation: string | null; department: string | null; status: string; selfText: string | null; waitingOnMe: boolean;
  hodRating?: number | null; hodComment?: string | null; hrRating?: number | null; hrComment?: string | null; finRating?: number | null; finComment?: string | null;
  strengths?: string | null; improvements?: string | null; improvementPlan?: string | null; directorRating?: number | null; directorNote?: string | null; snapshot?: Record<string, number> | null;
}
type Who = { isHr: boolean; isDirector: boolean; isFinance: boolean; isHead: boolean; empno: string };
const STAGE: Record<string, string> = { SELF: "Waiting for the employee", HOD: "With the department head", HR: "With HR", FINANCE: "With finance", DIRECTOR: "With the director", CLOSED: "Complete" };
const TONE: Record<string, "secondary" | "warning" | "success"> = { SELF: "secondary", HOD: "warning", HR: "warning", FINANCE: "warning", DIRECTOR: "warning", CLOSED: "success" };
const RATINGS = [{ value: "5", label: "5 - Outstanding" }, { value: "4", label: "4 - Exceeds expectations" }, { value: "3", label: "3 - Meets expectations" }, { value: "2", label: "2 - Needs improvement" }, { value: "1", label: "1 - Unsatisfactory" }];
const SNAP: Record<string, string> = { daysPresent: "Days present", lateDays: "Late days", halfDayCuts: "Half-day cuts", fullDayCuts: "Full-day cuts", leaveDays: "Leave days", trainingsAssigned: "Trainings assigned", trainingsCompleted: "Trainings completed", nonComplianceDays: "Uniform / shoe non-compliance days" };
const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";

function Stars({ label, r, c }: { label: string; r?: number | null; c?: string | null }) {
  if (!r) return null;
  return <div className="rounded-field border border-border px-3 py-2 text-caption"><div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="font-semibold text-foreground">{r} / 5</span></div>{c && <div className="text-foreground mt-0.5 whitespace-pre-wrap">{c}</div>}</div>;
}

function ReviewDialog({ a, who, onClose, onDone }: { a: Appr | null; who: Who; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(""); const [rating, setRating] = useState(""); const [comment, setComment] = useState("");
  const [strengths, setStrengths] = useState(""); const [improvements, setImprovements] = useState(""); const [plan, setPlan] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { setText(""); setRating(""); setComment(""); setStrengths(""); setImprovements(""); setPlan(""); }, [a?.id]);
  if (!a) return null;
  const mine = a.employeeId === who.empno && a.status === "SELF";
  const act = async () => {
    setBusy(true);
    try {
      let r;
      if (mine) r = await request<{ success: boolean; message?: string }>(`/appraisals/${a.id}/self`, { method: "PUT", body: JSON.stringify({ text }) });
      else if (a.status === "DIRECTOR") r = await request<{ success: boolean; message?: string }>(`/appraisals/${a.id}/decide`, { method: "PUT", body: JSON.stringify({ rating, note: comment }) });
      else r = await request<{ success: boolean; message?: string }>(`/appraisals/${a.id}/rate`, { method: "PUT", body: JSON.stringify({ rating, comment, strengths, improvements, improvementPlan: plan }) });
      if (r.success) { notify.success("Saved."); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); } finally { setBusy(false); }
  };
  const skip = async () => { try { const r = await request<{ success: boolean }>(`/appraisals/${a.id}/skip-self`, { method: "POST", body: "{}" }); if (r.success) { onDone(); onClose(); } } catch { notify.error("Could not skip."); } };
  const canAct = a.waitingOnMe;
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{a.name}{a.designation ? ` · ${a.designation}` : ""}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="flex gap-2 items-center"><Badge variant={TONE[a.status]}>{STAGE[a.status]}</Badge><span className="text-caption text-muted-foreground">{a.department}</span></div>
          {a.selfText && <div className="rounded-field border border-border px-3 py-2 text-caption"><div className="text-muted-foreground">Self review: accomplishments</div><div className="text-foreground whitespace-pre-wrap mt-0.5">{a.selfText}</div></div>}
          <Stars label="Department head" r={a.hodRating} c={a.hodComment} /><Stars label="HR" r={a.hrRating} c={a.hrComment} /><Stars label="Finance" r={a.finRating} c={a.finComment} />
          {(a.strengths || a.improvements || a.improvementPlan) && <div className="rounded-field border border-border px-3 py-2 text-caption space-y-1">{a.strengths && <div><span className="text-muted-foreground">Strengths: </span>{a.strengths}</div>}{a.improvements && <div><span className="text-muted-foreground">To improve: </span>{a.improvements}</div>}{a.improvementPlan && <div><span className="text-muted-foreground">Improvement plan: </span>{a.improvementPlan}</div>}</div>}
          {a.snapshot && <div className="rounded-field border border-border px-3 py-2"><div className="text-caption text-muted-foreground mb-1">Compliance summary for the year</div><div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-caption">{Object.entries(SNAP).map(([k, l]) => <div key={k} className="flex justify-between"><span className="text-muted-foreground">{l}</span><span className="text-foreground font-medium">{(a.snapshot as any)[k] ?? 0}</span></div>)}</div></div>}
          {a.status === "CLOSED" && <Stars label="Final rating (director)" r={a.directorRating} c={a.directorNote} />}
          {canAct && mine && <div className="space-y-1"><Label>Your accomplishments this year</Label><textarea className={area} rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="What did you achieve? Targets met, problems solved, things you learned." /></div>}
          {canAct && !mine && (
            <div className="rounded-field border border-primary/30 bg-primary/5 p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>{a.status === "DIRECTOR" ? "Final rating" : "Your rating"}</Label><Combobox value={rating} onChange={setRating} options={RATINGS} placeholder="Choose" searchPlaceholder="Search..." /></div></div>
              <div className="space-y-1"><Label>{a.status === "DIRECTOR" ? "Decision note" : "Your comment"}</Label><textarea className={area} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></div>
              {a.status === "HOD" && <><div className="space-y-1"><Label>Strengths</Label><textarea className={area} rows={2} value={strengths} onChange={(e) => setStrengths(e.target.value)} /></div><div className="space-y-1"><Label>Areas to improve</Label><textarea className={area} rows={2} value={improvements} onChange={(e) => setImprovements(e.target.value)} /></div><div className="space-y-1"><Label>Improvement plan and follow-up</Label><textarea className={area} rows={2} value={plan} onChange={(e) => setPlan(e.target.value)} /></div></>}
            </div>
          )}
        </div>
        <DialogFooter>
          {who.isHr && a.status === "SELF" && <Button write variant="ghost" onClick={skip}>Skip self review</Button>}
          <Button variant="ghost" onClick={onClose} disabled={busy}>Close</Button>
          {canAct && <Button onClick={act} disabled={busy || (mine ? text.trim().length < 20 : !rating || (a.status !== "DIRECTOR" && !comment.trim()))}>{mine ? "Submit self review" : a.status === "DIRECTOR" ? "Make final decision" : "Save rating"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** mode "mine": the person own review, in My HR. mode "manage": the reviews waiting on this person for others (head, HR, finance, director). */
export default function PerformanceHrms({ mode = "manage" }: { mode?: "mine" | "manage" }) {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [cycleId, setCycleId] = useState("");
  const [rows, setRows] = useState<Appr[]>([]);
  const [who, setWho] = useState<Who>({ isHr: false, isDirector: false, isFinance: false, isHead: false, empno: "" });
  const [canOpen, setCanOpen] = useState(false);
  const [open, setOpen] = useState<Appr | null>(null);
  const [filter, setFilter] = useState<"mine" | "all">("mine");
  const [loading, setLoading] = useState(true);
  const [fy, setFy] = useState("");
  const loadCycles = async () => { try { const r = await request<{ success: boolean; data: Cycle[]; canOpen: boolean }>(`/appraisals/cycles`); if (r.success) { setCycles(r.data); setCanOpen(r.canOpen); if (!cycleId && r.data[0]) setCycleId(r.data[0].id); } } catch { /* empty */ } };
  const load = async () => {
    setLoading(true);
    try { const r = await request<{ success: boolean; data: Appr[]; who: Who }>(`/appraisals${cycleId ? `?cycleId=${cycleId}` : ""}`); if (r.success) { setRows(r.data); setWho(r.who); } } catch { /* empty */ } finally { setLoading(false); }
  };
  useEffect(() => { loadCycles(); }, []);
  useEffect(() => { load(); }, [cycleId]);
  const openCycle = async () => { try { const r = await request<{ success: boolean; message?: string; appraisals?: number }>(`/appraisals/cycles`, { method: "POST", body: JSON.stringify({ fy: fy || undefined }) }); if (r.success) { notify.success(`Cycle opened for ${r.appraisals} people.`); setFy(""); await loadCycles(); } else notify.error(r.message || "Could not open."); } catch (e: any) { notify.error(e?.message || "Could not open."); } };
  const others = rows.filter((r) => r.employeeId !== who.empno);
  const waiting = others.filter((r) => r.waitingOnMe);
  const own = rows.find((r) => r.employeeId === who.empno);
  const shown = filter === "mine" ? waiting : others;
  const cycle = cycles.find((c) => c.id === cycleId);
  return (
    <PageContainer title={mode === "mine" ? "My Performance Review" : "Performance Reviews"}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><div className="w-56 max-md:w-36" data-m-plain><Combobox value={cycleId}
 onChange={setCycleId} options={cycles.map((c) => ({ value: c.id, label: c.name, hint: c.status }))} placeholder="Choose a year" searchPlaceholder="Search..." /></div>{cycle && <span className="text-caption text-muted-foreground">{cycle.total} people{cycle.byStatus.CLOSED ? ` · ${cycle.byStatus.CLOSED} complete` : ""}</span>}</div>
          <div className="flex gap-2 items-center"><Button variant="ghost" size="sm" onClick={() => { loadCycles(); load(); }} disabled={loading}><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /></Button>{canOpen && (<><Input className="h-8 w-28" placeholder="2026-27" value={fy} onChange={(e) => setFy(e.target.value)} /><Button size="sm" onClick={openCycle}><Plus className="w-3.5 h-3.5" /> Open yearly cycle</Button></>)}</div>
        </div>
        {mode === "mine" && own && own.status === "SELF" && <div className="rounded-card border border-primary/30 bg-primary/5 p-4 flex items-center justify-between"><div><div className="text-label text-foreground">Your self review is waiting</div><div className="text-caption text-muted-foreground">Write what you accomplished this year.</div></div><Button size="sm" onClick={() => setOpen(own)}>Write it</Button></div>}
        {mode === "mine" && own && own.status === "CLOSED" && <div className="rounded-card border border-border p-4 flex items-center justify-between"><div><div className="text-label text-foreground">Your annual review is complete</div><div className="text-caption text-muted-foreground">Final rating {own.directorRating} / 5</div></div><Button size="sm" variant="outline" onClick={() => setOpen(own)}>See result</Button></div>}
        {mode === "manage" && (who.isHr || who.isHead || who.isFinance || who.isDirector) && (
          <>
            <div className="flex gap-1.5"><Button size="sm" variant={filter === "mine" ? "default" : "outline"} onClick={() => setFilter("mine")}>Waiting for me ({waiting.length})</Button><Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>Everyone I can see ({rows.length})</Button></div>
            <div className="rounded-card border border-border overflow-x-auto"><table className="w-full text-caption"><thead><tr className="text-left text-muted-foreground bg-muted/40"><th className="px-3 py-2">Person</th><th className="px-3 py-2">Stage</th><th className="px-3 py-2">Ratings</th><th className="px-3 py-2" /></tr></thead>
              <tbody>{shown.length === 0 ? <tr><td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">{loading ? "Loading." : filter === "mine" ? "Nothing is waiting for you." : "No appraisals."}</td></tr> : shown.map((a) => (
                <tr key={a.id} className="border-t border-border"><td className="px-3 py-2"><div className="text-label text-foreground">{a.name}</div><div className="text-muted-foreground">{a.department}{a.designation ? ` · ${a.designation}` : ""}</div></td><td className="px-3 py-2"><Badge variant={TONE[a.status]}>{STAGE[a.status]}</Badge></td>
                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{[a.hodRating && `Head ${a.hodRating}`, a.hrRating && `HR ${a.hrRating}`, a.finRating && `Fin ${a.finRating}`, a.directorRating && `Final ${a.directorRating}`].filter(Boolean).join(" · ") || "-"}</td>
                  <td className="px-3 py-2"><Button size="xs" variant={a.waitingOnMe ? "default" : "outline"} onClick={() => setOpen(a)}>{a.waitingOnMe ? "Review" : "Open"}</Button></td></tr>))}</tbody></table></div>
          </>
        )}
        {((mode === "mine" && !own) || (mode === "manage" && !who.isHr && !who.isHead && !who.isFinance && !who.isDirector)) && <div className="rounded-card border border-dashed border-border p-10 text-center text-caption text-muted-foreground">{loading ? "Loading." : "No review is open for you right now."}</div>}
      </div>
      <ReviewDialog a={open} who={who} onClose={() => setOpen(null)} onDone={() => { load(); loadCycles(); }} />
    </PageContainer>
  );
}
