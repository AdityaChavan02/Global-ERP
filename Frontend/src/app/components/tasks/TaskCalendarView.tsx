import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, CheckSquare, CalendarPlus } from "lucide-react";
import { Button } from "../ui/button";
import { Task, CalendarEvent } from "../../services/tasksApi";
import { STATUS_META, isOverdue } from "./taskMeta";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function TaskCalendarView({
  tasks,
  events,
  onOpen,
  onCreateTask,
  onCreateEvent,
  onOpenEvent,
}: {
  tasks: Task[];
  events: CalendarEvent[];
  onOpen: (id: string) => void;
  onCreateTask: (date: string) => void;
  onCreateEvent: (date: string) => void;
  onOpenEvent: (e: CalendarEvent) => void;
}) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [menuDay, setMenuDay] = useState<string | null>(null);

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
    <div className="rounded-card border border-border bg-card overflow-hidden" onClick={() => setMenuDay(null)}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
          <button onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))} className="p-1.5 rounded-field hover:bg-muted"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))} className="p-1.5 rounded-field hover:bg-muted"><ChevronRight className="w-4 h-4" /></button>
          <span className="text-label text-foreground ml-1">{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</span>
        </div>
        {unscheduled > 0 && <span className="text-caption text-muted-foreground">{unscheduled} unscheduled</span>}
      </div>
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
  );
}
