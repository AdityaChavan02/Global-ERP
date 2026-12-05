import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Bar, BarChart, CartesianGrid, XAxis, YAxis, ComposedChart, Line, AreaChart, Area, Cell, LabelList,
} from "recharts";
import { Card, CardContent } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "../ui/chart";
import { ListTodo, CheckCircle2, CalendarDays, ClipboardCheck, CalendarClock } from "lucide-react";
import { tasksApi, Task } from "../../services/tasksApi";
import { projectApi, MyProject } from "../../services/projectApi";
import { PRIORITY_META, isOverdue, relativeDue } from "../tasks/taskMeta";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";
import { hrmsApi, PendingApprovalItem } from "../../services/hrmsApi";

type Period = "week" | "month" | "quarter" | "half" | "year";
const PERIOD_LABEL: Record<Period, string> = {
  week: "Weekly", month: "Monthly", quarter: "Quarterly", half: "6-monthly", year: "Yearly",
};

// buckets: [{ key, label, start, end }] most recent last
function buildBuckets(period: Period): { key: string; label: string; start: number; end: number }[] {
  const now = new Date();
  const out: { key: string; label: string; start: number; end: number }[] = [];
  const push = (start: Date, end: Date, label: string) =>
    out.push({ key: label, label, start: start.getTime(), end: end.getTime() });

  if (period === "week") {
    for (let i = 7; i >= 0; i--) {
      const s = new Date(now); s.setDate(now.getDate() - now.getDay() - i * 7); s.setHours(0, 0, 0, 0);
      const e = new Date(s); e.setDate(s.getDate() + 7);
      push(s, e, `${s.getMonth() + 1}/${s.getDate()}`);
    }
  } else if (period === "month") {
    for (let i = 5; i >= 0; i--) {
      const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      push(s, e, s.toLocaleString(undefined, { month: "short" }));
    }
  } else if (period === "quarter") {
    for (let i = 3; i >= 0; i--) {
      const q = Math.floor(now.getMonth() / 3) - i;
      const s = new Date(now.getFullYear(), q * 3, 1);
      const e = new Date(now.getFullYear(), q * 3 + 3, 1);
      push(s, e, `Q${((s.getMonth() / 3) | 0) + 1} ${String(s.getFullYear()).slice(2)}`);
    }
  } else if (period === "half") {
    for (let i = 3; i >= 0; i--) {
      const h = now.getMonth() < 6 ? 0 : 1;
      const s = new Date(now.getFullYear(), (h ? 6 : 0) - i * 6, 1);
      const e = new Date(s.getFullYear(), s.getMonth() + 6, 1);
      push(s, e, `${s.getMonth() < 6 ? "H1" : "H2"} ${String(s.getFullYear()).slice(2)}`);
    }
  } else {
    for (let i = 4; i >= 0; i--) {
      const s = new Date(now.getFullYear() - i, 0, 1);
      const e = new Date(now.getFullYear() - i + 1, 0, 1);
      push(s, e, String(s.getFullYear()));
    }
  }
  return out;
}

