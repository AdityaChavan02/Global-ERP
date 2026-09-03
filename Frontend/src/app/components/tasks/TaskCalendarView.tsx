import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../ui/button";
import { Task } from "../../services/tasksApi";
import { STATUS_META, isOverdue } from "./taskMeta";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function TaskCalendarView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });

  const byDate = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const arr = m.get(t.dueDate) ?? [];
      arr.push(t);
      m.set(t.dueDate, arr);
    }
    return m;
  }, [tasks]);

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
    <div className="rounded-card border border-border bg-card overflow-hidden">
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
          const dayTasks = byDate.get(key) ?? [];
          return (
            <div key={i} className={`min-h-[92px] border-r border-b border-border last:border-r-0 p-1.5 ${inMonth ? "" : "bg-muted/30"}`}>
              <div className={`text-caption text-right mb-1 ${key === todayIso ? "text-primary font-semibold" : inMonth ? "text-muted-foreground" : "text-muted-foreground/40"}`}>{d.getDate()}</div>
              <div className="space-y-1">
                {dayTasks.slice(0, 4).map((t) => (
                  <button key={t.id} onClick={() => onOpen(t.id)} className="w-full text-left flex items-center gap-1 text-overline truncate hover:bg-muted rounded px-1 py-0.5">
                    <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isOverdue(t) ? "bg-crit" : STATUS_META[t.status].dot}`} />
                    <span className="truncate text-foreground">{t.title}</span>
                  </button>
                ))}
                {dayTasks.length > 4 && <div className="text-overline text-muted-foreground px-1">+{dayTasks.length - 4} more</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
