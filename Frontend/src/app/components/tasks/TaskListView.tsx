import { useMemo, useState } from "react";
import { ChevronRight, ChevronDown, Plus, Flag, ListChecks, Check, Clock } from "lucide-react";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../ui/select";
import { Task, TaskStatus, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, relativeDue, initials, hashColor } from "./taskMeta";

const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};
const taskTrackedSeconds = (t: Task) =>
  (t.timeEntries ?? []).reduce((n, e) => n + (e.durationSeconds ?? 0), 0) +
  (t.checklist ?? []).reduce((n, c) => n + (c.timeSeconds ?? 0), 0);

/** ClickUp-style status control: the trigger is only the status icon, the
 * dropdown carries the labels. Picking one swaps just the icon. */
function StatusIconPicker({ value, onChange }: { value: TaskStatus; onChange: (s: TaskStatus) => void }) {
  const Icon = STATUS_META[value].icon;
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TaskStatus)}>
      <SelectTrigger
        className="h-6 w-6 shrink-0 rounded-full border-0 bg-transparent p-0 shadow-none hover:bg-muted [&>svg]:hidden flex items-center justify-center"
        title={STATUS_META[value].label}
      >
        <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${STATUS_META[value].bg}`}>
          <Icon className={`w-3 h-3 ${STATUS_META[value].text}`} />
        </span>
      </SelectTrigger>
      <SelectContent>
        {STATUS_ORDER.map((s) => {
          const SIcon = STATUS_META[s].icon;
          return (
            <SelectItem key={s} value={s}>
              <span className="inline-flex items-center gap-2 text-caption">
                <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${STATUS_META[s].bg}`}>
                  <SIcon className={`w-2.5 h-2.5 ${STATUS_META[s].text}`} />
                </span>
                {STATUS_META[s].label}
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

function DueLabel({ iso }: { iso: string | null }) {
  const r = relativeDue(iso);
  if (!r) return <span className="text-muted-foreground/40">-</span>;
  return (
    <span className={r.tone === "over" ? "text-crit font-medium" : r.tone === "soon" ? "text-warn" : "text-muted-foreground"}>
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
        );
      })}
      {ids.length > 3 && <span className="h-7 w-7 rounded-full bg-muted text-muted-foreground text-overline flex items-center justify-center ring-2 ring-card">+{ids.length - 3}</span>}
    </div>
  );
}

// Name | Project | Assignee | Due | Priority
const GRID = "grid grid-cols-[1fr_150px_130px_110px_100px] items-center gap-2 px-3 py-2 border-b border-border text-caption";

function Row({
  task, depth, dir, projectName, onOpen, onPatch, onReload, expanded, toggleExpand,
}: {
  task: Task;
  depth: number;
  dir: Map<string, string>;
  projectName: (id: string | null) => string;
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
          <StatusIconPicker value={task.status} onChange={(s) => onPatch(task.id, { status: s })} />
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
          {task.status === "COMPLETE" && taskTrackedSeconds(task) > 0 && (
            <span className="shrink-0 inline-flex items-center gap-0.5 text-overline text-good" title="Total time tracked">
              <Clock className="w-3 h-3" /> {fmtDur(taskTrackedSeconds(task))}
            </span>
          )}
        </div>

        <div className="truncate text-muted-foreground">
          {task.projectId ? projectName(task.projectId) : <span className="text-muted-foreground/40">-</span>}
        </div>
        <div><AssigneeStack ids={task.assignees.map((a) => a.employeeId)} dir={dir} /></div>
        <div><DueLabel iso={task.dueDate} /></div>
        <div>
          {task.priority !== "NONE" ? (
            <span className={`inline-flex items-center gap-1 ${PRIORITY_META[task.priority].flagColor}`}>
              <Flag className="w-3.5 h-3.5" fill="currentColor" /> {PRIORITY_META[task.priority].label}
            </span>
          ) : (
            <Flag className="w-3 h-3 text-muted-foreground/30" />
          )}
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
  tasks, directory, projectId, projects, onOpen, onReload,
}: {
  tasks: Task[];
  directory: DirectoryEmployee[];
  projectId?: string;
  projects?: { projectId: string; projectName: string }[];
  onOpen: (id: string) => void;
  onReload: () => void;
}) {
  const dir = useMemo(() => new Map(directory.map((d) => [d.EMPNO, d.name])), [directory]);
  const projectName = (id: string | null) =>
    (id ? projects?.find((p) => p.projectId === id)?.projectName ?? `Project ${id}` : "-");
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
    <div className="rounded-card border border-border bg-card overflow-hidden scroll-thin overflow-x-auto">
      <div className="grid grid-cols-[1fr_150px_130px_110px_100px] gap-2 px-3 py-2.5 border-b border-border bg-table-header text-overline text-muted-foreground min-w-[720px]">
        <span className="pl-11">Name</span><span>Project</span><span>Assignee</span><span>Due date</span><span>Priority</span>
      </div>
      <div className="min-w-[720px]">
      {STATUS_ORDER.map((s) => {
        const rows = groups[s];
        if (rows.length === 0 && addingIn !== s) return null;
        const collapsed = collapsedGroups.has(s);
        return (
          <div key={s}>
            <button
              onClick={() => setCollapsedGroups((c) => { const n = new Set(c); if (n.has(s)) n.delete(s); else n.add(s); return n; })}
              className="w-full flex items-center gap-2 px-3 py-2 bg-primary/[0.04] border-y border-border text-label text-foreground"
            >
              {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-overline ${STATUS_META[s].bg} ${STATUS_META[s].text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${s === "COMPLETE" ? "bg-white/80" : "bg-white/60"}`} />
                {STATUS_META[s].label}
              </span>
              <span className="text-muted-foreground text-caption">{rows.length}</span>
            </button>
            {!collapsed && (
              <>
                {rows.map((t) => (
                  <div key={t.id}>
                    <Row task={t} depth={0} dir={dir} projectName={projectName} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={expanded.has(t.id)} toggleExpand={toggleExpand} />
                    {expanded.has(t.id) && (subtasks[t.id] ?? []).map((st) => (
                      <Row key={st.id} task={st} depth={1} dir={dir} projectName={projectName} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={false} toggleExpand={() => {}} />
                    ))}
                  </div>
                ))}
                {addingIn === s ? (
                  <div className="px-3 py-2 border-b border-border" style={{ paddingLeft: 44 }}>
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
                  <button onClick={() => setAddingIn(s)} className="w-full flex items-center gap-1.5 px-3 py-2 border-b border-border text-caption text-muted-foreground hover:text-primary" style={{ paddingLeft: 44 }}>
                    <Plus className="w-3.5 h-3.5" /> Add task
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
}
