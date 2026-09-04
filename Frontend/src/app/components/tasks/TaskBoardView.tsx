import { useMemo, useState } from "react";
import { Plus, Flag, MessageSquare, ListChecks, User, Calendar, Tag } from "lucide-react";
import { Input } from "../ui/input";
import { Task, TaskStatus, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, relativeDue } from "./taskMeta";

function Card({ task, dir, onOpen }: { task: Task; dir: Map<string, string>; onOpen: (id: string) => void }) {
  const r = relativeDue(task.dueDate);
  const sub = task._count?.subtasks ?? 0;
  return (
    <button
      onClick={() => onOpen(task.id)}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/task", task.id)}
      className="w-full text-left bg-card rounded-field p-2.5 shadow-flat hover:shadow-raised transition-shadow space-y-1.5 cursor-grab active:cursor-grabbing"
    >
      <div className="text-caption text-foreground leading-snug">{task.title}</div>
      <div className="flex items-center gap-2 flex-wrap text-overline text-muted-foreground mb-2">
        {sub > 0 && <span>{sub} subtasks</span>}
        {(task.checklist?.length ?? 0) > 0 && (
          <span className="inline-flex items-center gap-0.5">
            <ListChecks className="w-3 h-3" />{task.checklist.filter((c) => c.done).length}/{task.checklist.length}
          </span>
        )}
        {task._count?.comments ? <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{task._count.comments}</span> : null}
        {task.projectId && <span className="font-mono text-primary">{task.projectId}</span>}
      </div>
      <div className="flex items-center gap-1.5 mt-3">
        {task.assignees.length > 0 && (
          <div className="w-6 h-6 rounded-full border border-border flex items-center justify-center bg-muted/20 text-muted-foreground" title={task.assignees.map(a => dir.get(a.employeeId) ?? a.employeeId).join(', ')}>
            <User className="w-3 h-3" />
          </div>
        )}
        {r && (
          <div className="w-6 h-6 rounded-full border border-border flex items-center justify-center bg-muted/20 text-muted-foreground" title={r.label}>
            <Calendar className="w-3 h-3" />
          </div>
        )}
        {task.priority !== "NONE" && (
          <div className="w-6 h-6 rounded-full border border-border flex items-center justify-center bg-muted/20 text-muted-foreground" title={PRIORITY_META[task.priority].label}>
            <Flag className={`w-3 h-3 ${PRIORITY_META[task.priority].className}`} />
          </div>
        )}
        {(task.tags?.length ?? 0) > 0 && (
          <div className="w-6 h-6 rounded-full border border-border flex items-center justify-center bg-muted/20 text-muted-foreground" title={task.tags?.join(", ")}>
            <Tag className="w-3 h-3" />
          </div>
        )}
      </div>
    </button>
  );
}

// Column background by status. Darker than the page so cards read as
// raised; semantic tint on the columns that carry meaning.
const COL_TINT: Record<string, string> = {
  AT_RISK: "bg-crit-soft",
  UPDATE_REQUIRED: "bg-warn-soft",
  ON_HOLD: "bg-warn-soft/80",
  COMPLETE: "bg-good-soft",
};
const colTint = (s: string) => COL_TINT[s] ?? "bg-muted/70";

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
    <div className="flex gap-2.5 overflow-x-auto scroll-thin pb-2">
      {STATUS_ORDER.map((s) => (
        <div
          key={s}
          onDragOver={(e) => { e.preventDefault(); setDragOver(s); }}
          onDragLeave={() => setDragOver((d) => (d === s ? null : d))}
          onDrop={(e) => drop(s, e)}
          className={`w-72 shrink-0 rounded-card p-1.5 flex flex-col gap-1.5 border ${dragOver === s ? "border-primary/50 bg-primary/5" : `border-transparent ${colTint(s)}`}`}
        >
          <div className="flex items-center gap-2 px-1 py-1">
            <span className={`px-2.5 py-0.5 rounded-full text-primary-foreground text-overline flex items-center ${STATUS_META[s].dot}`}>
              {STATUS_META[s].label}
            </span>
            <span className="text-caption text-muted-foreground">{cols[s].length}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            {cols[s].map((t) => <Card key={t.id} task={t} dir={dir} onOpen={onOpen} />)}
          </div>

          {addingIn === s ? (
            <Input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addTask(s); if (e.key === "Escape") { setAddingIn(null); setNewTitle(""); } }}
              onBlur={() => addTask(s)}
              placeholder="Task name..."
              className="h-8 text-caption mt-1"
            />
          ) : (
            <button onClick={() => setAddingIn(s)} className="flex items-center gap-1.5 px-2 py-1.5 text-caption text-muted-foreground hover:text-primary transition-colors">
              <Plus className="w-4 h-4" /> Add task
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
