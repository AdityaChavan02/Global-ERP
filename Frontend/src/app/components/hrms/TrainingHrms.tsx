import { formatDisplayDate } from "../../utils/dateFormat";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { getCurrentUser } from "../../utils/auth";
import { WriteButton } from "../ui/view-only";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useEffect, useMemo, useState } from "react";
import { Plus, Bell, Trash2, Pencil, Users, Award, ExternalLink } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { DEPARTMENT_NAMES } from "../../config/departments";
import { TrainingCalendar } from "./TrainingExtras";
import TrainingPlanSheet from "./TrainingPlanSheet";
import { Hint } from "../ui/hint";

import { askConfirm } from "../ui/confirm-dialog";
interface Skill { id: string; name: string; category: string | null }
interface TrainingRow { id: string; title: string; kind: string; description: string | null; trainer: string | null; vendor: string | null; link: string | null; venue: string | null; cost: number | null; costNote: string | null; startDate: string | null; endDate: string | null; durationHours: number | null; status: string; skillIds: string[]; assigned: number; completed: number }
interface Assignment { id: string; employeeId: string; name: string; department: string | null; status: string; score: number | null; certificateNo: string | null; feedbackRating: number | null; feedbackComment: string | null; effectivenessNote: string | null; priority: string; dueDate: string | null; topics: string | null; appliedRating: number | null; effectivenessAt: string | null }
interface Gap { employeeId: string; name: string; department: string | null; skillId: string; skill: string; requiredLevel: number; currentLevel: number; gap: number; suggested: { id: string; title: string; startDate: string | null; alreadyAssigned: boolean }[] }

const STATUS_TONE: Record<string, "secondary" | "warning" | "success" | "critical"> = { PLANNED: "secondary", ONGOING: "warning", COMPLETED: "success", CANCELLED: "critical", REQUESTED: "warning", DECLINED: "critical" };
const A_TONE: Record<string, "secondary" | "warning" | "success" | "critical"> = { ASSIGNED: "secondary", ATTENDED: "warning", COMPLETED: "success", NO_SHOW: "critical" };
const A_LABEL: Record<string, string> = { ASSIGNED: "Assigned", ATTENDED: "Attended", COMPLETED: "Completed", NO_SHOW: "Did not attend" };
const inr = (n: number | null) => (n ? `INR ${n.toLocaleString("en-IN")}` : "");
const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";
const KIND = [{ value: "INTERNAL", label: "Internal" }, { value: "EXTERNAL", label: "External (outside trainer or institute)" }];
const PRIORITY = [{ value: "HIGH", label: "High" }, { value: "MEDIUM", label: "Medium" }, { value: "LOW", label: "Low" }];
const LEVELS = [0, 1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 0 ? "0 - none" : String(n) }));