const CardShell = ({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) => (
  <Card className="h-full">
    <CardContent className="pt-5 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4 min-h-7">
        <div className="text-overline text-muted-foreground">{title}</div>
        {right}
      </div>
      <div className="flex-1 min-h-0">{children}</div>
    </CardContent>
  </Card>
);

/**
 * The universal work dashboard. Every non-Management role - junior through
 * senior manager - sees the same layout. Management gets a dedicated
 * dashboard elsewhere.
 */
export default function MyWork() {
  const user = getCurrentUser();
  const hrOrAdmin = worksFor(user, "leave");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<MyProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>("month");
  const [pendingQueue, setPendingQueue] = useState<PendingApprovalItem[]>([]);
  const [myLeavePending, setMyLeavePending] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([
      tasksApi.list({ scope: "mine" }),
      projectApi.listMyProjects().catch(() => ({ projects: [] as MyProject[] })),
      hrmsApi.listMyLeaveApplications().catch(() => ({ data: [] })),
      hrOrAdmin ? hrmsApi.listPendingApprovalQueue().catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
    ])
      .then(([t, p, apps, queue]) => {
        if (!alive) return;
        setTasks(t.tasks ?? []);
        setProjects(p.projects ?? []);
        setMyLeavePending((apps.data ?? []).filter((a) => a.status === "PENDING").length);
        setPendingQueue(queue.data ?? []);
      })
      .catch(() => { if (alive) setTasks([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [hrOrAdmin]);

  const projName = (id: string | null) => {
    if (!id) return "No project";
    return projects.find((p) => p.projectId === id)?.projectName ?? `Project ${id}`;
  };

  // Active work, overdue first, then priority, then soonest due.
  const activeTasks = useMemo(() => {
    return [...tasks]
      .filter((t) => t.status !== "COMPLETE")
      .sort((a, b) => {
        const ao = isOverdue(a) ? 0 : 1, bo = isOverdue(b) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        const pr = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
        if (pr !== 0) return pr;
        return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
      })
      .slice(0, 8);
  }, [tasks]);

  const committedVsCompleted = useMemo(() => {
    const buckets = buildBuckets(period);
    return buckets.map((b) => {
      let committed = 0, completed = 0;
      for (const t of tasks) {
        if (t.dueDate) {
          const d = new Date(t.dueDate + "T00:00:00").getTime();
          if (d >= b.start && d < b.end) committed++;
        }
        if (t.completedAt) {
          const c = new Date(t.completedAt).getTime();
          if (c >= b.start && c < b.end) completed++;
        }
      }
      return { period: b.label, committed, completed };
    });
  }, [tasks, period]);

  // On-time completion rate per bucket: of the tasks completed in the
  // window, how many landed on or before their due date.
  const efficiencyData = useMemo(() => {
    const buckets = buildBuckets(period);
    return buckets.map((b) => {
      let done = 0, onTime = 0;
      for (const t of tasks) {
        if (!t.completedAt) continue;
        const c = new Date(t.completedAt).getTime();
        if (c < b.start || c >= b.end) continue;
        done++;
        if (!t.dueDate || c <= new Date(t.dueDate + "T23:59:59").getTime()) onTime++;
      }
      return { period: b.label, efficiency: done ? Math.round((onTime / done) * 100) : 0 };
    });
  }, [tasks, period]);
  const efficiencyNow = efficiencyData[efficiencyData.length - 1]?.efficiency ?? 0;

  // Completion % per project (0-100). Projects the user is staffed on that
  // have no tasks read as 0%.
  const perProject = useMemo(() => {
    const agg = new Map<string, { name: string; done: number; total: number }>();
    for (const p of projects) agg.set(p.projectId, { name: p.projectName, done: 0, total: 0 });
    for (const t of tasks) {
      if (!t.projectId) continue;
      const row = agg.get(t.projectId) ?? { name: projName(t.projectId), done: 0, total: 0 };
      row.total++;
      if (t.status === "COMPLETE") row.done++;
      agg.set(t.projectId, row);
    }
    return [...agg.values()]
      .map((r) => ({ name: r.name, percent: r.total ? Math.round((r.done / r.total) * 100) : 0, done: r.done, total: r.total }))
      .sort((a, b) => b.percent - a.percent)
      .slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, projects]);

  const projTotals = useMemo(() => {
    let done = 0, total = 0;
    let nextDue: number | null = null;
    for (const t of tasks) {
      if (!t.projectId) continue;
      total++;
      if (t.status === "COMPLETE") done++;
      else if (t.dueDate) {
        const d = new Date(t.dueDate).getTime();
        if (nextDue == null || d < nextDue) nextDue = d;
      }
    }
    return { done, total, nextDue };
  }, [tasks]);

  if (loading) {
    return <div className="text-body text-muted-foreground py-8 text-center">Loading your work.</div>;
  }

  const periodSelect = (
    <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
      <SelectTrigger className="h-7 w-28 text-caption border-0 bg-transparent shadow-none"><SelectValue /></SelectTrigger>
      <SelectContent>
        {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
          <SelectItem key={p} value={p}>{PERIOD_LABEL[p]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ListTodo className="w-4 h-4 text-muted-foreground" />
        <h2 className="text-section text-foreground">My Work</h2>
      </div>

      {/* Top row - three cards, one shell */}
      <div className="grid gap-4 @3xl:grid-cols-3 items-stretch">
        <CardShell title="Task pipeline">
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="text-overline text-muted-foreground">
                  <th className="text-left font-bold pb-2">Task</th>
                  <th className="text-left font-bold pb-2">Project</th>
                  <th className="text-right font-bold pb-2">Due</th>
                </tr>
              </thead>
              <tbody>
                {activeTasks.length === 0 ? (
                  <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">You are all caught up.</td></tr>
                ) : (
                  activeTasks.map((t) => {
                    const over = isOverdue(t);
                    const due = relativeDue(t.dueDate);
                    return (
                      <tr key={t.id} className="border-t border-border">
                        <td className="py-1.5 pr-2 max-w-0">
                          <Link to="/tasks" className="flex items-center gap-1.5 group">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRIORITY_META[t.priority].className.replace("text-", "bg-").split(" ")[0]}`} />
                            <span className={`truncate group-hover:underline ${over ? "text-crit font-medium" : "text-foreground"}`}>{t.title}</span>
                          </Link>
                        </td>
                        <td className="py-1.5 pr-2 text-muted-foreground whitespace-nowrap">{projName(t.projectId)}</td>
                        <td className={`py-1.5 text-right whitespace-nowrap tabular ${over ? "text-crit" : "text-muted-foreground"}`}>
                          {due ? due.label : "-"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardShell>

        <CardShell title="Efficiency rate" right={periodSelect}>
          <div className="text-display text-primary leading-none">{efficiencyNow}%</div>
          <div className="text-caption text-muted-foreground mt-1.5 mb-4">On-time task completion</div>
          <ChartContainer config={{ efficiency: { label: "On-time %", color: "var(--chart-2)" } }} className="h-[110px] w-full">
            <AreaChart data={efficiencyData} margin={{ left: 0, right: 4, top: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="effGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-efficiency)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--color-efficiency)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="period" tickLine={false} axisLine={false} fontSize={10} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area type="monotone" dataKey="efficiency" stroke="var(--color-efficiency)" strokeWidth={2} fill="url(#effGrad)" />
            </AreaChart>
          </ChartContainer>
        </CardShell>

        <CardShell title="Pending critical work">
          <div className="space-y-3">
            <Link to="/hrms/my-leave" className="flex items-center gap-3 p-3 rounded-card border border-border hover:border-primary/40 transition-colors">
              <CalendarClock className="w-4 h-4 text-warn shrink-0" />
              <div className="min-w-0">
                <div className="text-label text-foreground">My pending leave</div>
                <div className="text-caption text-muted-foreground">{myLeavePending} awaiting decision</div>
              </div>
            </Link>
            {hrOrAdmin && (
              <Link to="/hrms/leave" className="flex items-center gap-3 p-3 rounded-card border border-border hover:border-primary/40 transition-colors">
                <ClipboardCheck className="w-4 h-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="text-label text-foreground">Approvals waiting on you</div>
                  <div className="text-caption text-muted-foreground">{pendingQueue.length} item(s)</div>
                </div>
              </Link>
            )}
            {activeTasks.filter((t) => isOverdue(t)).slice(0, 3).map((t) => (
              <Link key={t.id} to="/tasks" className="flex items-center gap-3 p-3 rounded-card border border-border hover:border-primary/40 transition-colors">
                <CalendarClock className="w-4 h-4 text-crit shrink-0" />
                <div className="min-w-0">
                  <div className="text-label text-foreground truncate">{t.title}</div>
                  <div className="text-caption text-crit">Overdue - {relativeDue(t.dueDate)?.label}</div>
                </div>
              </Link>
            ))}
          </div>
        </CardShell>
      </div>

      {/* Bottom row - project progress + committed vs completed */}
      <div className="grid gap-4 @3xl:grid-cols-2 items-stretch">
        <CardShell title="Project progress">
          {perProject.length === 0 ? (
            <div className="text-caption text-muted-foreground py-10 text-center">No project tasks yet.</div>
          ) : (
            <ChartContainer
              config={Object.fromEntries(perProject.map((p, i) => [p.name, { label: p.name, color: `var(--chart-${(i % 6) + 1})` }]))}
              className="h-[190px] w-full"
            >
              <BarChart data={perProject} layout="vertical" margin={{ left: 4, right: 40, top: 2, bottom: 2 }}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                <XAxis type="number" domain={[0, 100]} tickLine={false} axisLine={false} fontSize={10} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" width={96} tickLine={false} axisLine={false} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="percent" radius={[0, 4, 4, 0]} maxBarSize={20}>
                  {perProject.map((_, i) => <Cell key={i} fill={`var(--chart-${(i % 6) + 1})`} />)}
                  <LabelList dataKey="percent" position="right" formatter={(v: number) => `${v}%`} className="fill-foreground text-overline" />
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="p-2 bg-muted rounded-field"><CheckCircle2 className="w-4 h-4 text-good" /></span>
              <div>
                <div className="text-label text-foreground">Tasks completed</div>
                <div className="text-caption text-muted-foreground">{projTotals.done} of {projTotals.total} project tasks</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="p-2 bg-muted rounded-field"><CalendarDays className="w-4 h-4 text-primary" /></span>
              <div>
                <div className="text-label text-foreground">Next milestone</div>
                <div className="text-caption text-muted-foreground">
                  {projTotals.nextDue ? new Date(projTotals.nextDue).toLocaleDateString("en-GB") : "No upcoming due dates"}
                </div>
              </div>
            </div>
          </div>
        </CardShell>

        <CardShell title="Committed vs completed" right={periodSelect}>
          <ChartContainer
            config={{ committed: { label: "Committed", color: "var(--chart-2)" }, completed: { label: "Completed", color: "var(--chart-3)" } }}
            className="h-[240px] w-full"
          >
            <ComposedChart data={committedVsCompleted}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="period" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={28} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="committed" fill="var(--color-committed)" radius={[3, 3, 0, 0]} maxBarSize={34} />
              <Line type="monotone" dataKey="completed" stroke="var(--color-completed)" strokeWidth={2} dot={{ r: 3 }} />
            </ComposedChart>
          </ChartContainer>
        </CardShell>
      </div>
    </div>
  );
}
