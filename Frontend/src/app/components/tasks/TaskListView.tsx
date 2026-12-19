import { useEffect, useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
  type ColumnSizingState,
} from "@tanstack/react-table";
import { ChevronRight, ChevronDown, Plus, Flag, ListChecks, Check, Clock, PanelRightOpen, ArrowUp, ArrowDown, Columns3 } from "lucide-react";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Combobox } from "../ui/combobox";
import { DatePicker } from "../ui/date-picker";
import { Task, TaskStatus, TaskPriority, TaskChecklistItem, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, PRIORITY_ORDER, relativeDue } from "./taskMeta";
import { Avatar } from "../ui/avatar";
import { StatusChip } from "./TaskChips";
import { DueDate } from "../ui/due-date";

export type TaskGroupBy = "status" | "assignee" | "priority" | "project" | "due" | "none";

const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};
const taskTrackedSeconds = (t: Task) =>
  (t.timeEntries ?? []).reduce((n, e) => n + (e.durationSeconds ?? 0), 0) +
  (t.checklist ?? []).reduce((n, c) => n + (c.timeSeconds ?? 0), 0);

/* ------------------------------------------------------------- table columns */

/** The five data columns. The row body is still rendered by hand (grouping,
 * subtasks and checklist rows do not map onto a flat row model) - TanStack
 * owns the column model: order, size + resize, visibility and sorting. */
type ColId = "name" | "project" | "assignee" | "due" | "priority";
const DATA_COLS: ColId[] = ["name", "project", "assignee", "due", "priority"];
const LS_KEY = "tasks.list.table.v1";

const GRID = "grid items-center gap-2 px-3 py-1.5 border-b border-border text-caption";
const MIN_W = "min-w-[840px]";

/* ---------------------------------------------------------------- inline edit */

/** A cell that shows `display` and swaps to `editor` on click. Never selects
 * the whole row - only this cell lights up. */