async function openPdf(path: string) {
  try {
    const send = () => fetch(`${API_BASE}${path}`, { credentials: "same-origin" });
    let r = await send();
    if (r.status === 401 && (await refreshOnce())) r = await send();
    if (!r.ok) { notify.error("Could not open the certificate."); return; }
    const url = URL.createObjectURL(await r.blob());
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch { notify.error("Could not open the certificate."); }
}

function TrainingDialog({ initial, skills, onClose, onDone, onSkillAdded }: { initial: TrainingRow | null | "new"; skills: Skill[]; onClose: () => void; onDone: () => void; onSkillAdded: () => void }) {
  const t = initial && initial !== "new" ? initial : null;
  const [f, setF] = useState({ title: "", kind: "INTERNAL", description: "", trainer: "", vendor: "", link: "", venue: "", cost: "", costNote: "", startDate: "", endDate: "", durationHours: "", status: "PLANNED", skillIds: [] as string[] });
  const [busy, setBusy] = useState(false);
  const [newSkill, setNewSkill] = useState("");
  useEffect(() => { if (t) setF({ title: t.title, kind: t.kind, description: t.description ?? "", trainer: t.trainer ?? "", vendor: t.vendor ?? "", link: t.link ?? "", venue: t.venue ?? "", cost: t.cost ? String(t.cost) : "", costNote: t.costNote ?? "", startDate: t.startDate ?? "", endDate: t.endDate ?? "", durationHours: t.durationHours ? String(t.durationHours) : "", status: t.status, skillIds: t.skillIds }); }, [t?.id]);
  if (!initial) return null;
  const set = (k: keyof typeof f, v: any) => setF((p) => ({ ...p, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      const body = JSON.stringify({ ...f, cost: f.cost || undefined, durationHours: f.durationHours || undefined });
      const r = await request<{ success: boolean; message?: string }>(t ? `/training/trainings/${t.id}` : `/training/trainings`, { method: t ? "PATCH" : "POST", body });
      if (r.success) { notify.success("Saved."); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const addSkill = async () => {
    if (!newSkill.trim()) return;
    try { const r = await request<{ success: boolean; skill: Skill }>(`/training/skills`, { method: "POST", body: JSON.stringify({ name: newSkill }) }); if (r.success) { set("skillIds", [...new Set([...f.skillIds, r.skill.id])]); setNewSkill(""); onSkillAdded(); } } catch { notify.error("Could not add the skill."); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t ? "Edit training" : "New training"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Title</Label><Input value={f.title} onChange={(e) => set("title", e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Kind</Label><Combobox value={f.kind} onChange={(v) => set("kind", v)} options={KIND} placeholder="Select" searchPlaceholder="Search..." /></div>
            <div className="space-y-1"><Label>Status</Label><Combobox value={f.status} onChange={(v) => set("status", v)} options={["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"]} placeholder="Select" searchPlaceholder="Search..." /></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1"><Label>Starts</Label><Input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></div>
            <div className="space-y-1"><Label>Ends</Label><Input type="date" value={f.endDate} onChange={(e) => set("endDate", e.target.value)} /></div>
            <div className="space-y-1"><Label>Hours</Label><Input inputMode="decimal" value={f.durationHours} onChange={(e) => set("durationHours", e.target.value.replace(/[^\d.]/g, ""))} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Trainer</Label><Input value={f.trainer} onChange={(e) => set("trainer", e.target.value)} /></div>
            <div className="space-y-1"><Label>Venue</Label><Input value={f.venue} onChange={(e) => set("venue", e.target.value)} placeholder="Room, site or online" /></div>
          </div>
          {f.kind === "EXTERNAL" && (
            <div className="rounded-field border border-border p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label>Vendor or institute</Label><Input value={f.vendor} onChange={(e) => set("vendor", e.target.value)} /></div>
                <div className="space-y-1"><Label>Fees (INR)</Label><Input inputMode="numeric" value={f.cost} onChange={(e) => set("cost", e.target.value.replace(/\D/g, ""))} /></div>
              </div>
              <div className="space-y-1"><Label>Training link (employees get this)</Label><Input value={f.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" /></div>
              <div className="space-y-1"><Label>Cost note</Label><Input value={f.costNote} onChange={(e) => set("costNote", e.target.value)} placeholder="Per person or total, paid by, invoice no." /></div>
            </div>
          )}
          <div className="space-y-1"><Label>Skills this training builds</Label>
            <Combobox value="" onChange={(v) => v && set("skillIds", [...new Set([...f.skillIds, v])])} options={skills.map((s) => ({ value: s.id, label: s.name, hint: s.category ?? undefined }))} placeholder="Search and add a skill" searchPlaceholder="Search skills..." />
            <div className="flex flex-wrap gap-1.5 pt-1">{f.skillIds.map((id) => <Badge key={id} variant="secondary" className="cursor-pointer" onClick={() => set("skillIds", f.skillIds.filter((x) => x !== id))}>{skills.find((s) => s.id === id)?.name ?? "?"} x</Badge>)}</div>
            <div className="flex gap-2 pt-1"><Input value={newSkill} onChange={(e) => setNewSkill(e.target.value)} placeholder="Not in the list? Type a new skill" className="h-8" /><Button write size="xs" variant="outline" onClick={addSkill} disabled={!newSkill.trim()}>Add skill</Button></div>
          </div>
          <div className="space-y-1"><Label>About the training</Label><textarea className={area} rows={3} value={f.description} onChange={(e) => set("description", e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy || !f.title.trim()}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AssignDialog({ training, onClose, onDone }: { training: TrainingRow | null; onClose: () => void; onDone: () => void }) {
  const [dir, setDir] = useState<DirectoryEmployee[]>([]);
  const [scope, setScope] = useState("PEOPLE");
  const [people, setPeople] = useState<string[]>([]);
  const [dept, setDept] = useState("");
  const [plan, setPlan] = useState({ priority: "MEDIUM", dueDate: "", topics: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { tasksApi.directory().then((r) => r.success && setDir(r.employees)).catch(() => {}); }, []);
  if (!training) return null;
  const go = async () => {
    setBusy(true);
    try {
      const r = await request<{ success: boolean; added?: number; alreadyAssigned?: number; message?: string }>(`/training/trainings/${training.id}/assign`, { method: "POST", body: JSON.stringify({ scope, employeeIds: people, department: dept, ...plan }) });
      if (r.success) { notify.success(`${r.added} assigned${r.alreadyAssigned ? `, ${r.alreadyAssigned} already had it` : ""}.`); onDone(); onClose(); } else notify.error(r.message || "We couldn't assign that just now. Please try again.");
    } catch (e: any) { notify.error(e?.message || "We couldn't assign that just now. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Assign: {training.title}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Who attends</Label><Combobox value={scope} onChange={setScope} options={[{ value: "PEOPLE", label: "Chosen people" }, { value: "DEPARTMENT", label: "A whole department" }, { value: "ALL", label: "Everyone in the company (heads included)" }]} placeholder="Select" searchPlaceholder="Search..." /></div>
          {scope === "PEOPLE" && (
            <div className="space-y-1"><Label>People</Label>
              <Combobox value="" onChange={(v) => v && setPeople((p) => [...new Set([...p, v])])} options={dir.map((d) => ({ value: d.EMPNO, label: d.name, hint: d.department ?? undefined }))} placeholder="Search and add people" searchPlaceholder="Search people..." />
              <div className="flex flex-wrap gap-1.5 pt-1">{people.map((id) => <Badge key={id} variant="secondary" className="cursor-pointer" onClick={() => setPeople(people.filter((x) => x !== id))}>{dir.find((d) => d.EMPNO === id)?.name ?? id} x</Badge>)}</div>
            </div>
          )}
          {scope === "DEPARTMENT" && <div className="space-y-1"><Label>Department</Label><Combobox value={dept} onChange={setDept} options={DEPARTMENT_NAMES} placeholder="Select" searchPlaceholder="Search..." /></div>}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Priority</Label><Combobox value={plan.priority} onChange={(v) => v && setPlan({ ...plan, priority: v })} options={PRIORITY} placeholder="Priority" searchPlaceholder="Search..." /></div>
            <div className="space-y-1"><Label>Complete by</Label><Input type="date" value={plan.dueDate} onChange={(e) => setPlan({ ...plan, dueDate: e.target.value })} /></div>
          </div>
          <div className="space-y-1"><Label>Topics (optional)</Label><Input value={plan.topics} onChange={(e) => setPlan({ ...plan, topics: e.target.value })} placeholder="What these people should learn" /></div>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={go} disabled={busy || (scope === "PEOPLE" && people.length === 0) || (scope === "DEPARTMENT" && !dept)}>Assign</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ParticipantsDialog({ training, onClose, onChanged }: { training: TrainingRow | null; onClose: () => void; onChanged: () => void }) {
  const [rows, setRows] = useState<Assignment[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [planOf, setPlanOf] = useState("");
  const load = () => training && request<{ success: boolean; training: { assignments: Assignment[] } }>(`/training/trainings/${training.id}`).then((r) => r.success && setRows(r.training.assignments)).catch(() => {});
  useEffect(() => { load(); }, [training?.id]);
  if (!training) return null;
  const patch = async (a: Assignment, body: Record<string, unknown>) => {
    setBusy(a.id);
    try { const r = await request<{ success: boolean }>(`/training/assignments/${a.id}`, { method: "PATCH", body: JSON.stringify(body) }); if (r.success) { await load(); onChanged(); } } catch { notify.error("Could not save."); } finally { setBusy(null); }
  };
  const cert = async (a: Assignment) => {
    setBusy(a.id);
    try { const r = await request<{ success: boolean; message?: string }>(`/training/assignments/${a.id}/certificate`, { method: "POST", body: "{}" }); if (r.success) { await load(); openPdf(`/training/assignments/${a.id}/certificate`); } else notify.error(r.message || "Could not issue."); } catch (e: any) { notify.error(e?.message || "Could not issue."); } finally { setBusy(null); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="pr-8">{training.title} - attendance and results</DialogTitle></DialogHeader>
        {rows.length === 0 ? <p className="text-caption text-muted-foreground">No one is assigned yet.</p> : (
          <div className="space-y-2">
            {rows.map((a) => (
              <article key={a.id} className="space-y-3 rounded-card border border-border bg-card p-3">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><div className="text-body font-semibold text-foreground">{a.name}</div><div className="text-caption text-muted-foreground">{a.department}{a.feedbackRating ? ` · their rating ${a.feedbackRating}/5` : ""}</div></div>
                  <Button size="xs" variant="outline" onClick={() => setPlanOf(a.employeeId)}>Plan</Button>
                  {a.certificateNo ? <Button size="xs" variant="outline" onClick={() => openPdf(`/training/assignments/${a.id}/certificate`)}><Award className="w-3 h-3" /> {a.certificateNo.slice(-12)}</Button> : a.status === "COMPLETED" ? <Button size="xs" disabled={busy === a.id} onClick={() => cert(a)}>Issue certificate</Button> : null}
                </header>
                {a.feedbackComment && <p className="text-caption text-muted-foreground">“{a.feedbackComment}”</p>}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label>Status</Label><Combobox value={a.status} onChange={(v) => patch(a, { status: v })} options={Object.entries(A_LABEL).map(([value, label]) => ({ value, label }))} placeholder="Status" searchPlaceholder="Search..." disabled={busy === a.id} /></div>
                  <div className="space-y-1"><Label>Score (%)</Label><Input inputMode="decimal" defaultValue={a.score ?? ""} onBlur={(e) => { const v = e.target.value; if (String(a.score ?? "") !== v) patch(a, { score: v }); }} /></div>
                  <div className="space-y-1"><Label>Priority</Label><Combobox value={a.priority} onChange={(v) => v && patch(a, { priority: v })} options={PRIORITY} placeholder="Priority" searchPlaceholder="Search..." disabled={busy === a.id} /></div>
                  <div className="space-y-1"><Label>Complete by</Label><Input type="date" value={a.dueDate ?? ""} onChange={(e) => patch(a, { dueDate: e.target.value })} aria-label="Complete by" /></div>
                </div>
                <div className="space-y-1"><Label>Topics for this person</Label><Input defaultValue={a.topics ?? ""} onBlur={(e) => { if (e.target.value !== (a.topics ?? "")) patch(a, { topics: e.target.value }); }} placeholder="What they need to learn from it" /></div>
                {a.status === "COMPLETED" && (
                  <div className="space-y-2 rounded-field bg-muted/40 p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-label text-foreground">Is it being used on the job?</span>
                      <span className="flex gap-1" role="radiogroup" aria-label="Used on the job, 1 to 5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={a.appliedRating === n} disabled={busy === a.id} onClick={() => patch(a, { appliedRating: n })} className={`h-8 w-8 rounded-full border text-caption font-semibold ${a.appliedRating === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>{n}</button>)}</span>
                    </div>
                    <Input defaultValue={a.effectivenessNote ?? ""} onBlur={(e) => { if (e.target.value !== (a.effectivenessNote ?? "")) patch(a, { effectivenessNote: e.target.value }); }} placeholder="Effectiveness review: what changed, what is still needed" aria-label="Effectiveness review note" />
                    {a.effectivenessAt && <p className="text-caption text-muted-foreground">Reviewed {new Date(a.effectivenessAt).toLocaleDateString("en-GB")}</p>}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        {planOf && <TrainingPlanSheet empNo={planOf} onClose={() => setPlanOf("")} />}
      </DialogContent>
    </Dialog>
  );
}

function SkillsAndGaps({ skills, reloadSkills }: { skills: Skill[]; reloadSkills: () => void }) {
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [dir, setDir] = useState<DirectoryEmployee[]>([]);
  const [rate, setRate] = useState({ emp: "", skill: "", req: "3", cur: "1" });
  const [name, setName] = useState("");
  const [cat, setCat] = useState("");
  const loadGaps = () => request<{ success: boolean; data: Gap[] }>(`/training/gaps`).then((r) => r.success && setGaps(r.data)).catch(() => {});
  useEffect(() => { loadGaps(); tasksApi.directory().then((r) => r.success && setDir(r.employees)).catch(() => {}); }, []);
  const saveRating = async () => {
    try { const r = await request<{ success: boolean; message?: string }>(`/training/employee-skills`, { method: "PUT", body: JSON.stringify({ employeeId: rate.emp, skillId: rate.skill, requiredLevel: Number(rate.req), currentLevel: Number(rate.cur) }) }); if (r.success) { notify.success("Saved."); loadGaps(); } else notify.error(r.message || "Could not save."); } catch (e: any) { notify.error(e?.message || "Could not save."); }
  };
  const addSkill = async () => { if (!name.trim()) return; try { const r = await request<{ success: boolean }>(`/training/skills`, { method: "POST", body: JSON.stringify({ name, category: cat }) }); if (r.success) { setName(""); setCat(""); reloadSkills(); } } catch { notify.error("Could not add."); } };
  const renameSkill = async (s: Skill) => { const n = window.prompt("Skill name", s.name); if (!n || n === s.name) return; try { await request(`/training/skills/${s.id}`, { method: "PATCH", body: JSON.stringify({ name: n, category: s.category }) }); reloadSkills(); } catch { notify.error("Could not rename."); } };
  const delSkill = async (s: Skill) => { if (!(await askConfirm(`Delete "${s.name}"? Ratings for this skill are removed too.`))) return; try { await request(`/training/skills/${s.id}`, { method: "DELETE" }); reloadSkills(); loadGaps(); } catch { notify.error("Could not delete."); } };
  const assignSuggested = async (g: Gap, trainingId: string) => {
    try { const r = await request<{ success: boolean; message?: string }>(`/training/trainings/${trainingId}/assign`, { method: "POST", body: JSON.stringify({ scope: "PEOPLE", employeeIds: [g.employeeId] }) }); if (r.success) { notify.success("Assigned."); loadGaps(); } else notify.error(r.message || "We couldn't assign that just now. Please try again."); } catch { notify.error("We couldn't assign that just now. Please try again."); }
  };
  return (
    <div className="grid gap-5 @3xl:grid-cols-2">
      <section className="space-y-3">
        <h2 className="text-section text-foreground">Skill list</h2>
        <div className="flex gap-2"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a skill" /><Input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Category" className="w-36" /><Button write size="sm" onClick={addSkill} disabled={!name.trim()}><Plus className="w-3.5 h-3.5" /></Button></div>
        <div className="rounded-card border border-border divide-y divide-border max-h-[28rem] overflow-y-auto">
          {skills.map((s) => (<div key={s.id} className="flex items-center justify-between px-3 py-1.5 text-caption"><span><span className="text-foreground">{s.name}</span>{s.category && <span className="text-muted-foreground"> · {s.category}</span>}</span><span className="flex gap-1"><WriteButton className="p-1 text-muted-foreground hover:text-foreground" onClick={() => renameSkill(s)} title="Rename"><Pencil className="w-3 h-3" /></WriteButton><button className="p-1 text-muted-foreground hover:text-crit" onClick={() => delSkill(s)} title="Delete"><Trash2 className="w-3 h-3" /></button></span></div>))}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-section text-foreground">Rate a person against a skill</h2>
        <div className="rounded-card border border-border p-3 space-y-2">
          <Combobox value={rate.emp} onChange={(v) => setRate({ ...rate, emp: v })} options={dir.map((d) => ({ value: d.EMPNO, label: d.name, hint: d.department ?? undefined }))} placeholder="Choose a person" searchPlaceholder="Search people..." />
          <Combobox value={rate.skill} onChange={(v) => setRate({ ...rate, skill: v })} options={skills.map((s) => ({ value: s.id, label: s.name, hint: s.category ?? undefined }))} placeholder="Choose a skill" searchPlaceholder="Search skills..." />
          <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Level the job needs (0 to 5)</Label><Combobox value={rate.req} onChange={(v) => setRate({ ...rate, req: v })} options={LEVELS} placeholder="Level" searchPlaceholder="Search..." /></div><div className="space-y-1"><Label>Level the person has now</Label><Combobox value={rate.cur} onChange={(v) => setRate({ ...rate, cur: v })} options={LEVELS} placeholder="Level" searchPlaceholder="Search..." /></div></div>
          <Button write size="sm" onClick={saveRating} disabled={!rate.emp || !rate.skill}>Save rating</Button>
        </div>
        <h2 className="text-section text-foreground">Training gaps</h2>
        {gaps.length === 0 ? <div className="flex justify-end"><Hint>No gaps yet. Rate people against skills to see where training is needed.</Hint></div> : (
          <div className="rounded-card border border-border divide-y divide-border max-h-[24rem] overflow-y-auto">
            {gaps.map((g) => (
              <div key={g.employeeId + g.skillId} className="px-3 py-2 text-caption space-y-1">
                <div className="flex justify-between"><span className="text-label text-foreground">{g.name} <span className="text-muted-foreground font-normal">· {g.skill}</span></span><Badge variant="warning">Needs +{g.gap}</Badge></div>
                <div className="text-muted-foreground">Has {g.currentLevel}, job needs {g.requiredLevel}</div>
                {g.suggested.length ? <div className="flex flex-wrap gap-1.5">{g.suggested.map((s) => s.alreadyAssigned ? <Badge key={s.id} variant="success">{s.title} (assigned)</Badge> : <Button key={s.id} size="xs" variant="outline" onClick={() => assignSuggested(g, s.id)}>Assign: {s.title}</Button>)}</div> : <div className="text-muted-foreground">No planned training covers this skill yet.</div>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function TrainingHrms() {
  const [tab, setTab] = useState<"trainings" | "calendar" | "skills">("trainings");
  const [rows, setRows] = useState<TrainingRow[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<TrainingRow | "new" | null>(null);
  const [assign, setAssign] = useState<TrainingRow | null>(null);
  const [people, setPeople] = useState<TrainingRow | null>(null);
  const load = async () => {
    setLoading((v) => v); setError(null);
    try { const r = await request<{ success: boolean; data: TrainingRow[]; message?: string }>(`/training/trainings`); if (r.success) setRows(r.data); else setError(r.message || "Could not load."); } catch (e: any) { setError(e?.message || "Manage training is done by HR. Please ask them if you need a hand."); }
    finally { setLoading(false); }
  };
  const loadSkills = () => request<{ success: boolean; data: Skill[] }>(`/training/skills`).then((r) => r.success && setSkills(r.data)).catch(() => {});
  useEffect(() => { load(); loadSkills(); }, []);
  useLiveRefresh(() => { void load(); void loadSkills(); });
  const decide = async (t: TrainingRow, approve: boolean) => { try { await request(`/training/requests/${t.id}/decide`, { method: "POST", body: JSON.stringify({ approve }) }); notify.success(approve ? "Accepted. Set the date and trainer with Edit." : "Declined."); void load(); } catch (e: any) { notify.error(e?.message || "Could not save."); } };
  const remind = async () => { try { const r = await request<{ success: boolean; sent: number }>(`/training/remind`, { method: "POST", body: "{}" }); notify.success(`${r.sent} reminder${r.sent === 1 ? "" : "s"} sent.`); } catch { notify.error("Could not send reminders."); } };
  const cost = useMemo(() => rows.reduce((a, r) => a + (r.cost ? r.cost * Math.max(1, r.assigned) : 0), 0), [rows]);
  return (
    <PageContainer title="Training">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid w-full grid-cols-3 gap-1 rounded-field border border-border bg-muted/40 p-1 md:w-auto" role="tablist" aria-label="Training">
            {(["trainings", "calendar", "skills"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-10 rounded-field px-3 text-label font-semibold ${tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>{k === "trainings" ? "Plan" : k === "calendar" ? "Calendar" : "Skills"}</button>)}
          </div>
          <div className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto">
            <Button write variant="outline" size="sm" onClick={remind}><Bell className="w-3.5 h-3.5" /> Send reminders</Button>
            <Button write size="sm" onClick={() => setEdit("new")}><Plus className="w-3.5 h-3.5" /> New training</Button>
          </div>
        </div>
        {error ? <p className="text-caption text-crit">{error}</p> : tab === "calendar" ? <TrainingCalendar /> : tab === "skills" ? <SkillsAndGaps skills={skills} reloadSkills={loadSkills} /> : (
          <>
            {cost > 0 && <p className="text-caption text-muted-foreground">External training fees across the plan (fees x people assigned): <span className="text-foreground font-medium">{inr(cost)}</span></p>}
            <ul className="space-y-3 md:hidden">
              {rows.length === 0 && <li className="rounded-card border border-dashed border-border bg-card px-4 py-10 text-center text-caption text-muted-foreground">{loading ? "Loading." : "No trainings yet. Add the first one."}</li>}
              {rows.map((t) => {
                const pct = t.assigned ? Math.round((t.completed / t.assigned) * 100) : 0;
                const senior = ["DIRECTOR", "MANAGEMENT"].includes(String(getCurrentUser()?.role));
                return (
                  <li key={t.id} className="rounded-card border border-border bg-card p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-body font-semibold text-foreground break-words">{t.title}</div>
                        <div className="text-caption text-muted-foreground">{t.kind === "EXTERNAL" ? "External" : "Internal"}{t.durationHours ? ` · ${t.durationHours} h` : ""}{t.cost ? ` · ${inr(t.cost)}` : ""}</div>
                      </div>
                      <Badge variant={STATUS_TONE[t.status] ?? "secondary"} className="shrink-0">{t.status.charAt(0) + t.status.slice(1).toLowerCase()}</Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 text-caption">
                      <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">When</dt><dd className="text-body text-foreground">{formatDisplayDate(t.startDate) || "Not set"}{t.endDate && t.endDate !== t.startDate ? ` to ${formatDisplayDate(t.endDate)}` : ""}</dd></div>
                      <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">Trainer</dt><dd className="text-body text-foreground break-words">{t.trainer || t.vendor || "Not set"}</dd></div>
                    </dl>
                    <div className="mt-3">
                      <div className="flex justify-between text-caption"><span className="text-muted-foreground">People</span><span className="font-medium text-foreground">{t.completed} of {t.assigned} done</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
                    </div>
                    {t.link && <a href={t.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-caption text-primary hover:underline"><ExternalLink className="w-3 h-3" /> Training link</a>}
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {t.status === "REQUESTED" ? (senior ? <><Button size="sm" onClick={() => decide(t, true)}>Accept</Button><Button size="sm" variant="outline" onClick={() => decide(t, false)}>Decline</Button></> : <span className="col-span-2 self-center text-caption text-muted-foreground">With senior management</span>) : <Button write size="sm" variant="outline" onClick={() => setAssign(t)}><Users className="w-3.5 h-3.5" /> Assign</Button>}
                      <Button size="sm" variant="outline" onClick={() => setPeople(t)}>{t.status === "REQUESTED" ? "Who" : "Attendance"}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEdit(t)}><Pencil className="w-3.5 h-3.5" /> Edit</Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden rounded-card border border-border overflow-x-auto md:block">
              <Table className="w-full text-caption">
                <TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">Training</TableHead><TableHead className="px-3 py-2">When</TableHead><TableHead className="px-3 py-2">Trainer / vendor</TableHead><TableHead className="px-3 py-2">People</TableHead><TableHead className="px-3 py-2">Status</TableHead><TableHead className="px-3 py-2">Action</TableHead></TableRow></TableHeader>
                <TableBody>
                  {rows.length === 0 ? <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">{loading ? "Loading." : "No trainings yet. Add the first one."}</TableCell></TableRow> : rows.map((t) => (
                    <TableRow key={t.id} className="border-t border-border align-top">
                      <TableCell className="px-3 py-2"><div className="text-label text-foreground">{t.title}</div><div className="text-muted-foreground">{t.kind === "EXTERNAL" ? "External" : "Internal"}{t.cost ? ` · ${inr(t.cost)}` : ""}{t.durationHours ? ` · ${t.durationHours} h` : ""}</div>{t.link && <a href={t.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="w-3 h-3" /> link</a>}</TableCell>
                      <TableCell className="px-3 py-2 whitespace-nowrap">{formatDisplayDate(t.startDate) || "-"}{t.endDate && t.endDate !== t.startDate ? ` to ${formatDisplayDate(t.endDate)}` : ""}</TableCell>
                      <TableCell className="px-3 py-2">{t.trainer || t.vendor || "-"}{t.trainer && t.vendor ? <div className="text-muted-foreground">{t.vendor}</div> : null}</TableCell>
                      <TableCell className="px-3 py-2 whitespace-nowrap">{t.completed}/{t.assigned} done</TableCell>
                      <TableCell className="px-3 py-2"><Badge variant={STATUS_TONE[t.status] ?? "secondary"}>{t.status.charAt(0) + t.status.slice(1).toLowerCase()}</Badge></TableCell>
                      <TableCell className="px-3 py-2"><div className="flex flex-wrap gap-1.5">{t.status === "REQUESTED" ? (["DIRECTOR", "MANAGEMENT"].includes(String(getCurrentUser()?.role)) ? <><Button size="xs" onClick={() => decide(t, true)}>Accept</Button><Button size="xs" variant="outline" onClick={() => decide(t, false)}>Decline</Button></> : <span className="self-center text-caption text-muted-foreground">With senior management</span>) : <Button write size="xs" variant="outline" onClick={() => setAssign(t)}><Users className="w-3 h-3" /> Assign</Button>}<Button size="xs" variant="outline" onClick={() => setPeople(t)}>{t.status === "REQUESTED" ? "Who" : "Attendance"}</Button><Button size="xs" variant="ghost" onClick={() => setEdit(t)}><Pencil className="w-3 h-3" /></Button></div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
      <TrainingDialog initial={edit} skills={skills} onClose={() => setEdit(null)} onDone={load} onSkillAdded={loadSkills} />
      <AssignDialog training={assign} onClose={() => setAssign(null)} onDone={load} />
      <ParticipantsDialog training={people} onClose={() => setPeople(null)} onChanged={load} />
    </PageContainer>
  );
}
