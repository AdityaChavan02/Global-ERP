import { useMemo, useState } from "react";
import { Plus, Flag, MessageSquare, ListChecks } from "lucide-react";
import { Input } from "../ui/input";
import { Task, TaskStatus, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, relativeDue, initials } from "./taskMeta";

function Card({ task, dir, onOpen }: { task: Task; dir: Map<string, string>; onOpen: (id: string) => void }) {
  const r = relativeDue(task.dueDate);
  const sub = task._count?.subtasks ?? 0;
  return (
    <button
      onClick={() => onOpen(task.id)}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/task", task.id)}
      className="w-full text-left bg-card border border-border rounded-card p-3 hover:border-primary/40 transition-colors space-y-2 cursor-grab active:cursor-grabbing"
    >
      <div className="text-caption text-foreground leading-snug">{task.title}</div>
      <div className="flex items-center gap-2 flex-wrap text-overline text-muted-foreground">
        {task.priority !== "NONE" && (
          <span className={`inline-flex items-center gap-1 ${PRIORITY_META[task.priority].className}`}>
            <Flag className="w-3 h-3" /> {PRIORITY_META[task.priority].label}
          </span>
        )}
        {r && <span className={r.tone === "over" ? "text-crit" : r.tone === "soon" ? "text-good" : ""}>{r.label}</span>}
        {sub > 0 && <span>{sub} subtasks</span>}
        {(task.checklist?.length ?? 0) > 0 && (
          <span className="inline-flex items-center gap-0.5">
            <ListChecks className="w-3 h-3" />{task.checklist.filter((c) => c.done).length}/{task.checklist.length}
          </span>
        )}
        {task._count?.comments ? <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{task._count.comments}</span> : null}
        {task.projectId && <span className="font-mono text-primary">{task.projectId}</span>}
      </div>
      {task.assignees.length > 0 && (
        <div className="flex -space-x-1.5">
          {task.assignees.slice(0, 4).map((a) => (
            <span key={a.employeeId} title={dir.get(a.employeeId) ?? a.employeeId} className="h-5 w-5 rounded-full bg-primary/10 text-primary text-overline flex items-center justify-center ring-1 ring-card">
              {initials(dir.get(a.employeeId) ?? a.employeeId)}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

export default function TaskBoardView({
  tasks,
  directory,
  projectId,
  onOpen,
  onReload,
}: {
  tasks: Task[];
  directory: DirectoryEmployee[];
  projectId?: string;
  onOpen: (id: string) => void;
  onReload: () => void;
}) {
  const dir = useMemo(() => new Map(directory.map((d) => [d.EMPNO, d.name])), [directory]);
  const [addingIn, setAddingIn] = useState<TaskStatus | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  const cols = useMemo(() => {
    const g: Record<string, Task[]> = {};
    for (const s of STATUS_ORDER) g[s] = [];
    for (const t of tasks) (g[t.status] ??= []).push(t);
    return g;
  }, [tasks]);

  const addTask = async (status: TaskStatus) => {
    if (!newTitle.trim()) { setAddingIn(null); return; }
    await tasksApi.create({ title: newTitle.trim(), status, projectId: projectId ?? null });
    setNewTitle("");
    setAddingIn(null);
    onReload();
  };

  const drop = async (status: TaskStatus, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData("text/task");
    if (!id) return;
    const t = tasks.find((x) => x.id === id);
    if (!t || t.status === status) return;
    await tasksApi.update(id, { status });
    onReload();
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-3">
      {STATUS_ORDER.map((s) => (
        <div
          key={s}
          onDragOver={(e) => { e.preventDefault(); setDragOver(s); }}
          onDragLeave={() => setDragOver((d) => (d === s ? null : d))}
          onDrop={(e) => drop(s, e)}
          className={`w-72 shrink-0 rounded-card border p-2 flex flex-col gap-2 ${dragOver === s ? "border-primary/50 bg-primary/5" : "border-border bg-muted/30"}`}
        >
          <div className="flex items-center gap-2 px-1 py-1">
            <span className={`inline-block w-2 h-2 rounded-full ${STATUS_META[s].dot}`} />
            <span className="text-label text-foreground">{STATUS_META[s].label}</span>
            <span className="text-caption text-muted-foreground">{cols[s].length}</span>
          </div>

          {addingIn === s ? (
            <Input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addTask(s); if (e.key === "Escape") { setAddingIn(null); setNewTitle(""); } }}
              onBlur={() => addTask(s)}
              placeholder="Task name..."
              className="h-8 text-caption"
            />
          ) : (
            <button onClick={() => setAddingIn(s)} className="flex items-center gap-1.5 px-1 py-1 text-caption text-muted-foreground hover:text-primary">
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          )}

          <div className="flex flex-col gap-2">
            {cols[s].map((t) => <Card key={t.id} task={t} dir={dir} onOpen={onOpen} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
