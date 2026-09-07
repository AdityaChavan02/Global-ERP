import { useMemo, useState } from "react";
import { ChevronRight, ChevronDown, Plus, Flag, ListChecks, Check, Clock, PanelRightOpen } from "lucide-react";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../ui/select";
import { Combobox } from "../ui/combobox";
import { Task, TaskStatus, TaskPriority, TaskChecklistItem, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, PRIORITY_ORDER, relativeDue, initials, hashColor } from "./taskMeta";

export type TaskGroupBy = "status" | "assignee" | "priority" | "project" | "due" | "none";

const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};
const taskTrackedSeconds = (t: Task) =>
  (t.timeEntries ?? []).reduce((n, e) => n + (e.durationSeconds ?? 0), 0) +
  (t.checklist ?? []).reduce((n, c) => n + (c.timeSeconds ?? 0), 0);

// Name is capped so a long title never pushes the other columns off screen.
const GRID = "grid grid-cols-[minmax(200px,460px)_160px_150px_120px_110px_1fr] items-center gap-2 px-3 py-1.5 border-b border-border text-caption";
const MIN_W = "min-w-[840px]";

/* ---------------------------------------------------------------- inline edit */

/** A cell that shows `display` and swaps to `editor` on click. Never selects
 * the whole row - only this cell lights up. */
function EditCell({ display, editor }: { display: React.ReactNode; editor: (close: () => void) => React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return <div className="rounded-sm bg-primary/5 ring-1 ring-inset ring-primary/40 -mx-1 px-1">{editor(() => setEditing(false))}</div>;
  }
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setEditing(true); }}
      title="Click to edit"
      className="-mx-1.5 -my-1 w-[calc(100%+0.75rem)] min-w-0 rounded-sm px-1.5 py-1 text-left hover:bg-primary/[0.05] transition-colors cursor-text"
    >
      {display}
    </button>
  );
}

function ProjectCell({ task, projects, onPatch }: { task: Task; projects: { projectId: string; projectName: string }[]; onPatch: (id: string, d: Partial<Task>) => void }) {
  const name = task.projectId ? (projects.find((p) => p.projectId === task.projectId)?.projectName ?? `Project ${task.projectId}`) : null;
  return (
    <EditCell
      display={name ? <span className="truncate block text-muted-foreground">{name}</span> : <span className="text-muted-foreground/40">-</span>}
      editor={(close) => (
        <Combobox
          value={task.projectId ?? ""}
          onChange={(v) => { onPatch(task.id, { projectId: v || null }); close(); }}
          onClose={close}
          defaultOpen
          options={[{ value: "", label: "No project" }, ...projects.map((p) => ({ value: p.projectId, label: `${p.projectId} - ${p.projectName}` }))]}
          className="h-6 border-0 bg-transparent px-0 shadow-none text-caption"
          searchPlaceholder="Search projects..."
        />
      )}
    />
  );
}

function AssigneeCell({ task, dir, directory, onReload }: { task: Task; dir: Map<string, string>; directory: DirectoryEmployee[]; onReload: () => void }) {
  const ids = task.assignees.map((a) => a.employeeId);
  return (
    <EditCell
      display={<AssigneeStack ids={ids} dir={dir} />}
      editor={(close) => (
        <Combobox
          value={ids[0] ?? ""}
          onChange={async (v) => { await tasksApi.setAssignees(task.id, v ? [v] : []); onReload(); close(); }}
          onClose={close}
          defaultOpen
          options={[{ value: "", label: "Unassigned" }, ...directory.map((d) => ({ value: d.EMPNO, label: d.name }))]}
          className="h-6 border-0 bg-transparent px-0 shadow-none text-caption"
          searchPlaceholder="Search people..."
        />
      )}
    />
  );
}

function DueCell({ task, onPatch }: { task: Task; onPatch: (id: string, d: Partial<Task>) => void }) {
  return (
    <EditCell
      display={<DueLabel iso={task.dueDate} />}
      editor={(close) => (
        <input
          type="date"
          autoFocus
          defaultValue={task.dueDate ?? ""}
          onBlur={(e) => { onPatch(task.id, { dueDate: e.target.value || null }); close(); }}
          onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className="w-full bg-transparent border-none outline-none p-0 text-caption"
        />
      )}
    />
  );
}