function EditCell({ display, editor }: { display: React.ReactNode; editor: (close: () => void) => React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return <div className="rounded-sm ring-1 ring-inset ring-primary/40 -mx-1 px-1">{editor(() => setEditing(false))}</div>;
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
      display={<AssigneeStack ids={ids} dir={dir} directory={directory} />}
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
    <DatePicker
      plain
      value={task.dueDate}
      onChange={(iso) => onPatch(task.id, { dueDate: iso ?? null })}
      triggerContent={<DueLabel iso={task.dueDate} />}
      aria-label="Due date"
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
  return <DueDate iso={iso} className="text-caption" />;
}

function AssigneeStack({ ids, dir, directory }: { ids: string[]; dir: Map<string, string>; directory: DirectoryEmployee[] }) {
  if (ids.length === 0) return <span className="text-muted-foreground/30 text-caption">-</span>;
  return (
    <div className="flex -space-x-1.5">
      {ids.slice(0, 3).map((e) => {
        const emp = directory.find((d) => d.EMPNO === e);
        return (
          <Avatar key={e} name={emp?.name ?? dir.get(e) ?? e} photo={emp?.photoDataUrl} size={24} className="ring-2 ring-card" />
        );
      })}
      {ids.length > 3 && <span className="h-6 w-6 rounded-full bg-muted text-muted-foreground text-overline flex items-center justify-center ring-2 ring-card">+{ids.length - 3}</span>}
    </div>
  );
}

/* --------------------------------------------------------------------- rows */

function Row({
  task, depth, dir, directory, projects, onOpen, onPatch, onReload, expanded, toggleExpand, template, visible,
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
  template: string;
  visible: Record<ColId, boolean>;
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
      <div className={`${GRID} hover:bg-muted/40 group`} style={{ gridTemplateColumns: template, paddingLeft: 12 + depth * 22 }}>
        {visible.name && (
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
                className="flex-1 min-w-0 bg-transparent border-none outline-none rounded-sm ring-1 ring-inset ring-primary/40 px-1 text-foreground"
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
        )}

        {visible.project && <div className="min-w-0"><ProjectCell task={task} projects={projects} onPatch={onPatch} /></div>}
        {visible.assignee && <div className="min-w-0"><AssigneeCell task={task} dir={dir} directory={directory} onReload={onReload} /></div>}
        {visible.due && <div className="min-w-0"><DueCell task={task} onPatch={onPatch} /></div>}
        {visible.priority && <div className="min-w-0"><PriorityCell task={task} onPatch={onPatch} /></div>}
        <div />
      </div>

      {ckOpen && checklist.map((c) => (
        <ChecklistRow key={c.id} item={c} dir={dir} directory={directory} depth={depth} onToggle={toggleItem} onReload={onReload} template={template} visible={visible} />
      ))}
    </>
  );
}

/** T2 - the expanded checklist rows now edit assignee / due / time inline. */
function ChecklistRow({
  item, dir, directory, depth, onToggle, onReload, template, visible,
}: {
  item: TaskChecklistItem;
  dir: Map<string, string>;
  directory: DirectoryEmployee[];
  depth: number;
  onToggle: (id: string, next: boolean) => void;
  onReload: () => void;
  template: string;
  visible: Record<ColId, boolean>;
}) {
  const patch = async (d: Parameters<typeof tasksApi.updateChecklist>[1]) => {
    await tasksApi.updateChecklist(item.id, d);
    onReload();
  };
  return (
    <div className={`${GRID} bg-muted/20`} style={{ gridTemplateColumns: template, paddingLeft: 12 + depth * 22 + 30 }}>
      {visible.name && (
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
      )}
      {visible.project && <div className="min-w-0" />}
      {visible.assignee && (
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
      )}
      {visible.due && (
        <div className="min-w-0">
          <DatePicker
            plain
            value={item.dueDate}
            onChange={(iso) => patch({ dueDate: iso ?? null })}
            triggerContent={item.dueDate ? <DueLabel iso={item.dueDate} /> : <span className="text-muted-foreground/40">-</span>}
            aria-label="Checklist item due date"
          />
        </div>
      )}
      {visible.priority && (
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
      )}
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
      chip: <StatusChip status={s} className="text-overline" />,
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

const COL_HEADER: Record<ColId, string> = {
  name: "Name", project: "Project", assignee: "Assignee", due: "Due date", priority: "Priority",
};
const COL_DEFAULT_SIZE: Record<ColId, number> = { name: 460, project: 160, assignee: 150, due: 120, priority: 110 };
const COL_MIN_SIZE: Record<ColId, number> = { name: 220, project: 90, assignee: 90, due: 90, priority: 80 };

type Persisted = { sorting: SortingState; columnVisibility: VisibilityState; columnSizing: ColumnSizingState };
function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return { sorting: [], columnVisibility: {}, columnSizing: {}, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { sorting: [], columnVisibility: {}, columnSizing: {} };
}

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

  const persisted = useMemo(() => loadPersisted(), []);
  const [sorting, setSorting] = useState<SortingState>(persisted.sorting);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(persisted.columnVisibility);
  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>(persisted.columnSizing);

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ sorting, columnVisibility, columnSizing }));
    } catch { /* ignore */ }
  }, [sorting, columnVisibility, columnSizing]);

  const columns = useMemo<ColumnDef<Task>[]>(() => [
    {
      id: "name", header: COL_HEADER.name, enableHiding: false,
      size: COL_DEFAULT_SIZE.name, minSize: COL_MIN_SIZE.name,
      accessorFn: (t) => t.title.toLowerCase(),
    },
    {
      id: "project", header: COL_HEADER.project,
      size: COL_DEFAULT_SIZE.project, minSize: COL_MIN_SIZE.project,
      accessorFn: (t) => (t.projectId ? (projectList.find((p) => p.projectId === t.projectId)?.projectName ?? t.projectId) : "").toLowerCase(),
    },
    {
      id: "assignee", header: COL_HEADER.assignee,
      size: COL_DEFAULT_SIZE.assignee, minSize: COL_MIN_SIZE.assignee,
      accessorFn: (t) => (t.assignees[0] ? (dir.get(t.assignees[0].employeeId) ?? "") : "").toLowerCase(),
    },
    {
      id: "due", header: COL_HEADER.due,
      size: COL_DEFAULT_SIZE.due, minSize: COL_MIN_SIZE.due,
      accessorFn: (t) => t.dueDate ?? "9999-99-99",
    },
    {
      id: "priority", header: COL_HEADER.priority,
      size: COL_DEFAULT_SIZE.priority, minSize: COL_MIN_SIZE.priority,
      accessorFn: (t) => PRIORITY_META[t.priority].rank,
    },
  ], [projectList, dir]);

  const table = useReactTable({
    // No paging here, so nothing to reset. With the reset on, a fresh data list on a redraw redraws again, for ever.
    autoResetAll: false,
    data: tasks,
    columns,
    state: { sorting, columnVisibility, columnSizing },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    columnResizeMode: "onChange",
    enableColumnResizing: true,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const orderedTasks = table.getSortedRowModel().rows.map((r) => r.original);

  const visible = useMemo(() => {
    const v = {} as Record<ColId, boolean>;
    for (const id of DATA_COLS) v[id] = columnVisibility[id] !== false;
    return v;
  }, [columnVisibility]);

  const template = useMemo(() => {
    const parts = DATA_COLS.filter((id) => visible[id]).map((id) => `${columnSizing[id] ?? COL_DEFAULT_SIZE[id]}px`);
    return [...parts, "minmax(0,1fr)"].join(" ");
  }, [visible, columnSizing]);

  const { groups, byKey } = useMemo(() => {
    const g = buildGroups(orderedTasks, groupBy, dir, projectList);
    const map = new Map<string, Task[]>();
    for (const grp of g) map.set(grp.key, []);
    const add = (k: string, t: Task) => { if (!map.has(k)) map.set(k, []); map.get(k)!.push(t); };
    if (groupBy === "none") { for (const t of orderedTasks) add("all", t); }
    else if (groupBy === "status") { for (const t of orderedTasks) add(t.status, t); }
    else if (groupBy === "priority") { for (const t of orderedTasks) add(t.priority, t); }
    else if (groupBy === "assignee") { for (const t of orderedTasks) { if (t.assignees.length === 0) add("__none__", t); else for (const a of t.assignees) add(a.employeeId, t); } }
    else if (groupBy === "project") { for (const t of orderedTasks) add(t.projectId ?? "__none__", t); }
    else {
      for (const t of orderedTasks) {
        const r = relativeDue(t.dueDate);
        const k = !r ? "none" : r.tone === "over" ? "overdue" : r.label === "Today" ? "today" : r.tone === "soon" ? "week" : "later";
        add(k, t);
      }
    }
    return { groups: g, byKey: map };
  }, [orderedTasks, groupBy, dir, projectList]);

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

  const hiddenCount = DATA_COLS.filter((id) => !visible[id]).length;

  return (
    <div className="rounded-card border border-border bg-card overflow-hidden scroll-thin overflow-x-auto">
      <div
        className={`${GRID} px-3 py-2.5 border-b border-border bg-table-header text-caption font-medium text-muted-foreground ${MIN_W}`}
        style={{ gridTemplateColumns: template }}
      >
        {table.getHeaderGroups()[0].headers.map((header) => {
          const id = header.column.id as ColId;
          const sorted = header.column.getIsSorted();
          return (
            <div key={header.id} className={`relative flex items-center gap-1 ${id === "name" ? "pl-[52px]" : ""}`}>
              <button
                type="button"
                onClick={() => header.column.toggleSorting()}
                className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                title="Sort"
              >
                {COL_HEADER[id]}
                {sorted === "asc" && <ArrowUp className="w-3 h-3" />}
                {sorted === "desc" && <ArrowDown className="w-3 h-3" />}
              </button>
              {header.column.getCanResize() && (
                <span
                  onMouseDown={header.getResizeHandler()}
                  onTouchStart={header.getResizeHandler()}
                  className="absolute right-0 top-1/2 -translate-y-1/2 h-4 w-1 cursor-col-resize rounded bg-border/0 hover:bg-primary/50"
                  role="separator"
                  aria-orientation="vertical"
                />
              )}
            </div>
          );
        })}
        <div className="flex items-center justify-end">
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" title="Columns" className="text-muted-foreground hover:text-foreground transition-colors">
                <Columns3 className="w-3.5 h-3.5" />
                {hiddenCount > 0 && <span className="ml-0.5 text-overline">{DATA_COLS.length - hiddenCount}/{DATA_COLS.length}</span>}
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-40 p-1">
              {DATA_COLS.map((id) => {
                const col = table.getColumn(id)!;
                return (
                  <label key={id} className={`flex items-center gap-2 rounded-field px-2 py-1.5 text-caption ${col.getCanHide() ? "cursor-pointer hover:bg-muted" : "opacity-50"}`}>
                    <input
                      type="checkbox"
                      checked={col.getIsVisible()}
                      disabled={!col.getCanHide()}
                      onChange={col.getToggleVisibilityHandler()}
                    />
                    {COL_HEADER[id]}
                  </label>
                );
              })}
            </PopoverContent>
          </Popover>
        </div>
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
                      <Row task={t} depth={0} dir={dir} directory={directory} projects={projectList} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={expanded.has(t.id)} toggleExpand={toggleExpand} template={template} visible={visible} />
                      {expanded.has(t.id) && (subtasks[t.id] ?? []).map((st) => (
                        <Row key={st.id} task={st} depth={1} dir={dir} directory={directory} projects={projectList} onOpen={onOpen} onPatch={patch} onReload={onReload} expanded={false} toggleExpand={() => {}} template={template} visible={visible} />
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
