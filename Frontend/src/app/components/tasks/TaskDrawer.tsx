import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Check, MessageSquare, Play, Square, Clock, X, Flag, Paperclip, Send } from "lucide-react";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { tasksApi, Task, TaskStatus, TaskPriority, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, PRIORITY_ORDER, initials, hashColor } from "./taskMeta";
import { DueDate } from "../ui/due-date";
import { getCurrentUser } from "../../utils/auth";
import ReminderButton from "../reminders/ReminderButton";
import { EmployeeProfileDrawer } from "../hr/EmployeeProfileDrawer";

const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m` : `${s}s`;
};

/** Elapsed time-tracking total. Owns its own 1s tick ONLY while a timer is
 * running, so the parent TaskDrawer does not reconcile every second. */
function LiveDuration({
  baseSeconds, runningSince, estimateSeconds,
}: { baseSeconds: number; runningSince: string | null; estimateSeconds: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!runningSince) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [runningSince]);
  const total = baseSeconds
    + (runningSince ? Math.max(0, Math.round((now - new Date(runningSince).getTime()) / 1000)) : 0);
  return <>{fmtDur(total)}{estimateSeconds ? ` / ${fmtDur(estimateSeconds)}` : ""}</>;
}

function Avatar({ name }: { name: string }) {
  return (
    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-overline ${hashColor(name)}`}>
      {initials(name)}
    </span>
  );
}

