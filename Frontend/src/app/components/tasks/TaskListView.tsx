import { useMemo, useState } from "react";
import { ChevronRight, ChevronDown, Plus, Flag } from "lucide-react";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger} from "../ui/select";
import { Task, TaskStatus, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, relativeDue, initials } from "./taskMeta";

function DueLabel({ iso }: { iso: string | null }) {
  const r = relativeDue(iso);
  if (!r) return <span className="text-muted-foreground/40">-</span>;
  return (
    <span className={r.tone === "over" ? "text-crit" : r.tone === "soon" ? "text-good" : "text-muted-foreground"}>
      {r.label}
    </span>
  );
}

function AssigneeStack({ ids, dir }: { ids: string[]; dir: Map<string, string> }) {
  if (ids.length === 0) return <span className="text-muted-foreground/30 text-caption">-</span>;
  return (
    <div className="flex -space-x-1.5">
      {ids.slice(0, 3).map((e) => (
        <span key={e} title={dir.get(e) ?? e} className="h-5 w-5 rounded-full bg-primary/10 text-primary text-overline flex items-center justify-center ring-1 ring-card">
          {initials(dir.get(e) ?? e)}
        </span>
      ))}
      {ids.length > 3 && <span className="h-5 w-5 rounded-full bg-muted text-muted-foreground text-overline flex items-center justify-center ring-1 ring-card">+{ids.length - 3}</span>}
    </div>
  );
}

function Row({
  task,
  depth,
  dir,
  onOpen,
  onPatch,
  expanded,
  toggleExpand,
}: {
  task: Task;
  depth: number;
  dir: Map<string, string>;
  onOpen: (id: string) => void;
  onPatch: (id: string, data: Partial<Task>) => void;
  expanded: boolean;
  toggleExpand: (id: string) => void;
}) {
  const subCount = task._count?.subtasks ?? task.subtasks?.length ?? 0;
  return (
    <div
      className="grid grid-cols-[1fr_130px_120px_100px_150px] items-center gap-2 px-3 py-2 border-b border-border hover:bg-muted/40 text-caption group"
      style={{ paddingLeft: 12 + depth * 22 }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {subCount > 0 ? (
          <button onClick={() => toggleExpand(task.id)} className="text-muted-foreground hover:text-foreground shrink-0">
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${STATUS_META[task.status].dot}`} />
        <button onClick={() => onOpen(task.id)} className="truncate text-foreground hover:text-primary text-left">
          {task.title}
        </button>
        {subCount > 0 && <span className="text-muted-foreground/60 text-overline shrink-0">{subCount}</span>}
        {task._count?.comments ? <span className="text-muted-foreground/50 text-overline shrink-0">{task._count.comments}c</span> : null}
      </div>

      <div><AssigneeStack ids={task.assignees.map((a) => a.employeeId)} dir={dir} /></div>

      <div><DueLabel iso={task.dueDate} /></div>

      <div>
        {task.priority !== "NONE" ? (
          <span className={`inline-flex items-center gap-1 ${PRIORITY_META[task.priority].className}`}>
            <Flag className="w-3 h-3" /> {PRIORITY_META[task.priority].label}
          </span>
        ) : (
          <Flag className="w-3 h-3 text-muted-foreground/25" />
        )}
      </div>

      <div>
        <Select value={task.status} onValueChange={(v) => onPatch(task.id, { status: v as TaskStatus })}>
          <SelectTrigger className="h-6 border-0 bg-transparent px-1 shadow-none hover:bg-muted [&>svg]:hidden w-fit">
            <Badge variant={STATUS_META[task.status].variant}>{STATUS_META[task.status].label}</Badge>
          </SelectTrigger>
          <SelectContent>
            {STATUS_ORDER.map((s) => <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export default function TaskListView({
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
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [subtasks, setSubtasks] = useState<Record<string, Task[]>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [addingIn, setAddingIn] = useState<TaskStatus | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const groups = useMemo(() => {
    const g: Record<string, Task[]> = {};
    for (const s of STATUS_ORDER) g[s] = [];
    for (const t of tasks) (g[t.status] ??= []).push(t);
    return g;
  }, [tasks]);

  const toggleExpand = async (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else {
      next.add(id);
      if (!subtasks[id]) {
        const res = await tasksApi.list({ parentTaskId: id });
        setSubtasks((s) => ({ ...s, [id]: res.tasks }));
      }
    }
    setExpanded(next);
  };

  const patch = async (id: string, data: Partial<Task>) => {
    await tasksApi.update(id, data);
    onReload();
  };

  const addTask = async (status: TaskStatus) => {
    if (!newTitle.trim()) { setAddingIn(null); return; }
    await tasksApi.create({ title: newTitle.trim(), status, projectId: projectId ?? null });
    setNewTitle("");
    setAddingIn(null);
    onReload();
  };

  return (
    <div className="rounded-card border border-border bg-card overflow-hidden">
      <div className="grid grid-cols-[1fr_130px_120px_100px_150px] gap-2 px-3 py-2 border-b border-border text-overline text-muted-foreground">
        <span className="pl-5">Name</span><span>Assignee</span><span>Due date</span><span>Priority</span><span>Status</span>
      </div>
      {STATUS_ORDER.map((s) => {
        const rows = groups[s];
        if (rows.length === 0 && addingIn !== s) return null;
        const collapsed = collapsedGroups.has(s);
        return (
          <div key={s}>
            <button
              onClick={() => setCollapsedGroups((c) => { const n = new Set(c); if (n.has(s)) n.delete(s); else n.add(s); return n; })}
              className="w-full flex items-center gap-2 px-3 py-2 bg-muted/40 border-b border-border text-label text-foreground"
            >
              {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <Badge variant={STATUS_META[s].variant}>{STATUS_META[s].label}</Badge>
              <span className="text-muted-foreground text-caption">{rows.length}</span>
            </button>
            {!collapsed && (
              <>
                {rows.map((t) => (
                  <div key={t.id}>
                    <Row task={t} depth={0} dir={dir} onOpen={onOpen} onPatch={patch} expanded={expanded.has(t.id)} toggleExpand={toggleExpand} />
                    {expanded.has(t.id) && (subtasks[t.id] ?? []).map((st) => (
                      <Row key={st.id} task={st} depth={1} dir={dir} onOpen={onOpen} onPatch={patch} expanded={false} toggleExpand={() => {}} />
                    ))}
                  </div>
                ))}
                {addingIn === s ? (
                  <div className="px-3 py-2 border-b border-border" style={{ paddingLeft: 34 }}>
                    <Input
                      autoFocus
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") addTask(s); if (e.key === "Escape") { setAddingIn(null); setNewTitle(""); } }}
                      onBlur={() => addTask(s)}
                      placeholder="Task name…"
                      className="h-7 text-caption"
                    />
                  </div>
                ) : (
                  <button onClick={() => setAddingIn(s)} className="w-full flex items-center gap-1.5 px-3 py-2 border-b border-border text-caption text-muted-foreground hover:text-primary" style={{ paddingLeft: 34 }}>
                    <Plus className="w-3.5 h-3.5" /> Add task
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