function PriorityCell({ task, onPatch }: { task: Task; onPatch: (id: string, d: Partial<Task>) => void }) {
  return (
    <EditCell
      display={
        task.priority !== "NONE" ? (
          <span className={`inline-flex items-center gap-1 ${PRIORITY_META[task.priority].flagColor}`}>
            <Flag className="w-3.5 h-3.5" fill="currentColor" /> {PRIORITY_META[task.priority].label}
          </span>
        ) : (
          <Flag className="w-3 h-3 text-muted-foreground/30" />
        )
      }
      editor={(close) => (
        <Combobox
          value={task.priority}
          onChange={(v) => { onPatch(task.id, { priority: v as TaskPriority }); close(); }}
          onClose={close}
          defaultOpen
          options={PRIORITY_ORDER.map((p) => ({ value: p, label: PRIORITY_META[p].label }))}
          className="h-6 border-0 bg-transparent px-0 shadow-none text-caption"
        />
      )}
    />
  );
}

/** ClickUp-style status control: the trigger is only the status icon. */
function StatusIconPicker({ value, onChange }: { value: TaskStatus; onChange: (s: TaskStatus) => void }) {
  const Icon = STATUS_META[value].icon;
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TaskStatus)}>
      <SelectTrigger
        className="h-5 w-5 shrink-0 rounded-full border-0 bg-transparent p-0 shadow-none [&>svg]:hidden flex items-center justify-center"
        title={STATUS_META[value].label}
      >
        <span className="grid h-5 w-5 place-items-center rounded-full ring-1 ring-inset ring-border hover:ring-primary/50 transition-colors">
          <Icon className={`h-3 w-3 ${STATUS_META[value].iconColor}`} />
        </span>
      </SelectTrigger>
      <SelectContent>
        {STATUS_ORDER.map((s) => {
          const SIcon = STATUS_META[s].icon;
          return (
            <SelectItem key={s} value={s}>
              <span className="inline-flex items-center gap-2 text-caption">
                <span className="grid h-4 w-4 place-items-center rounded-full ring-1 ring-inset ring-border">
                  <SIcon className={`h-2.5 w-2.5 ${STATUS_META[s].iconColor}`} />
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
          <span key={e} title={name} className={`h-6 w-6 rounded-full text-overline flex items-center justify-center ring-2 ring-card ${hashColor(name)}`}>
            {initials(name)}
          </span>
        );
      })}
      {ids.length > 3 && <span className="h-6 w-6 rounded-full bg-muted text-muted-foreground text-overline flex items-center justify-center ring-2 ring-card">+{ids.length - 3}</span>}
    </div>
  );
}

/* --------------------------------------------------------------------- rows */

function Row({
  task, depth, dir, directory, projects, onOpen, onPatch, onReload, expanded, toggleExpand,
}: {
  task: Task;
  depth: number;
  dir: Map<string, string>;
  directory: DirectoryEmployee[];
  projects: { projectId: string; projectName: string }[];
  onOpen: (id: string) => void;
  onPatch: (id: string, data: Partial<Task>) => void;
  onReload: () => void;
  expanded: boolean;
  toggleExpand: (id: string) => void;
}) {
  const subCount = task._count?.subtasks ?? task.subtasks?.length ?? 0;
  const checklist = task.checklist ?? [];
  const [ckOpen, setCkOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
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
          {renaming ? (
            <input
              autoFocus
              defaultValue={task.title}
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== task.title) onPatch(task.id, { title: v }); setRenaming(false); }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(false); }}
              className="flex-1 min-w-0 bg-transparent border-none outline-none rounded-sm bg-primary/5 ring-1 ring-inset ring-primary/40 px-1 text-foreground"
            />
          ) : (
            <button
              onClick={() => onOpen(task.id)}
              onDoubleClick={(e) => { e.stopPropagation(); setRenaming(true); }}
              className="truncate text-foreground hover:text-primary text-left"
              title={task.title}
            >
              {task.title}
            </button>
          )}
          <button
            onClick={() => onOpen(task.id)}
            title="Open task"
            className="shrink-0 p-0.5 text-muted-foreground/50 hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <PanelRightOpen className="w-3.5 h-3.5" />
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

        <div className="min-w-0"><ProjectCell task={task} projects={projects} onPatch={onPatch} /></div>
        <div className="min-w-0"><AssigneeCell task={task} dir={dir} directory={directory} onReload={onReload} /></div>
        <div className="min-w-0"><DueCell task={task} onPatch={onPatch} /></div>
        <div className="min-w-0"><PriorityCell task={task} onPatch={onPatch} /></div>
        <div />
      </div>

      {ckOpen && checklist.map((c) => (
        <ChecklistRow key={c.id} item={c} dir={dir} directory={directory} depth={depth} onToggle={toggleItem} onReload={onReload} />
      ))}
    </>
  );
}

