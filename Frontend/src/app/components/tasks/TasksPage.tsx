import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { List, LayoutGrid, CalendarDays, GanttChartSquare, Plus } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { tasksApi, calendarApi, Task, DirectoryEmployee, CalendarEvent } from "../../services/tasksApi";
import { projectApi } from "../../services/projectApi";
import TaskListView from "./TaskListView";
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

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [directory, setDirectory] = useState<DirectoryEmployee[]>([]);
  const [projects, setProjects] = useState<{ projectId: string; projectName: string }[]>([]);
  const [openId, setOpenId] = useState<string | null>(params.get("task"));
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [eventDialog, setEventDialog] = useState<{ event: CalendarEvent | null; date: string | null } | null>(null);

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
      const res = await tasksApi.list({ projectId, scope: scope === "mine" ? "mine" : undefined });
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
  }, [projectId, scope]);

  const createTask = async () => {
    if (!newTitle.trim()) { setAdding(false); return; }
    const res = await tasksApi.create({ title: newTitle.trim(), projectId: projectId ?? null });
    setNewTitle("");
    setAdding(false);
    load(true);
    setOpenId(res.task.id);
  };

  const projectName = useMemo(() => projects.find((p) => p.projectId === projectId)?.projectName, [projects, projectId]);

  return (
    <div className="p-6 lg:p-8 max-w-[1700px] mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-foreground">Tasks</h1>
          <p className="text-caption text-muted-foreground mt-0.5">
            {projectId ? `Project ${projectId}${projectName ? ` · ${projectName}` : ""}` : "Every task you can see"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={projectId ?? "__all"} onValueChange={(v) => setParam("project", v === "__all" ? null : v)}>
            <SelectTrigger className="h-8 w-52"><SelectValue placeholder="All projects" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">All projects (master)</SelectItem>
              {projects.map((p) => <SelectItem key={p.projectId} value={p.projectId}>{p.projectId} · {p.projectName}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={scope} onValueChange={(v) => setParam("scope", v)}>
            <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tasks</SelectItem>
              <SelectItem value="mine">My tasks</SelectItem>
            </SelectContent>
          </Select>
          {adding ? (
            <Input autoFocus value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") createTask(); if (e.key === "Escape") setAdding(false); }}
              onBlur={createTask} placeholder="Task name..." className="h-8 w-52" />
          ) : (
            <Button size="sm" onClick={() => setAdding(true)}><Plus className="w-4 h-4" /> Add task</Button>
          )}
        </div>
      </div>

      {/* view tabs */}
      <div className="flex items-center gap-1 border-b border-border -mb-px">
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

      {loading && tasks.length === 0 ? (
        <div className="text-body text-muted-foreground py-12 text-center">Loading tasks...</div>
      ) : view === "list" ? (
        <TaskListView tasks={tasks} directory={directory} projectId={projectId} onOpen={setOpenId} onReload={() => load(true)} />
      ) : view === "board" ? (
        <TaskBoardView tasks={tasks} directory={directory} projectId={projectId} onOpen={setOpenId} onReload={() => load(true)} />
      ) : view === "calendar" ? (
        <TaskCalendarView
          tasks={tasks}
          events={events}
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
        <TaskGanttView tasks={tasks} onOpen={setOpenId} />
      )}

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
