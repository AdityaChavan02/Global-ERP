import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { List, LayoutGrid, CalendarDays, GanttChartSquare, Search, SlidersHorizontal, Flag, Layers, X } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Combobox } from "../ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { PRIORITY_META, PRIORITY_ORDER, STATUS_META, STATUS_ORDER } from "./taskMeta";
import { tasksApi, calendarApi, Task, DirectoryEmployee, CalendarEvent } from "../../services/tasksApi";
import { projectApi } from "../../services/projectApi";
import TaskListView, { TaskGroupBy } from "./TaskListView";
import TaskBoardView from "./TaskBoardView";
import TaskCalendarView from "./TaskCalendarView";
import TaskGanttView from "./TaskGanttView";
import TaskDrawer from "./TaskDrawer";
import EventDialog from "./EventDialog";

const GROUP_OPTIONS: { value: TaskGroupBy; label: string }[] = [
  { value: "status", label: "Status" },
  { value: "assignee", label: "Assignee" },
  { value: "priority", label: "Priority" },
  { value: "project", label: "Project" },
  { value: "due", label: "Due date" },
  { value: "none", label: "None" },
];

type View = "list" | "board" | "calendar" | "gantt";
const VIEWS: { id: View; label: string; icon: typeof List }[] = [
  { id: "list", label: "List", icon: List },
  { id: "board", label: "Board", icon: LayoutGrid },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "gantt", label: "Gantt", icon: GanttChartSquare },
];