/** T2 - the expanded checklist rows now edit assignee / due / time inline. */
function ChecklistRow({
  item, dir, directory, depth, onToggle, onReload,
}: {
  item: TaskChecklistItem;
  dir: Map<string, string>;
  directory: DirectoryEmployee[];
  depth: number;
  onToggle: (id: string, next: boolean) => void;
  onReload: () => void;
}) {
  const patch = async (d: Parameters<typeof tasksApi.updateChecklist>[1]) => {
    await tasksApi.updateChecklist(item.id, d);
    onReload();
  };
  return (
    <div className={`${GRID} bg-muted/20`} style={{ paddingLeft: 12 + depth * 22 + 30 }}>
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={() => onToggle(item.id, !item.done)}
          className={`h-3.5 w-3.5 shrink-0 rounded-full border flex items-center justify-center transition-colors ${
            item.done ? "bg-good border-good text-primary-foreground" : "border-muted-foreground/40 hover:border-primary"
          }`}
        >
          {item.done && <Check className="w-2.5 h-2.5" />}
        </button>
        <span className={`truncate ${item.done ? "line-through text-muted-foreground" : "text-foreground"}`}>{item.text}</span>
      </div>
      <div className="min-w-0" />
      <div className="min-w-0">
        <EditCell
          display={item.assigneeId ? <span className="truncate block text-muted-foreground text-caption">{dir.get(item.assigneeId) ?? item.assigneeId}</span> : <span className="text-muted-foreground/40">-</span>}
          editor={(close) => (
            <Combobox
              value={item.assigneeId ?? ""}
              onChange={(v) => { patch({ assigneeId: v || null }); close(); }}
              onClose={close}
              defaultOpen
              options={[{ value: "", label: "Unassigned" }, ...directory.map((d) => ({ value: d.EMPNO, label: d.name }))]}
              className="h-6 border-0 bg-transparent px-0 shadow-none text-caption"
              searchPlaceholder="Search people..."
            />
          )}
        />
      </div>
      <div className="min-w-0">
        <EditCell
          display={item.dueDate ? <DueLabel iso={item.dueDate} /> : <span className="text-muted-foreground/40">-</span>}
          editor={(close) => (
            <input
              type="date" autoFocus defaultValue={item.dueDate ?? ""}
              onBlur={(e) => { patch({ dueDate: e.target.value || null }); close(); }}
              onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              className="w-full bg-transparent border-none outline-none p-0 text-caption"
            />
          )}
        />
      </div>
      <div className="min-w-0">
        <EditCell
          display={item.timeSeconds ? <span className="text-muted-foreground text-caption">{fmtDur(item.timeSeconds)}</span> : <span className="text-muted-foreground/40">-</span>}
          editor={(close) => (
            <input
              type="number" min={0} autoFocus defaultValue={item.timeSeconds ? Math.round(item.timeSeconds / 60) : ""}
              placeholder="min"
              onBlur={(e) => { const m = Number(e.target.value); patch({ timeSeconds: Number.isFinite(m) && m > 0 ? m * 60 : 0 }); close(); }}
              onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              className="w-full bg-transparent border-none outline-none p-0 text-caption"
            />
          )}
        />
      </div>
      <div />
    </div>
  );
}

/* ------------------------------------------------------------------ grouping */

type AddField = Partial<Pick<Task, "status" | "priority" | "projectId" | "dueDate">>;
type Group = { key: string; chip: React.ReactNode; count: number; addField: AddField | null };

