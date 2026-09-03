import { useMemo, useState } from "react";
import { ChevronRight, ChevronDown, Plus, Flag, ListChecks, Check } from "lucide-react";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger} from "../ui/select";
import { Task, TaskStatus, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, relativeDue, initials, hashColor } from "./taskMeta";

function DueLabel({ iso }: { iso: string | null }) {
  const r = relativeDue(iso);
  if (!r) return <span className="text-muted-foreground/40">-</span>;
  return (
    <span className={r.tone === "over" ? "text-red-500 font-medium" : r.tone === "soon" ? "text-amber-500" : "text-muted-foreground"}>
      {r.label}
    </span>
  );
}

function AssigneeStack({ ids, dir }: { ids: string[]; dir: Map<string, string> }) {
  if (ids.length === 0) return <span className="text-muted-foreground/30 text-caption">-</span>;
  return (
    <div className="flex -space-x-1.5">
      {ids.slice(0, 3).map((e) => {
        const name = dir.get(e) ?? e;
        return (
        <span key={e} title={name} className={`h-7 w-7 rounded-full text-overline flex items-center justify-center ring-2 ring-card ${hashColor(name)}`}>
          {initials(name)}
        </span>
      )})}
      {ids.length > 3 && <span className="h-7 w-7 rounded-full bg-muted text-muted-foreground text-overline flex items-center justify-center ring-2 ring-card">+{ids.length - 3}</span>}
    </div>
  );
}

const GRID = "grid grid-cols-[1fr_130px_120px_100px_150px] items-center gap-2 px-3 py-2 border-b border-border text-caption";

function Row({
  task,
  depth,
  dir,
  onOpen,
  onPatch,
  onReload,
  expanded,
  toggleExpand,
}: {
  task: Task;
  depth: number;
  dir: Map<string, string>;
  onOpen: (id: string) => void;
  onPatch: (id: string, data: Partial<Task>) => void;
  onReload: () => void;
  expanded: boolean;
  toggleExpand: (id: string) => void;
}) {
  const subCount = task._count?.subtasks ?? task.subtasks?.length ?? 0;
  const checklist = task.checklist ?? [];
  const [ckOpen, setCkOpen] = useState(false);
  const done = checklist.filter((c) => c.done).length;

  const toggleItem = async (id: string, next: boolean) => {
    await tasksApi.updateChecklist(id, { done: next });
    onReload();
  };

  return (
    <>
      <div className={`${GRID} hover:bg-muted/40 group`} style={{ paddingLeft: 12 + depth * 22 }}>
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
          {checklist.length > 0 && (
            <button
              onClick={() => setCkOpen((v) => !v)}
              title={`Checklist ${done}/${checklist.length}`}
              className={`shrink-0 inline-flex items-center gap-0.5 text-overline rounded-field px-1 py-0.5 transition-colors ${
                ckOpen ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              {done}/{checklist.length}
            </button>
          )}
          {subCount > 0 && <span className="text-muted-foreground/60 text-overline shrink-0">{subCount}</span>}
          {task._count?.comments ? <span className="text-muted-foreground/50 text-overline shrink-0">{task._count.comments}c</span> : null}
        </div>

        <div><AssigneeStack ids={task.assignees.map((a) => a.employeeId)} dir={dir} /></div>
        <div><DueLabel iso={task.dueDate} /></div>
        <div>
          {task.priority !== "NONE" ? (
            <span className={`inline-flex items-center gap-1 ${PRIORITY_META[task.priority].flagColor}`}>
              <Flag className="w-3.5 h-3.5" fill="currentColor" /> {PRIORITY_META[task.priority].label}
            </span>
          ) : (
            <Flag className="w-3 h-3 text-gray-300" />
          )}
        </div>
        <div>
          <Select value={task.status} onValueChange={(v) => onPatch(task.id, { status: v as TaskStatus })}>
            <SelectTrigger className="h-6 border-0 bg-transparent px-1 shadow-none hover:bg-muted [&>svg]:hidden w-fit">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_META[task.status].bg} ${STATUS_META[task.status].text}`}>
                {(() => {
                  const StatusIcon = STATUS_META[task.status].icon;
                  return <StatusIcon className="w-3.5 h-3.5" />;
                })()}
                {STATUS_META[task.status].label}
              </span>
            </SelectTrigger>
            <SelectContent>
              {STATUS_ORDER.map((s) => (
                <SelectItem key={s} value={s}>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_META[s].bg} ${STATUS_META[s].text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${s === 'COMPLETE' ? 'bg-white/80' : 'bg-white/60'}`} />
                    {STATUS_META[s].label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {ckOpen && checklist.map((c) => (
        <div key={c.id} className={`${GRID} bg-muted/20`} style={{ paddingLeft: 12 + depth * 22 + 30 }}>
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => toggleItem(c.id, !c.done)}
              className={`h-3.5 w-3.5 shrink-0 rounded-full border flex items-center justify-center transition-colors ${
                c.done ? "bg-good border-good text-primary-foreground" : "border-muted-foreground/40 hover:border-primary"
              }`}
            >
              {c.done && <Check className="w-2.5 h-2.5" />}
            </button>
            <span className={`truncate ${c.done ? "line-through text-muted-foreground" : "text-foreground"}`}>{c.text}</span>
          </div>
          <div /><div /><div /><div />
        </div>
      ))}
    </>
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
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_META[s].bg} ${STATUS_META[s].text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${s === 'COMPLETE' ? 'bg-white/80' : 'bg-white/60'}`} />
                {STATUS_META[s].label}
              </span>
              <span className="text-muted-foreground text-caption">{rows.length}</span>
            </button>
            {!collapsed && (
              <>
                {rows.map((t) => (
                  <div key={t.id}>
                    <Row task={t} depth={0} dir={dir} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={expanded.has(t.id)} toggleExpand={toggleExpand} />
                    {expanded.has(t.id) && (subtasks[t.id] ?? []).map((st) => (
                      <Row key={st.id} task={st} depth={1} dir={dir} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={false} toggleExpand={() => {}} />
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
                      placeholder="Task name..."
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
