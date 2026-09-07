import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { List, LayoutGrid, CalendarDays, GanttChartSquare, Plus, Search, SlidersHorizontal, Flag, Layers } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Combobox } from "../ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { PRIORITY_META, PRIORITY_ORDER } from "./taskMeta";
import { tasksApi, calendarApi, Task, DirectoryEmployee, CalendarEvent } from "../../services/tasksApi";
import { projectApi } from "../../services/projectApi";
import TaskListView, { TaskGroupBy } from "./TaskListView";

const GROUP_OPTIONS: { value: TaskGroupBy; label: string }[] = [
  { value: "status", label: "Status" },
  { value: "assignee", label: "Assignee" },
  { value: "priority", label: "Priority" },
  { value: "project", label: "Project" },
  { value: "due", label: "Due date" },
  { value: "none", label: "None" },
];
import TaskBoardView from "./TaskBoardView";
import TaskCalendarView from "./TaskCalendarView";
import TaskGanttView from "./TaskGanttView";
import TaskDrawer from "./TaskDrawer";
import EventDialog from "./EventDialog";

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
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [eventDialog, setEventDialog] = useState<{ event: CalendarEvent | null; date: string | null } | null>(null);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string[]>([]);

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

  const createTask = async () => {
    if (!newTitle.trim()) { setAdding(false); return; }
    const res = await tasksApi.create({ title: newTitle.trim(), projectId: projectId ?? null });
    setNewTitle("");
    setAdding(false);
    load(true);
    setOpenId(res.task.id);
  };

  const projectName = useMemo(() => projects.find((p) => p.projectId === projectId)?.projectName, [projects, projectId]);

  const shownTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q)) return false;
      if (priorityFilter.length > 0 && !priorityFilter.includes(t.priority)) return false;
      return true;
    });
  }, [tasks, search, priorityFilter]);
  const filterCount = (scope === "mine" ? 1 : 0) + (projectId ? 1 : 0) + priorityFilter.length;

  return (
    <div className="flow-children px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-foreground">Tasks</h1>
          <p className="text-caption text-muted-foreground mt-0.5">
            {projectId ? `Project ${projectId}${projectName ? ` · ${projectName}` : ""}` : "Every task you can see"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks"
              className="h-8 w-52 pl-8"
            />
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className={filterCount > 0 ? "text-primary border-primary/40" : ""}>
                <SlidersHorizontal className="w-4 h-4" /> Filter{filterCount > 0 && ` (${filterCount})`}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3 space-y-3">
              <div>
                <div className="text-overline text-muted-foreground mb-1.5">Project</div>
                <Combobox
                  value={projectId ?? ""}
                  onChange={(v) => setParam("project", v || null)}
                  options={[{ value: "", label: "All projects" }, ...projects.map((p) => ({ value: p.projectId, label: `${p.projectId} - ${p.projectName}` }))]}
                  placeholder="All projects"
                  searchPlaceholder="Search projects..."
                  className="h-8 w-full"
                />
              </div>
              <label className="flex items-center gap-2 text-caption text-foreground">
                <input type="checkbox" checked={scope === "mine"} onChange={(e) => setParam("scope", e.target.checked ? "mine" : null)} />
                Only tasks assigned to me
              </label>
              <div>
                <div className="text-overline text-muted-foreground mb-1.5">Priority</div>
                <div className="flex flex-col gap-1">
                  {PRIORITY_ORDER.filter((p) => p !== "NONE").map((p) => (
                    <label key={p} className="flex items-center gap-2 text-caption">
                      <input
                        type="checkbox"
                        checked={priorityFilter.includes(p)}
                        onChange={(e) => setPriorityFilter((cur) => e.target.checked ? [...cur, p] : cur.filter((x) => x !== p))}
                      />
                      <Flag className={`w-3 h-3 ${PRIORITY_META[p].flagColor}`} fill="currentColor" />
                      {PRIORITY_META[p].label}
                    </label>
                  ))}
                </div>
              </div>
              {filterCount > 0 && (
                <button
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.delete("project");
                    next.delete("scope");
                    setParams(next, { replace: true });
                    setPriorityFilter([]);
                  }}
                  className="text-caption text-primary hover:underline"
                >
                  Clear filters
                </button>
              )}
            </PopoverContent>
          </Popover>
          {adding ? (
            <Input autoFocus value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") createTask(); if (e.key === "Escape") setAdding(false); }}
              onBlur={createTask} placeholder="Task name..." className="h-8 w-52" />
          ) : (
            <Button size="sm" onClick={() => setAdding(true)}><Plus className="w-4 h-4" /> Add task</Button>
          )}
        </div>
      </div>

      {/* view tabs + list controls */}
      <div className="flex items-center justify-between gap-2 border-b border-border">
        <div className="flex items-center gap-1">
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
        {view === "list" && (
          <Popover>
            <PopoverTrigger asChild>
              <button className="flex items-center gap-1.5 px-2.5 py-1 mb-1 rounded-field text-caption text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                <Layers className="w-3.5 h-3.5" />
                Group: {GROUP_OPTIONS.find((g) => g.value === groupBy)?.label}
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-44 p-1">
              {GROUP_OPTIONS.map((g) => (
                <button
                  key={g.value}
                  onClick={() => setParam("group", g.value === "status" ? null : g.value)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-field text-caption transition-colors ${
                    groupBy === g.value ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="mt-5">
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
