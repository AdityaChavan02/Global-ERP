import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Plus, CalendarPlus, CheckSquare, User, Check, MoreHorizontal, PanelRightOpen, BellPlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Button } from "../ui/button";
import { Combobox } from "../ui/combobox";
import { DatePicker } from "../ui/date-picker";
import ReminderDialog from "../reminders/ReminderDialog";
import { Task, CalendarEvent, tasksApi } from "../../services/tasksApi";
import { STATUS_META, isOverdue } from "./taskMeta";

/** The 3-dot quick actions on an unscheduled / overdue task. */
function UnscheduledActions({
  task, directory, onOpen, onReload,
}: {
  task: Task;
  directory: { EMPNO: string; name: string }[];
  onOpen: (id: string) => void;
  onReload: () => void;
}) {
  const [reminder, setReminder] = useState(false);
  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 p-1 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-muted opacity-0 group-hover/u:opacity-100 transition-opacity"
            title="Actions"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-56 p-2 space-y-2" onClick={(e) => e.stopPropagation()}>
          <div>
            <div className="text-overline text-muted-foreground mb-1">Schedule</div>
            <DatePicker
              value={task.dueDate ?? null}
              onChange={(v) => { tasksApi.update(task.id, { dueDate: v ?? null }).then(onReload); }}
              className="w-full"
              size="sm"
            />
          </div>
          <div>
            <div className="text-overline text-muted-foreground mb-1">Assign</div>
            <Combobox
              value={task.assignees[0]?.employeeId ?? ""}
              onChange={async (v) => { await tasksApi.setAssignees(task.id, v ? [v] : []); onReload(); }}
              options={[{ value: "", label: "Unassigned" }, ...directory.map((d) => ({ value: d.EMPNO, label: d.name }))]}
              className="h-8 w-full" searchPlaceholder="Search people..."
            />
          </div>
          <button onClick={() => setReminder(true)} className="w-full flex items-center gap-2 px-1.5 py-1.5 rounded-field hover:bg-muted text-caption text-left">
            <BellPlus className="w-3.5 h-3.5" /> Set a reminder
          </button>
          <button onClick={() => onOpen(task.id)} className="w-full flex items-center gap-2 px-1.5 py-1.5 rounded-field hover:bg-muted text-caption text-left">
            <PanelRightOpen className="w-3.5 h-3.5" /> Open task
          </button>
        </PopoverContent>
      </Popover>
      {reminder && (
        <ReminderDialog open onClose={() => setReminder(false)} entityType="Task" entityId={task.id} defaultTitle={task.title} />
      )}
    </>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function TaskCalendarView({
  tasks,
  events,
  directory = [],
  assigneeIds = [],
  onAssigneesChange,
  onOpen,
  onCreateTask,
  onCreateEvent,
  onOpenEvent,
  onReload,
}: {
  tasks: Task[];
  events: CalendarEvent[];
  directory?: { EMPNO: string; name: string }[];
  assigneeIds?: string[];
  onAssigneesChange?: (ids: string[]) => void;
  onOpen: (id: string) => void;
  onCreateTask: (date: string) => void;
  onCreateEvent: (date: string) => void;
  onOpenEvent: (e: CalendarEvent) => void;
  onReload?: () => void;
}) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [menuDay, setMenuDay] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const tasksByDate = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const a = m.get(t.dueDate) ?? []; a.push(t); m.set(t.dueDate, a);
    }
    return m;
  }, [tasks]);
  const eventsByDate = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of events) { const a = m.get(e.date) ?? []; a.push(e); m.set(e.date, a); }
    return m;
  }, [events]);

  const grid = useMemo(() => {
    const first = new Date(cursor);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [cursor]);

  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const todayIso = iso(new Date());
  const unscheduled = tasks.filter((t) => !t.dueDate).length;

  return (
    <div className="rounded-card border border-border bg-card flex flex-col relative" onClick={() => setMenuDay(null)}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-border overflow-x-auto">
        <div className="flex items-center gap-2 @lg:gap-3 shrink-0">
          <button
            onClick={() => setCursor(new Date())}
            className="text-caption text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded-field transition-colors"
          >
            Today
          </button>
          <div className="flex items-center gap-1">
            <button onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))} className="p-1.5 rounded-field hover:bg-muted"><ChevronLeft className="w-4 h-4" /></button>
            <button onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))} className="p-1.5 rounded-field hover:bg-muted"><ChevronRight className="w-4 h-4" /></button>
            <span className="text-label text-foreground ml-2 min-w-[120px]">{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className={assigneeIds.length > 0 ? "text-primary bg-primary/10" : "text-muted-foreground"}>
                <User className="w-4 h-4 mr-1.5" /> Assignee {assigneeIds.length > 0 && `(${assigneeIds.length})`}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-0" align="end">
              <div className="p-2 flex flex-col gap-1 max-h-64 overflow-y-auto">
                {directory.length === 0 && (
                  <div className="px-2 py-1.5 text-caption text-muted-foreground">No directory loaded</div>
                )}
                {directory.map((emp) => (
                  <button
                    key={emp.EMPNO}
                    className="flex items-center justify-between w-full p-2 text-caption rounded hover:bg-muted text-left"
                    onClick={() => {
                      onAssigneesChange?.(
                        assigneeIds.includes(emp.EMPNO)
                          ? assigneeIds.filter((id) => id !== emp.EMPNO)
                          : [...assigneeIds, emp.EMPNO],
                      );
                    }}
                  >
                    <span>{emp.name}</span>
                    {assigneeIds.includes(emp.EMPNO) && <Check className="w-4 h-4 text-primary" />}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="flex flex-1 relative overflow-hidden">
        {/* Unscheduled + overdue rail - left of the calendar */}
        <div className={`flex transition-[width] duration-300 ease-in-out border-r border-border bg-muted/30 shrink-0 ${drawerOpen ? "w-64" : "w-8"}`}>
           {drawerOpen && (
             <div className="flex-1 p-4 overflow-y-auto min-w-0 order-1">
               <h3 className="text-label text-foreground mb-4">Unscheduled &amp; overdue</h3>
               <div className="space-y-2">
                 {tasks.filter((t) => !t.dueDate || isOverdue(t)).map((t) => (
                   <div key={t.id} className="group/u w-full p-2 border border-border rounded-field bg-card hover:bg-muted text-caption">
                     <div className="flex items-center gap-2">
                       <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${isOverdue(t) ? "bg-crit" : STATUS_META[t.status].dot}`} />
                       <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(t.id); }} className="truncate text-label text-foreground text-left flex-1 min-w-0 hover:text-primary">{t.title}</button>
                       <UnscheduledActions task={t} directory={directory} onOpen={onOpen} onReload={onReload ?? (() => {})} />
                     </div>
                     <div className="text-caption text-muted-foreground mt-1 ml-4">
                       {t.dueDate ? "Overdue" : "Unscheduled"}
                     </div>
                   </div>
                 ))}
                 {tasks.filter((t) => !t.dueDate || isOverdue(t)).length === 0 && (
                   <div className="text-caption text-muted-foreground text-center mt-8">Nothing here.</div>
                 )}
               </div>
             </div>
           )}
           <button
             type="button"
             className="w-8 shrink-0 flex flex-col items-center py-4 cursor-pointer hover:bg-muted transition-colors order-2 border-l border-border"
             onClick={(e) => { e.stopPropagation(); setDrawerOpen(!drawerOpen); }}
             title="Unscheduled and waiting longest"
           >
             <div className="[writing-mode:vertical-lr] text-overline text-muted-foreground whitespace-nowrap mt-2 flex items-center gap-2">
               Unscheduled &amp; overdue
               {unscheduled > 0 && <span className="bg-muted text-foreground px-1.5 py-0.5 rounded-full text-overline [writing-mode:horizontal-tb]">{unscheduled}</span>}
             </div>
           </button>
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          <div className="grid grid-cols-7 border-b border-border">
            {DOW.map((d) => <div key={d} className="px-2 py-1.5 text-overline text-muted-foreground border-r border-border last:border-r-0">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {grid.map((d, i) => {
              const inMonth = d.getMonth() === cursor.getMonth();
              const key = iso(d);
              const dayTasks = tasksByDate.get(key) ?? [];
              const dayEvents = eventsByDate.get(key) ?? [];
              return (
                <div key={i} className={`group relative min-h-[104px] border-r border-b border-border last:border-r-0 p-1.5 ${inMonth ? "" : "bg-muted/30"}`}>
                  <div className="flex items-center justify-between mb-1">
                    <button
                      onClick={(e) => { e.stopPropagation(); setMenuDay(menuDay === key ? null : key); }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-muted text-muted-foreground transition-opacity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <span className={`text-caption ${key === todayIso ? "text-primary font-semibold" : inMonth ? "text-muted-foreground" : "text-muted-foreground/40"}`}>{d.getDate()}</span>
                  </div>
                  {menuDay === key && (
                    <div className="absolute z-20 top-7 left-1.5 w-36 rounded-card border border-border bg-popover shadow-overlay p-1" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => { onCreateTask(key); setMenuDay(null); }} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-field hover:bg-muted text-caption text-left"><CheckSquare className="w-3.5 h-3.5" /> Task</button>
                      <button onClick={() => { onCreateEvent(key); setMenuDay(null); }} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-field hover:bg-muted text-caption text-left"><CalendarPlus className="w-3.5 h-3.5" /> Event</button>
                    </div>
                  )}
                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <button key={ev.id} onClick={(e) => { e.stopPropagation(); onOpenEvent(ev); }} className="w-full text-left flex items-center gap-1 text-overline truncate rounded px-1 py-0.5 bg-primary/10 text-primary hover:bg-primary/20">
                        {ev.startTime && <span className="tabular">{ev.startTime}</span>}
                        <span className="truncate">{ev.title}</span>
                      </button>
                    ))}
                    {dayTasks.slice(0, 3).map((t) => (
                      <button key={t.id} onClick={(e) => { e.stopPropagation(); onOpen(t.id); }} className="w-full text-left flex items-center gap-1 text-overline truncate hover:bg-muted rounded px-1 py-0.5">
                        <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isOverdue(t) ? "bg-crit" : STATUS_META[t.status].dot}`} />
                        {assigneeIds.length > 0 && t.assignees.length > 0 && (
                          <span className="shrink-0 w-3.5 h-3.5 rounded-full bg-muted flex items-center justify-center text-overline text-muted-foreground mr-0.5" title={directory.find((d) => d.EMPNO === t.assignees[0].employeeId)?.name}>
                            {directory.find((d) => d.EMPNO === t.assignees[0].employeeId)?.name?.charAt(0) ?? "?"}
                          </span>
                        )}
                        <span className="truncate text-foreground">{t.title}</span>
                      </button>
                    ))}
                    {dayTasks.length > 3 && <div className="text-overline text-muted-foreground px-1">+{dayTasks.length - 3} more</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
