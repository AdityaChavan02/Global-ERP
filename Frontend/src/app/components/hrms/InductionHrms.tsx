import { formatDisplayDate } from "../../utils/dateFormat";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { WriteButton } from "../ui/view-only";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useEffect, useState } from "react";
import { Plus, Trash2, Check } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";

import { askConfirm } from "../ui/confirm-dialog";
interface Row { id: string; employeeId: string; name: string; department: string | null; designation: string | null; startDate: string; status: string; total: number; done: number; overdue: number }
interface Task { id: string; title: string; owner: string; dueDate: string | null; doneAt: string | null; remarks: string | null }
interface Tpl { id: string; title: string; owner: string; dueDays: number }
const OWNERS = [{ value: "HR", label: "HR" }, { value: "HOD", label: "Department head" }, { value: "EMPLOYEE", label: "The employee" }, { value: "IT", label: "IT" }];
const OWNER_LABEL: Record<string, string> = { HR: "HR", HOD: "Department head", EMPLOYEE: "Employee", IT: "IT" };
const today = () => new Date().toISOString().slice(0, 10);

function Detail({ empNo, onClose, onChanged }: { empNo: string | null; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<{ name: string; induction: { status: string; startDate: string; tasks: Task[] } | null; canTick: { hr: boolean; hod: boolean; employee: boolean } } | null>(null);
  const load = () => empNo && request<any>(`/induction/of/${empNo}`).then((r) => r.success && setData(r)).catch(() => notify.error("We couldn't open that just now. Please try again."));
  useEffect(() => { setData(null); load(); }, [empNo]);
  if (!empNo) return null;
  const tick = async (t: Task, done: boolean) => {
    try { const r = await request<{ success: boolean; message?: string }>(`/induction/tasks/${t.id}`, { method: "PATCH", body: JSON.stringify({ done }) }); if (r.success) { await load(); onChanged(); } else notify.error(r.message || "Could not save."); } catch (e: any) { notify.error(e?.message || "Could not save."); }
  };
  const can = (t: Task) => !!data && (data.canTick.hr || (t.owner === "HOD" && data.canTick.hod) || (t.owner === "EMPLOYEE" && data.canTick.employee));
  const today_ = today();
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Induction - {data?.name ?? ""}</DialogTitle></DialogHeader>
        {!data ? <p className="text-caption text-muted-foreground">Loading.</p> : !data.induction ? <p className="text-caption text-muted-foreground">No induction has been started.</p> : (
          <div className="space-y-1.5">
            <p className="text-caption text-muted-foreground">Started {formatDisplayDate(data.induction.startDate)}. {data.induction.status === "COMPLETE" ? "Complete." : ""}</p>
            {data.induction.tasks.map((t) => (
              <div key={t.id} className="flex items-start gap-3 rounded-field border border-border px-3 py-2">
                <WriteButton disabled={!can(t)} onClick={() => tick(t, !t.doneAt)} className={`mt-0.5 h-5 w-5 shrink-0 rounded border flex items-center justify-center ${t.doneAt ? "bg-good border-good text-white" : "border-border"} ${can(t) ? "cursor-pointer" : "opacity-50 cursor-not-allowed"}`} title={can(t) ? "Tick when done" : "This item belongs to " + OWNER_LABEL[t.owner]}>{t.doneAt && <Check className="w-3 h-3" />}</WriteButton>
                <div className="flex-1"><div className={`text-caption ${t.doneAt ? "line-through text-muted-foreground" : "text-foreground"}`}>{t.title}</div><div className="text-caption text-muted-foreground">{OWNER_LABEL[t.owner]}{t.dueDate ? ` · due ${t.dueDate}` : ""}</div></div>
                {!t.doneAt && t.dueDate && t.dueDate < today_ && <Badge variant="critical">Overdue</Badge>}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StartDialog({ open, onClose, onDone, preset }: { open: boolean; onClose: () => void; onDone: () => void; preset?: string }) {
  const [dir, setDir] = useState<DirectoryEmployee[]>([]);
  const [emp, setEmp] = useState(preset ?? "");
  const [start, setStart] = useState(today());
  const [busy, setBusy] = useState(false);
  useEffect(() => { setEmp(preset ?? ""); }, [preset]);
  useEffect(() => { tasksApi.directory().then((r) => r.success && setDir(r.employees)).catch(() => {}); }, []);
  const go = async () => { setBusy(true); try { const r = await request<{ success: boolean; message?: string }>(`/induction/start`, { method: "POST", body: JSON.stringify({ employeeId: emp, startDate: start }) }); if (r.success) { notify.success("Induction started."); onDone(); onClose(); } else notify.error(r.message || "Could not start."); } catch (e: any) { notify.error(e?.message || "Could not start."); } finally { setBusy(false); } };
  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Start an induction</DialogTitle></DialogHeader>
        <div className="space-y-3"><div className="space-y-1"><Label>New joiner</Label><Combobox value={emp} onChange={setEmp} options={dir.map((d) => ({ value: d.EMPNO, label: d.name, hint: d.department ?? undefined }))} placeholder="Choose a person" searchPlaceholder="Search people..." /></div><div className="space-y-1"><Label>Starts on</Label><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div></div>
        <DialogFooter><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={go} disabled={busy || !emp}>Start</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplateEditor() {
  const [items, setItems] = useState<Tpl[]>([]);
  const [t, setT] = useState(""); const [o, setO] = useState("HR"); const [d, setD] = useState("1");
  const load = () => request<{ success: boolean; data: Tpl[] }>(`/induction/template`).then((r) => r.success && setItems(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  const add = async () => { try { const r = await request<{ success: boolean }>(`/induction/template`, { method: "POST", body: JSON.stringify({ title: t, owner: o, dueDays: Number(d) || 1 }) }); if (r.success) { setT(""); load(); } } catch { notify.error("Could not add."); } };
  const del = async (x: Tpl) => { if (!(await askConfirm(`Remove "${x.title}" from the checklist? Inductions already started keep it.`))) return; try { await request(`/induction/template/${x.id}`, { method: "DELETE" }); load(); } catch { notify.error("Could not remove."); } };
  return (
    <div className="space-y-3 max-w-2xl">
      <div className="flex flex-wrap gap-2"><Input className="flex-1 min-w-[14rem]" value={t} onChange={(e) => setT(e.target.value)} placeholder="New checklist item" /><div className="w-44"><Combobox value={o} onChange={setO} options={OWNERS} placeholder="Owner" searchPlaceholder="Search..." /></div><Input className="w-24" inputMode="numeric" value={d} onChange={(e) => setD(e.target.value.replace(/\D/g, ""))} title="Days after joining" /><Button write size="sm" onClick={add} disabled={!t.trim()}><Plus className="w-3.5 h-3.5" /> Add</Button></div>
      <div className="rounded-card border border-border divide-y divide-border">{items.map((x) => <div key={x.id} className="flex items-center justify-between px-3 py-1.5 text-caption"><span className="text-foreground">{x.title}<span className="text-muted-foreground"> · {OWNER_LABEL[x.owner]} · day {x.dueDays}</span></span><WriteButton className="p-1 text-muted-foreground hover:text-crit" onClick={() => del(x)}><Trash2 className="w-3 h-3" /></WriteButton></div>)}</div>
    </div>
  );
}


/** The person's own induction checklist, in My HR: what has been done, what is waiting for them, and who owns each item. */
function MyInduction() {
  const me = getCurrentUser();
  const empNo = me?.employee_id ?? "";
  const [data, setData] = useState<{ name: string; induction: { status: string; startDate: string; tasks: Task[] } | null; canTick: { hr: boolean; hod: boolean; employee: boolean } } | null>(null);
  const [loading, setLoading] = useState(true);
  const load = () => { setLoading((v) => v); return request<any>(`/induction/of/${empNo}`).then((r) => r.success && setData(r)).catch(() => undefined).finally(() => setLoading(false)); };
  useEffect(() => { if (empNo) load(); else setLoading(false); }, [empNo]);
  const tick = async (t: Task, done: boolean) => {
    try { const r = await request<{ success: boolean; message?: string }>(`/induction/tasks/${t.id}`, { method: "PATCH", body: JSON.stringify({ done }) }); if (r.success) await load(); else notify.error(r.message || "Could not save."); } catch { notify.error("Could not save."); }
  };
  const today_ = today();
  const tasks = data?.induction?.tasks ?? [];
  const doneCount = tasks.filter((t) => t.doneAt).length;
  return (
    <PageContainer title="My Induction">
      <div className="space-y-4 max-w-2xl">
        {loading && !data ? <p className="text-caption text-muted-foreground">Loading.</p> : !data?.induction ? (
          <div className="rounded-card border border-dashed border-border p-10 text-center text-caption text-muted-foreground">No induction has been started for you.</div>
        ) : (
          <>
            <div className="rounded-card border border-border bg-card p-4">
              <div className="flex items-center justify-between"><span className="text-label text-foreground">{doneCount} of {tasks.length} done</span><span className="text-caption text-muted-foreground">Started {formatDisplayDate(data.induction.startDate)}{data.induction.status === "COMPLETE" ? " · Complete" : ""}</span></div>
              <div className="mt-2 h-1.5 rounded bg-muted overflow-hidden"><div className="h-full bg-good" style={{ width: `${tasks.length ? (doneCount / tasks.length) * 100 : 0}%` }} /></div>
            </div>
            <div className="space-y-1.5">
              {tasks.map((t) => (
                <div key={t.id} className="flex items-start gap-3 rounded-field border border-border px-3 py-2">
                  <button disabled={t.owner !== "EMPLOYEE" || !data.canTick.employee} onClick={() => tick(t, !t.doneAt)} className={`mt-0.5 h-5 w-5 shrink-0 rounded border flex items-center justify-center ${t.doneAt ? "bg-good border-good text-white" : "border-border"} disabled:opacity-60`}>{t.doneAt && <Check className="w-3 h-3" />}</button>
                  <div className="flex-1">
                    <div className={`text-caption ${t.doneAt ? "line-through text-muted-foreground" : "text-foreground"}`}>{t.title}</div>
                    <div className="text-caption text-muted-foreground">{t.owner === "EMPLOYEE" ? "You" : OWNER_LABEL[t.owner] ?? t.owner}{t.dueDate ? ` · by ${t.dueDate}` : ""}</div>
                  </div>
                  {!t.doneAt && t.dueDate && t.dueDate < today_ && <Badge variant="critical">Overdue</Badge>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
function InductionManage() {
  const me = getCurrentUser();
  const hr = worksFor(me, "induction");
  const [tab, setTab] = useState<"list" | "template">("list");
  const [rows, setRows] = useState<Row[]>([]);
  const [waiting, setWaiting] = useState<{ employeeId: string; name: string; department: string | null; joined: string }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [starting, setStarting] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    setLoading((v) => v); setError(null);
    try { const r = await request<{ success: boolean; data: Row[]; waiting: any[]; message?: string }>(`/induction`); if (r.success) { setRows(r.data.filter((x) => x.employeeId !== me?.employee_id)); setWaiting(r.waiting); } else setError(r.message || "Could not load."); } catch { setError("mine"); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  useLiveRefresh(() => void load());
  const staff = error === null;
  return (
    <PageContainer title="Induction">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">{hr && (["list", "template"] as const).map((k) => <Button write key={k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{k === "list" ? "Inductions" : "Checklist"}</Button>)}</div>
          <div className="flex gap-2">{hr && <Button write size="sm" onClick={() => setStarting(null)}><Plus className="w-3.5 h-3.5" /> Start induction</Button>}</div>
        </div>
        {!staff ? (
          <div className="space-y-2"><p className="text-caption text-muted-foreground">Your induction checklist.</p><Button size="sm" onClick={() => setOpen(me?.employee_id ?? "")}>Open my induction</Button></div>
        ) : tab === "template" && hr ? <TemplateEditor /> : (
          <>
            {waiting.length > 0 && (
              <div className="rounded-card border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5"><div className="text-label text-foreground">New joiners without an induction</div>{waiting.map((w) => <div key={w.employeeId} className="flex items-center justify-between text-caption"><span>{w.name} · {w.department ?? ""} · joined {w.joined}</span><Button write size="xs" onClick={() => setStarting(w.employeeId)}>Start</Button></div>)}</div>
            )}
            <div className="rounded-card border border-border overflow-x-auto">
              <Table className="w-full text-caption"><TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">Person</TableHead><TableHead className="px-3 py-2">Started</TableHead><TableHead className="px-3 py-2">Progress</TableHead><TableHead className="px-3 py-2">Status</TableHead><TableHead className="px-3 py-2" /></TableRow></TableHeader>
                <TableBody>{rows.length === 0 ? <TableRow><TableCell colSpan={5} className="px-3 py-10 text-center text-muted-foreground">{loading ? "Loading." : "No inductions yet."}</TableCell></TableRow> : rows.map((r) => (
                  <TableRow key={r.id} className="border-t border-border"><TableCell className="px-3 py-2"><div className="text-label text-foreground">{r.name}</div><div className="text-muted-foreground">{r.department}{r.designation ? ` · ${r.designation}` : ""}</div></TableCell><TableCell className="px-3 py-2">{formatDisplayDate(r.startDate)}</TableCell>
                    <TableCell className="px-3 py-2"><div className="h-1.5 w-28 rounded bg-muted overflow-hidden"><div className="h-full bg-good" style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%` }} /></div><div className="text-muted-foreground mt-0.5">{r.done}/{r.total}{r.overdue ? ` · ${r.overdue} overdue` : ""}</div></TableCell>
                    <TableCell className="px-3 py-2"><Badge variant={r.status === "COMPLETE" ? "success" : r.overdue ? "critical" : "warning"}>{r.status === "COMPLETE" ? "Complete" : r.overdue ? "Overdue items" : "In progress"}</Badge></TableCell><TableCell className="px-3 py-2"><Button size="xs" variant="outline" onClick={() => setOpen(r.employeeId)}>Open</Button></TableCell></TableRow>
                ))}</TableBody></Table>
            </div>
          </>
        )}
      </div>
      <Detail empNo={open} onClose={() => setOpen(null)} onChanged={load} />
      <StartDialog open={starting !== undefined} preset={starting ?? undefined} onClose={() => setStarting(undefined)} onDone={load} />
    </PageContainer>
  );
}

/** mine: the person's own checklist in My HR. manage: everyone else's, for HR and department heads. */
export default function InductionHrms({ mode = "manage" }: { mode?: "mine" | "manage" }) {
  return mode === "mine" ? <MyInduction /> : <InductionManage />;
}