function buildGroups(
  tasks: Task[],
  groupBy: TaskGroupBy,
  dir: Map<string, string>,
  projects: { projectId: string; projectName: string }[],
): Group[] {
  const bucket = new Map<string, Task[]>();
  const push = (k: string, t: Task) => { if (!bucket.has(k)) bucket.set(k, []); bucket.get(k)!.push(t); };

  if (groupBy === "none") {
    return [{ key: "all", chip: <span className="text-label text-foreground">All tasks</span>, count: tasks.length, addField: {} }];
  }
  if (groupBy === "status") {
    for (const t of tasks) push(t.status, t);
    return STATUS_ORDER.filter((s) => bucket.has(s)).map((s) => ({
      key: s,
      count: bucket.get(s)!.length,
      addField: { status: s },
      chip: (
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-overline ${STATUS_META[s].bg} ${STATUS_META[s].text}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[s].dot}`} /> {STATUS_META[s].label}
        </span>
      ),
    }));
  }
  if (groupBy === "priority") {
    for (const t of tasks) push(t.priority, t);
    return PRIORITY_ORDER.filter((p) => bucket.has(p)).map((p) => ({
      key: p,
      count: bucket.get(p)!.length,
      addField: { priority: p },
      chip: <span className={`inline-flex items-center gap-1 text-overline ${PRIORITY_META[p].flagColor}`}><Flag className="w-3 h-3" fill="currentColor" /> {PRIORITY_META[p].label}</span>,
    }));
  }
  if (groupBy === "assignee") {
    for (const t of tasks) {
      if (t.assignees.length === 0) push("__none__", t);
      else for (const a of t.assignees) push(a.employeeId, t);
    }
    const keys = [...bucket.keys()].sort((a, b) => (a === "__none__" ? 1 : b === "__none__" ? -1 : (dir.get(a) ?? a).localeCompare(dir.get(b) ?? b)));
    return keys.map((k) => ({
      key: k,
      count: bucket.get(k)!.length,
      addField: {} as AddField,
      chip: <span className="text-label text-foreground">{k === "__none__" ? "Unassigned" : (dir.get(k) ?? k)}</span>,
    }));
  }
  if (groupBy === "project") {
    for (const t of tasks) push(t.projectId ?? "__none__", t);
    const keys = [...bucket.keys()].sort((a, b) => (a === "__none__" ? 1 : b === "__none__" ? -1 : a.localeCompare(b)));
    return keys.map((k) => ({
      key: k,
      count: bucket.get(k)!.length,
      addField: k === "__none__" ? { projectId: null } : { projectId: k },
      chip: <span className="text-label text-foreground">{k === "__none__" ? "No project" : (projects.find((p) => p.projectId === k)?.projectName ?? `Project ${k}`)}</span>,
    }));
  }
  // due
  const dueKey = (t: Task): string => {
    const r = relativeDue(t.dueDate);
    if (!r) return "none";
    if (r.tone === "over") return "overdue";
    if (r.label === "Today") return "today";
    if (r.tone === "soon") return "week";
    return "later";
  };
  const ORDER = ["overdue", "today", "week", "later", "none"];
  const LABEL: Record<string, string> = { overdue: "Overdue", today: "Today", week: "This week", later: "Later", none: "No due date" };
  for (const t of tasks) push(dueKey(t), t);
  return ORDER.filter((k) => bucket.has(k)).map((k) => ({
    key: k,
    count: bucket.get(k)!.length,
    addField: k === "today" ? { dueDate: new Date().toISOString().slice(0, 10) } : {},
    chip: <span className={`text-label ${k === "overdue" ? "text-crit" : "text-foreground"}`}>{LABEL[k]}</span>,
  }));
}

/* --------------------------------------------------------------------- view */

export default function TaskListView({
  tasks, directory, projectId, projects, groupBy = "status", onOpen, onReload,
}: {
  tasks: Task[];
  directory: DirectoryEmployee[];
  projectId?: string;
  projects?: { projectId: string; projectName: string }[];
  groupBy?: TaskGroupBy;
  onOpen: (id: string) => void;
  onReload: () => void;
}) {
  const dir = useMemo(() => new Map(directory.map((d) => [d.EMPNO, d.name])), [directory]);
  const projectList = useMemo(() => projects ?? [], [projects]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [subtasks, setSubtasks] = useState<Record<string, Task[]>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const { groups, byKey } = useMemo(() => {
    const g = buildGroups(tasks, groupBy, dir, projectList);
    const map = new Map<string, Task[]>();
    // re-derive membership for render (buildGroups only returned metadata)
    for (const grp of g) map.set(grp.key, []);
    const add = (k: string, t: Task) => { if (!map.has(k)) map.set(k, []); map.get(k)!.push(t); };
    if (groupBy === "none") { for (const t of tasks) add("all", t); }
    else if (groupBy === "status") { for (const t of tasks) add(t.status, t); }
    else if (groupBy === "priority") { for (const t of tasks) add(t.priority, t); }
    else if (groupBy === "assignee") { for (const t of tasks) { if (t.assignees.length === 0) add("__none__", t); else for (const a of t.assignees) add(a.employeeId, t); } }
    else if (groupBy === "project") { for (const t of tasks) add(t.projectId ?? "__none__", t); }
    else {
      for (const t of tasks) {
        const r = relativeDue(t.dueDate);
        const k = !r ? "none" : r.tone === "over" ? "overdue" : r.label === "Today" ? "today" : r.tone === "soon" ? "week" : "later";
        add(k, t);
      }
    }
    return { groups: g, byKey: map };
  }, [tasks, groupBy, dir, projectList]);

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

  const addTask = async (addField: AddField) => {
    if (!newTitle.trim()) { setAddingIn(null); return; }
    await tasksApi.create({ title: newTitle.trim(), projectId: projectId ?? null, ...addField });
    setNewTitle("");
    setAddingIn(null);
    onReload();
  };

  return (
    <div className="rounded-card border border-border bg-card overflow-hidden scroll-thin overflow-x-auto">
      <div className={`${GRID} px-3 py-2 border-b border-border bg-table-header text-overline text-muted-foreground ${MIN_W}`}>
        <span className="pl-[52px]">Name</span><span>Project</span><span>Assignee</span><span>Due date</span><span>Priority</span><span />
      </div>
      <div className={MIN_W}>
        {groups.map((grp) => {
          const rows = byKey.get(grp.key) ?? [];
          if (rows.length === 0 && addingIn !== grp.key) return null;
          const collapsed = collapsedGroups.has(grp.key);
          return (
            <div key={grp.key}>
              <button
                onClick={() => setCollapsedGroups((c) => { const n = new Set(c); if (n.has(grp.key)) n.delete(grp.key); else n.add(grp.key); return n; })}
                className="w-full flex items-center gap-2 px-3 py-2 bg-primary/[0.03] border-y border-border text-label text-foreground"
              >
                {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {grp.chip}
                <span className="text-muted-foreground text-caption">{grp.count}</span>
              </button>
              {!collapsed && (
                <>
                  {rows.map((t) => (
                    <div key={t.id}>
                      <Row task={t} depth={0} dir={dir} directory={directory} projects={projectList} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={expanded.has(t.id)} toggleExpand={toggleExpand} />
                      {expanded.has(t.id) && (subtasks[t.id] ?? []).map((st) => (
                        <Row key={st.id} task={st} depth={1} dir={dir} directory={directory} projects={projectList} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={false} toggleExpand={() => {}} />
                      ))}
                    </div>
                  ))}
                  {grp.addField && (addingIn === grp.key ? (
                    <div className="px-3 py-1.5 border-b border-border" style={{ paddingLeft: 44 }}>
                      <Input
                        autoFocus
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") addTask(grp.addField!); if (e.key === "Escape") { setAddingIn(null); setNewTitle(""); } }}
                        onBlur={() => addTask(grp.addField!)}
                        placeholder="Task name..."
                        className="h-7 text-caption"
                      />
                    </div>
                  ) : (
                    <button onClick={() => setAddingIn(grp.key)} className="w-full flex items-center gap-1.5 px-3 py-1.5 border-b border-border text-caption text-muted-foreground hover:text-primary" style={{ paddingLeft: 44 }}>
                      <Plus className="w-3.5 h-3.5" /> Add task
                    </button>
                  ))}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