export default function TasksPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get("project") || undefined;
  const view = (params.get("view") as View) || "list";
  const scope = (params.get("scope") as "mine" | "all") || "all";
  const groupBy = (params.get("group") as TaskGroupBy) || "status";

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [directory, setDirectory] = useState<DirectoryEmployee[]>([]);
  const [projects, setProjects] = useState<{ projectId: string; projectName: string }[]>([]);
  const [openId, setOpenId] = useState<string | null>(params.get("task"));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [eventDialog, setEventDialog] = useState<{ event: CalendarEvent | null; date: string | null } | null>(null);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [assigneeFilter, setAssigneeFilter] = useState<string[]>([]);
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [dueFilter, setDueFilter] = useState<"any" | "overdue" | "today" | "week" | "month" | "none">("any");

  const loadEvents = async () => {
    try {
      const res = await calendarApi.list({ projectId });
      setEvents(res.events);
    } catch { setEvents([]); }
  };

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await tasksApi.list({ 
        projectId, 
        scope: scope === "mine" ? "mine" : undefined,
        assigneeIds: assigneeIds.length > 0 ? assigneeIds.join(",") : undefined
      });
      setTasks(res.tasks);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    tasksApi.directory().then((r) => setDirectory(r.employees)).catch(() => setDirectory([]));
    projectApi.listMyProjects().then((r) => setProjects((r.projects ?? []).map((p) => ({ projectId: p.projectId, projectName: p.projectName })))).catch(() => setProjects([]));
  }, []);
  useEffect(() => {
    load();
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, scope, assigneeIds]);

  const projectName = useMemo(() => projects.find((p) => p.projectId === projectId)?.projectName, [projects, projectId]);
  const allTags = useMemo(() => [...new Set(tasks.flatMap((t) => t.tags ?? []))].sort(), [tasks]);

  const shownTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const inDue = (t: Task) => {
      if (dueFilter === "any") return true;
      if (dueFilter === "none") return !t.dueDate;
      if (!t.dueDate) return false;
      const d = new Date(t.dueDate + "T00:00:00");
      const days = Math.round((d.getTime() - today.getTime()) / 86_400_000);
      if (dueFilter === "overdue") return days < 0 && t.status !== "COMPLETE";
      if (dueFilter === "today") return days === 0;
      if (dueFilter === "week") return days >= 0 && days <= 7;
      return days >= 0 && days <= 31;
    };
    return tasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q)) return false;
      if (priorityFilter.length > 0 && !priorityFilter.includes(t.priority)) return false;
      if (statusFilter.length > 0 && !statusFilter.includes(t.status)) return false;
      if (assigneeFilter.length > 0 && !t.assignees.some((a) => assigneeFilter.includes(a.employeeId))) return false;
      if (tagFilter.length > 0 && !(t.tags ?? []).some((tag) => tagFilter.includes(tag))) return false;
      if (!inDue(t)) return false;
      return true;
    });
  }, [tasks, search, priorityFilter, statusFilter, assigneeFilter, tagFilter, dueFilter]);
  const filterCount =
    (scope === "mine" ? 1 : 0) + (projectId ? 1 : 0) + priorityFilter.length +
    statusFilter.length + assigneeFilter.length + tagFilter.length + (dueFilter !== "any" ? 1 : 0);

  const clearFilters = () => {
    const next = new URLSearchParams(params);
    next.delete("project");
    next.delete("scope");
    setParams(next, { replace: true });
    setPriorityFilter([]); setStatusFilter([]); setAssigneeFilter([]); setTagFilter([]); setDueFilter("any");
  };

  return (
    <div className="flow-children px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto space-y-4">
      <div>
        <h1 className="text-page-title text-foreground">Tasks</h1>
        <p className="text-caption text-muted-foreground mt-0.5">
          {projectId ? `Project ${projectId}${projectName ? ` · ${projectName}` : ""}` : "Every task you can see"}
        </p>
      </div>

      {/* view tabs */}
      <div className="flex items-center gap-1 border-b border-border">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            onClick={() => setParam("view", v.id)}
            className={`flex items-center gap-2 px-3 py-2 text-label border-b-2 transition-colors ${
              view === v.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <v.icon className={`w-4 h-4 ${view === v.id ? "text-primary" : "text-muted-foreground/70"}`} />
            {v.label}
          </button>
        ))}
      </div>

      {/* controls bar - sits directly below the tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks" className="h-8 w-56 pl-8" />
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="xs"
              className={`h-6 gap-1 px-1 text-overline font-medium normal-case tracking-normal hover:bg-transparent ${filterCount > 0 ? "text-primary hover:text-primary" : "text-muted-foreground hover:text-foreground"}`}
            >
              <SlidersHorizontal className="size-3" /> Filter{filterCount > 0 && ` (${filterCount})`}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-3 space-y-3 max-h-[70vh] overflow-y-auto">
            <div>
              <div className="text-overline text-muted-foreground mb-1.5">Project</div>
              <Combobox
                value={projectId ?? ""}
                onChange={(v) => setParam("project", v || null)}
                options={[{ value: "", label: "All projects" }, ...projects.map((p) => ({ value: p.projectId, label: `${p.projectId} - ${p.projectName}` }))]}
                placeholder="All projects" searchPlaceholder="Search projects..." className="h-8 w-full"
              />
            </div>

            <label className="flex items-center gap-2 text-caption text-foreground">
              <input type="checkbox" checked={scope === "mine"} onChange={(e) => setParam("scope", e.target.checked ? "mine" : null)} />
              Only tasks assigned to me
            </label>

            <div>
              <div className="text-overline text-muted-foreground mb-1.5">Status</div>
              <div className="grid grid-cols-2 gap-1">
                {STATUS_ORDER.map((s) => (
                  <label key={s} className="flex items-center gap-1.5 text-caption">
                    <input type="checkbox" checked={statusFilter.includes(s)}
                      onChange={(e) => setStatusFilter((c) => e.target.checked ? [...c, s] : c.filter((x) => x !== s))} />
                    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[s].dot}`} /> {STATUS_META[s].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="text-overline text-muted-foreground mb-1.5">Priority</div>
              <div className="flex flex-col gap-1">
                {PRIORITY_ORDER.filter((p) => p !== "NONE").map((p) => (
                  <label key={p} className="flex items-center gap-2 text-caption">
                    <input type="checkbox" checked={priorityFilter.includes(p)}
                      onChange={(e) => setPriorityFilter((cur) => e.target.checked ? [...cur, p] : cur.filter((x) => x !== p))} />
                    <Flag className={`w-3 h-3 ${PRIORITY_META[p].flagColor}`} fill="currentColor" /> {PRIORITY_META[p].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="text-overline text-muted-foreground mb-1.5">Assignee</div>
              <Combobox
                value=""
                onChange={(v) => { if (v && !assigneeFilter.includes(v)) setAssigneeFilter((c) => [...c, v]); }}
                options={directory.filter((d) => !assigneeFilter.includes(d.EMPNO)).map((d) => ({ value: d.EMPNO, label: d.name }))}
                placeholder="Add an assignee..." searchPlaceholder="Search people..." className="h-8 w-full"
              />
              {assigneeFilter.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {assigneeFilter.map((id) => (
                    <button key={id} onClick={() => setAssigneeFilter((c) => c.filter((x) => x !== id))}
                      className="inline-flex items-center gap-1 rounded-pill bg-muted px-2 py-0.5 text-caption hover:bg-secondary">
                      {directory.find((d) => d.EMPNO === id)?.name ?? id} <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="text-overline text-muted-foreground mb-1.5">Due date</div>
              <div className="grid grid-cols-3 gap-1">
                {(["any", "overdue", "today", "week", "month", "none"] as const).map((d) => (
                  <button key={d} onClick={() => setDueFilter(d)}
                    className={`px-2 py-1 rounded-field text-caption capitalize transition-colors ${dueFilter === d ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground"}`}>
                    {d === "week" ? "7 days" : d === "month" ? "30 days" : d === "none" ? "No date" : d}
                  </button>
                ))}
              </div>
            </div>

            {allTags.length > 0 && (
              <div>
                <div className="text-overline text-muted-foreground mb-1.5">Tags</div>
                <div className="flex flex-wrap gap-1">
                  {allTags.map((tag) => (
                    <button key={tag} onClick={() => setTagFilter((c) => c.includes(tag) ? c.filter((x) => x !== tag) : [...c, tag])}
                      className={`rounded-pill px-2 py-0.5 text-caption transition-colors ${tagFilter.includes(tag) ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filterCount > 0 && (
              <button onClick={clearFilters} className="text-caption text-primary hover:underline">Clear all filters</button>
            )}
          </PopoverContent>
        </Popover>

        {view === "list" && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="xs" className="h-6 gap-1 px-1 text-overline font-medium normal-case tracking-normal text-muted-foreground hover:bg-transparent hover:text-foreground">
                <Layers className="size-3" /> Group: {GROUP_OPTIONS.find((g) => g.value === groupBy)?.label}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-44 p-1">
              {GROUP_OPTIONS.map((g) => (
                <button key={g.value} onClick={() => setParam("group", g.value === "status" ? null : g.value)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-field text-caption transition-colors ${
                    groupBy === g.value ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground"
                  }`}>
                  {g.label}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="mt-1">
        {loading && tasks.length === 0 ? (
          <div className="text-body text-muted-foreground py-12 text-center">Loading tasks...</div>
        ) : view === "list" ? (
          <TaskListView tasks={shownTasks} directory={directory} projectId={projectId} projects={projects} groupBy={groupBy} onOpen={setOpenId} onReload={() => load(true)} />
        ) : view === "board" ? (
          <TaskBoardView tasks={shownTasks} directory={directory} projectId={projectId} onOpen={setOpenId} onReload={() => load(true)} />
        ) : view === "calendar" ? (
          <TaskCalendarView
            tasks={tasks}
            events={events}
            directory={directory}
            assigneeIds={assigneeIds}
            onAssigneesChange={setAssigneeIds}
            onReload={() => load(true)}
            onOpen={setOpenId}
            onOpenEvent={(e) => setEventDialog({ event: e, date: null })}
            onCreateEvent={(date) => setEventDialog({ event: null, date })}
            onCreateTask={async (date) => {
              const res = await tasksApi.create({ title: "New task", dueDate: date, projectId: projectId ?? null });
              load(true);
              setOpenId(res.task.id);
            }}
          />
        ) : (
          <TaskGanttView tasks={shownTasks} onOpen={setOpenId} />
        )}
      </div>

      <TaskDrawer taskId={openId} onClose={() => setOpenId(null)} onChanged={() => { load(true); }} directory={directory} />
      <EventDialog
        open={!!eventDialog}
        event={eventDialog?.event ?? null}
        defaultDate={eventDialog?.date ?? null}
        projectId={projectId}
        onClose={() => setEventDialog(null)}
        onSaved={loadEvents}
      />
    </div>
  );
}