export default function TaskDrawer({
  taskId,
  onClose,
  onChanged,
  directory,
}: {
  taskId: string | null;
  onClose: () => void;
  onChanged: () => void;
  directory: DirectoryEmployee[];
}) {
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [activityWidth, setActivityWidth] = useState(() => {
    try {
      const saved = localStorage.getItem("globalerp-activity-width");
      return saved ? parseInt(saved, 10) : 320;
    } catch {
      return 320;
    }
  });
  const startResizing = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.pageX;
    const startWidth = activityWidth;
    let latest = startWidth;
    const onMouseMove = (moveEvent: MouseEvent) => {
      latest = Math.min(Math.max(startWidth + (startX - moveEvent.pageX), 250), 600);
      setActivityWidth(latest);
    };
    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      try { localStorage.setItem("globalerp-activity-width", String(latest)); } catch { /* ignore */ }
    };
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };
  const [newItem, setNewItem] = useState("");
  const [comment, setComment] = useState("");
  const [showAssignPicker, setShowAssignPicker] = useState(false);
  const [assignQuery, setAssignQuery] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [selectedEmpNo, setSelectedEmpNo] = useState<string | null>(null);
  const me = getCurrentUser();
  const dirMap = useMemo(() => new Map(directory.map((d) => [d.EMPNO, d.name])), [directory]);
  const descTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const res = await tasksApi.get(taskId);
      setTask(res.task);
      setTitle(res.task.title);
      setDesc(res.task.description ?? "");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (taskId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  const myRunning = task?.timeEntries?.find((e) => e.employeeId === me?.employee_id && !e.endedAt) ?? null;

  if (!taskId) return null;

  const patch = async (data: Partial<Task>) => {
    if (!task) return;
    const res = await tasksApi.update(task.id, data);
    setTask((t) => (t ? { ...t, ...res.task } : res.task));
    onChanged();
  };

  const commitTitle = () => {
    if (task && title.trim() && title !== task.title) patch({ title: title.trim() });
  };
  const onDescChange = (v: string) => {
    setDesc(v);
    if (descTimer.current) clearTimeout(descTimer.current);
    descTimer.current = setTimeout(() => patch({ description: v }), 600);
  };

  const toggleChecklist = async (id: string, done: boolean) => {
    await tasksApi.updateChecklist(id, { done });
    setTask((t) => (t ? { ...t, checklist: t.checklist.map((c) => (c.id === id ? { ...c, done } : c)) } : t));
  };
  const addChecklist = async () => {
    if (!task || !newItem.trim()) return;
    const res = await tasksApi.addChecklist(task.id, newItem.trim());
    setTask((t) => (t ? { ...t, checklist: [...t.checklist, res.item] } : t));
    setNewItem("");
  };
  const removeChecklist = async (id: string) => {
    await tasksApi.removeChecklist(id);
    setTask((t) => (t ? { ...t, checklist: t.checklist.filter((c) => c.id !== id) } : t));
  };
  const patchItem = async (id: string, data: { assigneeId?: string | null; dueDate?: string | null; timeSeconds?: number }) => {
    setTask((t) => (t ? { ...t, checklist: t.checklist.map((c) => (c.id === id ? { ...c, ...data } : c)) } : t));
    await tasksApi.updateChecklist(id, data);
  };

  const toggleAssignee = async (empno: string) => {
    if (!task) return;
    const cur = task.assignees.map((a) => a.employeeId);
    const next = cur.includes(empno) ? cur.filter((e) => e !== empno) : [...cur, empno];
    const res = await tasksApi.setAssignees(task.id, next);
    setTask((t) => (t ? { ...t, assignees: res.task.assignees } : t));
    onChanged();
  };

  const postComment = async () => {
    if (!task || !comment.trim()) return;
    const res = await tasksApi.addComment(task.id, comment.trim());
    setTask((t) => (t ? { ...t, comments: [...(t.comments ?? []), res.comment], activity: t.activity } : t));
    setComment("");
    load();
  };

  // ── time tracking ──
  const toggleTimer = async () => {
    if (!task) return;
    if (myRunning) await tasksApi.timeStop(task.id);
    else await tasksApi.timeStart(task.id);
    load();
  };
  const addTag = async (raw: string) => {
    if (!task) return;
    const t = raw.trim().toLowerCase();
    if (!t || task.tags.includes(t)) return;
    await patch({ tags: [...task.tags, t] });
    setTagInput("");
  };
  const removeTag = async (t: string) => {
    if (!task) return;
    await patch({ tags: task.tags.filter((x) => x !== t) });
  };

  const doneCount = task?.checklist.filter((c) => c.done).length ?? 0;
  const filteredDir = directory
    .filter((d) => !assignQuery || d.name.toLowerCase().includes(assignQuery.toLowerCase()) || d.EMPNO.toLowerCase().includes(assignQuery.toLowerCase()))
    .slice(0, 20);

  const activityText = (a: NonNullable<Task["activity"]>[number]) => {
    const who = a.actorEmpno === me?.employee_id ? "You" : dirMap.get(a.actorEmpno) ?? a.actorEmpno;
    switch (a.kind) {
      case "created": return `${who} created this task`;
      case "status": return `${who} changed status ${a.fromValue ? `from ${STATUS_META[a.fromValue as TaskStatus]?.label ?? a.fromValue} ` : ""}to ${STATUS_META[a.toValue as TaskStatus]?.label ?? a.toValue}`;
      case "priority": return `${who} set priority to ${PRIORITY_META[a.toValue as TaskPriority]?.label ?? a.toValue}`;
      case "due_date": return `${who} ${a.toValue ? `set the due date to ${a.toValue}` : "cleared the due date"}`;
      case "assignee": return `${who} updated assignees`;
      case "title": return `${who} renamed the task`;
      case "checklist": return `${who} updated the checklist`;
      case "comment": return `${who} commented`;
      default: return `${who} updated ${a.kind}`;
    }
  };

  return (
    <>
    <ResizableDrawer
      open={!!taskId}
      onClose={onClose}
      storageKey="globalerp.taskDrawer.width"
      size="wide"
      bodyScroll={false}
      title={task ? (
        <div className="flex items-center gap-3">
          {task.parent && <span className="text-caption text-muted-foreground">Subtask of {task.parent.title}</span>}
          <ReminderButton entityType="Task" entityId={task.id} title={task.title} />
        </div>
      ) : null}
    >
      {loading && !task && <div className="p-6 text-body text-muted-foreground">Loading...</div>}
      {task && (
        <div className="flex-1 min-w-0 overflow-y-auto overscroll-contain p-5 space-y-5">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            className="text-section font-bold text-foreground border-transparent bg-transparent px-0 focus-visible:border-border h-auto py-1"
          />

          {/* property grid */}
          <div className="grid grid-cols-[110px_1fr] gap-y-3 gap-x-3 text-label items-center">
            <span className="text-muted-foreground">Status</span>
            <Select value={task.status} onValueChange={(v) => patch({ status: v as TaskStatus })}>
              <SelectTrigger className="h-8 w-fit min-w-40 border-0 shadow-none focus:ring-0 px-0 hover:bg-transparent data-[state=open]:bg-transparent">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_META[task.status].bg} ${STATUS_META[task.status].text}`}>
                  {(() => {
                    const StatusIcon = STATUS_META[task.status].icon;
                    return <StatusIcon className="w-4 h-4" />;
                  })()}
                  {STATUS_META[task.status].label}
                </span>
              </SelectTrigger>
              <SelectContent>
                {STATUS_ORDER.map((s) => (
                  <SelectItem key={s} value={s}>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_META[s].bg} ${STATUS_META[s].text}`}>
                      {(() => {
                        const StatusIcon = STATUS_META[s].icon;
                        return <StatusIcon className="w-3.5 h-3.5" />;
                      })()}
                      {STATUS_META[s].label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-muted-foreground">Type</span>
            <Select value={task.taskType || "General"} onValueChange={(v) => patch({ taskType: v })}>
              <SelectTrigger className="h-8 w-fit min-w-32 border-0 shadow-none focus:ring-0 px-0 hover:bg-transparent data-[state=open]:bg-transparent">
                <span className="inline-flex items-center gap-1.5 rounded-field px-2.5 py-1 text-xs font-medium bg-muted text-foreground">
                  {task.taskType || "General"}
                </span>
              </SelectTrigger>
              <SelectContent>
                {["General", "Coding", "Testing", "Documentation", "Drafting", "Design"].map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-muted-foreground">Priority</span>
            <Select value={task.priority} onValueChange={(v) => patch({ priority: v as TaskPriority })}>
              <SelectTrigger className="h-8 w-fit min-w-32 border-0 shadow-none focus:ring-0 px-0 hover:bg-transparent data-[state=open]:bg-transparent">
                {task.priority !== "NONE" ? (
                  <span className={`inline-flex items-center gap-1 ${PRIORITY_META[task.priority].flagColor}`}>
                    <Flag className="w-3.5 h-3.5" fill="currentColor" /> {PRIORITY_META[task.priority].label}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-muted-foreground/50">
                    <Flag className="w-3.5 h-3.5" /> None
                  </span>
                )}
              </SelectTrigger>
              <SelectContent>
                {PRIORITY_ORDER.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p !== "NONE" ? (
                      <span className={`inline-flex items-center gap-1 ${PRIORITY_META[p].flagColor}`}>
                        <Flag className="w-3.5 h-3.5" fill="currentColor" /> {PRIORITY_META[p].label}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-muted-foreground/50">
                        <Flag className="w-3.5 h-3.5" /> None
                      </span>
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-muted-foreground">Dates</span>
            <div className="flex items-center gap-2">
              <DatePicker value={task.startDate || null} onChange={(v) => patch({ startDate: v ?? null })} size="sm" className="w-36" />
              <span className="text-muted-foreground">to</span>
              <DatePicker value={task.dueDate || null} onChange={(v) => patch({ dueDate: v ?? null })} size="sm" className="w-36" />
            </div>

            <span className="text-muted-foreground self-start pt-1.5">Assignees</span>
            <div className="relative">
              <div className="flex flex-wrap items-center gap-1.5">
                {task.assignees.map((a) => (
                  <div key={a.employeeId} className="flex items-center gap-1 rounded-full bg-muted pl-0.5 pr-1 py-0.5 group border border-transparent hover:border-border transition-colors">
                    <button onClick={() => setSelectedEmpNo(a.employeeId)} title={`View ${dirMap.get(a.employeeId) ?? a.employeeId}`} className="flex items-center gap-1 hover:opacity-80">
                      <Avatar name={dirMap.get(a.employeeId) ?? a.employeeId} />
                      <span className="text-caption">{dirMap.get(a.employeeId) ?? a.employeeId}</span>
                    </button>
                    <button onClick={() => toggleAssignee(a.employeeId)} title={`Remove ${dirMap.get(a.employeeId) ?? a.employeeId}`} className="p-0.5 text-muted-foreground hover:text-crit rounded-full hover:bg-muted-foreground/10 opacity-0 group-hover:opacity-100 transition-opacity">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setShowAssignPicker((v) => !v)}>
                  <Plus className="w-3.5 h-3.5" /> {task.assignees.length ? "" : "Assign"}
                </Button>
              </div>
              {showAssignPicker && (
                <div className="absolute z-20 mt-1 w-64 rounded-card border border-border bg-popover shadow-overlay p-1">
                  <Input autoFocus placeholder="Search people..." value={assignQuery} onChange={(e) => setAssignQuery(e.target.value)} className="h-8 mb-1" />
                  <div className="max-h-56 overflow-y-auto">
                    {filteredDir.map((d) => {
                      const on = task.assignees.some((a) => a.employeeId === d.EMPNO);
                      return (
                        <button key={d.EMPNO} onClick={() => toggleAssignee(d.EMPNO)} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-field hover:bg-muted text-left">
                          <Avatar name={d.name} />
                          <span className="text-caption flex-1 truncate">{d.name}</span>
                          {on && <Check className="w-3.5 h-3.5 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {task.projectId && (
              <>
                <span className="text-muted-foreground">Project</span>
                <span className="font-mono text-caption text-primary bg-primary/10 rounded-field px-2 py-0.5 w-fit">{task.projectId}</span>
              </>
            )}

            <span className="text-muted-foreground self-start pt-1.5">Tags</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {task.tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-caption text-foreground">
                  {t}
                  <button onClick={() => removeTag(t)} className="text-muted-foreground hover:text-crit"><X className="w-3 h-3" /></button>
                </span>
              ))}
              <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTag(tagInput)} placeholder="Add tag..." className="h-7 w-24 border-transparent focus-visible:border-border text-caption" />
            </div>

            <span className="text-muted-foreground">Estimate</span>
            <Input
              type="number"
              min={0}
              defaultValue={task.timeEstimateMinutes ?? ""}
              onBlur={(e) => { const v = e.target.value ? Number(e.target.value) : null; if (v !== task.timeEstimateMinutes) patch({ timeEstimateMinutes: v as number | null }); }}
              placeholder="minutes"
              className="h-8 w-28"
            />

            <span className="text-muted-foreground">Track time</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant={myRunning ? "destructive" : "outline"} onClick={toggleTimer} className="h-7">
                {myRunning ? <><Square className="w-3.5 h-3.5" /> Stop</> : <><Play className="w-3.5 h-3.5" /> Start</>}
              </Button>
              <span className={`text-caption tabular inline-flex items-center gap-1.5 ${myRunning ? "text-crit" : "text-muted-foreground"}`}>
                {myRunning
                  ? <span className="pulse-attention inline-block w-1.5 h-1.5 rounded-full bg-crit shrink-0" aria-hidden />
                  : <Clock className="w-3.5 h-3.5" />}
                <LiveDuration
                  baseSeconds={
                    (task.timeEntries ?? []).reduce((n, e) => n + (e.durationSeconds ?? 0), 0) +
                    (task.checklist ?? []).reduce((n, c) => n + (c.timeSeconds ?? 0), 0)
                  }
                  runningSince={myRunning?.startedAt ?? null}
                  estimateSeconds={task.timeEstimateMinutes ? task.timeEstimateMinutes * 60 : null}
                />
              </span>
            </div>
          </div>

          <Textarea
            value={desc}
            onChange={(e) => onDescChange(e.target.value)}
            placeholder="Add a description..."
            rows={3}
            className="text-body"
          />

          {/* checklist */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-overline text-muted-foreground">Checklist {task.checklist.length > 0 && `· ${doneCount}/${task.checklist.length}`}</span>
            </div>
            <div className="space-y-1.5">
              {task.checklist.map((c) => (
                <div key={c.id} className="group flex items-center gap-2">
                  <button
                    onClick={() => toggleChecklist(c.id, !c.done)}
                    className={`h-4 w-4 shrink-0 rounded-full border flex items-center justify-center transition-colors ${c.done ? "bg-good border-good text-primary-foreground" : "border-muted-foreground/40 hover:border-primary"}`}
                  >
                    {c.done && <Check className="w-3 h-3" />}
                  </button>
                  <span className={`text-body flex-1 min-w-0 truncate ${c.done ? "line-through text-muted-foreground" : "text-foreground"}`}>{c.text}</span>
                  <select
                    value={c.assigneeId ?? ""}
                    onChange={(e) => patchItem(c.id, { assigneeId: e.target.value || null })}
                    className="h-6 shrink-0 w-24 text-caption bg-transparent border-0 text-muted-foreground focus:outline-none"
                    title="Assignee"
                  >
                    <option value="">Unassigned</option>
                    {directory.map((d) => <option key={d.EMPNO} value={d.EMPNO}>{d.name}</option>)}
                  </select>
                  <input
                    type="date"
                    value={c.dueDate ?? ""}
                    onChange={(e) => patchItem(c.id, { dueDate: e.target.value || null })}
                    className="h-6 shrink-0 w-[7.5rem] text-caption bg-transparent border-0 text-muted-foreground focus:outline-none"
                    title="Due date"
                  />
                  <span className="shrink-0 inline-flex items-center gap-1 text-caption text-muted-foreground" title="Minutes tracked">
                    <Clock className="w-3 h-3" />
                    <input
                      type="number"
                      min={0}
                      value={Math.round((c.timeSeconds ?? 0) / 60) || ""}
                      onChange={(e) => patchItem(c.id, { timeSeconds: Math.max(0, Number(e.target.value) || 0) * 60 })}
                      placeholder="0"
                      className="w-10 h-6 bg-transparent border-0 text-right tabular focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span>m</span>
                  </span>
                  <button onClick={() => removeChecklist(c.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-crit transition-opacity shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {task.checklist.some((c) => (c.timeSeconds ?? 0) > 0) && (
                <div className="text-caption text-muted-foreground pt-1 border-t border-border mt-1">
                  Checklist time: {fmtDur(task.checklist.reduce((n, c) => n + (c.timeSeconds ?? 0), 0))}
                </div>
              )}
              <div className="flex items-center gap-2.5 pt-1">
                <span className="h-4 w-4 shrink-0 rounded-full border border-dashed border-muted-foreground/40" />
                <Input
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addChecklist()}
                  placeholder="Add checklist item..."
                  className="h-7 border-transparent bg-transparent px-0 focus-visible:border-border text-body"
                />
              </div>
            </div>
          </div>

          {/* subtasks */}
          {task.subtasks && task.subtasks.length > 0 && (
            <div>
              <span className="text-overline text-muted-foreground">Subtasks · {task.subtasks.length}</span>
              <div className="mt-2 space-y-1">
                {task.subtasks.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 text-body">
                    <span className={`inline-block w-1.5 h-1.5 rounded-full ${STATUS_META[s.status].dot}`} />
                    <span className={s.status === "COMPLETE" ? "line-through text-muted-foreground" : "text-foreground"}>{s.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {task.dueDate && (
            <div className="text-caption text-muted-foreground inline-flex items-center gap-1">
              Due <DueDate iso={task.dueDate} done={task.status === "COMPLETE"} />
            </div>
          )}
        </div>
      )}

      {/* activity / comments - its own column inside the drawer (edit left, chat right) */}
      {task && (
        <aside 
          className="flex shrink-0 border-l border-border flex-col bg-muted/20 relative"
          style={{ width: activityWidth }}
        >
          <div 
            className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 transition-colors z-10" 
            style={{ transform: 'translateX(-50%)' }}
            onMouseDown={startResizing}
          />
          <div className="px-4 py-3.5 border-b border-border text-overline text-muted-foreground flex items-center gap-1.5 shrink-0">
            <MessageSquare className="w-3.5 h-3.5" /> Activity
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5">
            {(task.comments ?? []).length === 0 && (task.activity ?? []).length === 0 && (
              <p className="text-caption text-muted-foreground">No activity yet.</p>
            )}
            {(task.comments ?? []).map((c) => (
              <div key={c.id} className="flex items-start gap-2">
                <Avatar name={dirMap.get(c.authorEmpno) ?? c.authorEmpno} />
                <div className="min-w-0 flex-1">
                  <div className="text-caption text-muted-foreground">{dirMap.get(c.authorEmpno) ?? c.authorEmpno} · {new Date(c.created_at).toLocaleString()}</div>
                  <div className="text-body text-foreground whitespace-pre-wrap">{c.body}</div>
                </div>
              </div>
            ))}
            {(task.activity ?? []).map((a) => (
              <div key={a.id} className="text-caption text-muted-foreground flex items-start gap-2">
                <span className="w-1 h-1 rounded-full bg-muted-foreground/40 shrink-0 mt-1.5" />
                <span>{activityText(a)} · {new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
          <div className="p-3 border-t border-border shrink-0">
            <div className="rounded-field border border-border bg-input-background overflow-hidden transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40">
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") postComment(); }}
                placeholder="Write a comment..."
                rows={2}
                className="border-0 bg-transparent shadow-none resize-none text-body focus-visible:ring-0"
              />
              <div className="flex items-center justify-between px-2 py-1.5 border-t border-border/60">
                <label className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer" title="Attach file">
                  <Paperclip className="w-4 h-4" />
                  <input type="file" multiple hidden />
                </label>
                <Button size="sm" onClick={postComment} disabled={!comment.trim()}>
                  <Send className="w-3.5 h-3.5" /> Send
                </Button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </ResizableDrawer>
    <EmployeeProfileDrawer empNo={selectedEmpNo} onClose={() => setSelectedEmpNo(null)} />
    </>
  );
}
