import { useMemo, useState } from "react";
import { Task } from "../../services/tasksApi";
import { STATUS_META, isOverdue } from "./taskMeta";

const DAY = 86_400_000;

export default function TaskGanttView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const [now] = useState(() => Date.now());
  const rows = tasks.filter((t) => t.startDate || t.dueDate);

  const { start, end, weeks } = useMemo(() => {
    const dates: number[] = [];
    for (const t of rows) {
      if (t.startDate) dates.push(new Date(t.startDate).getTime());
      if (t.dueDate) dates.push(new Date(t.dueDate).getTime());
    }
    if (dates.length === 0) return { start: now - 7 * DAY, end: now + 21 * DAY, weeks: [] as Date[] };
    const min = Math.min(...dates) - 3 * DAY;
    const max = Math.max(...dates) + 3 * DAY;
    // snap to Mondays
    const s = new Date(min); s.setHours(0, 0, 0, 0); s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
    const e = new Date(max);
    const wk: Date[] = [];
    for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 7)) wk.push(new Date(d));
    return { start: s.getTime(), end: e.getTime(), weeks: wk };
  }, [rows, now]);

  const span = Math.max(end - start, DAY);
  const pct = (ms: number) => `${((ms - start) / span) * 100}%`;
  const todayLeft = ((now - start) / span) * 100;

  if (rows.length === 0) {
    return <div className="rounded-card border border-border bg-card p-10 text-center text-body text-muted-foreground">No tasks have a start or due date yet. Set dates on a task to see it on the timeline.</div>;
  }

  return (
    <div className="rounded-card border border-border bg-card overflow-hidden">
      <div className="grid grid-cols-[240px_1fr]">
        {/* header */}
        <div className="border-b border-r border-border px-3 py-2 text-overline text-muted-foreground">Task</div>
        <div className="border-b border-border relative h-8 overflow-hidden">
          <div className="flex h-full">
            {weeks.map((w, i) => (
              <div key={i} className="border-r border-border px-1.5 text-overline text-muted-foreground whitespace-nowrap flex items-center" style={{ width: `${(7 * DAY / span) * 100}%` }}>
                {w.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </div>
            ))}
          </div>
        </div>
        {/* rows */}
        {rows.map((t) => {
          const s = t.startDate ? new Date(t.startDate).getTime() : new Date(t.dueDate!).getTime() - DAY;
          const e = t.dueDate ? new Date(t.dueDate).getTime() : s + DAY;
          return (
            <div key={t.id} className="contents">
              <button onClick={() => onOpen(t.id)} className="border-b border-r border-border px-3 py-2 text-caption text-left truncate hover:text-primary flex items-center gap-1.5">
                <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_META[t.status].dot}`} />
                <span className="truncate">{t.title}</span>
              </button>
              <div className="border-b border-border relative h-9">
                <div className="absolute inset-y-0 w-px bg-crit/50" style={{ left: `${todayLeft}%` }} />
                <button
                  onClick={() => onOpen(t.id)}
                  className={`absolute top-1/2 -translate-y-1/2 h-4 rounded-full ${isOverdue(t) ? "bg-crit" : t.status === "COMPLETE" ? "bg-good" : "bg-primary"} hover:brightness-110`}
                  style={{ left: pct(s), width: `calc(${pct(e)} - ${pct(s)} + 6px)`, minWidth: 6 }}
                  title={`${t.startDate ?? "?"} → ${t.dueDate ?? "?"}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
