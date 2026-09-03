import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Bar, CartesianGrid, XAxis, YAxis, ComposedChart, Line, PieChart, Pie, Cell } from "recharts";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "../ui/chart";
import { ListTodo } from "lucide-react";
import { tasksApi, Task } from "../../services/tasksApi";
import { projectApi } from "../../services/projectApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, isOverdue, relativeDue } from "../tasks/taskMeta";

const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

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

export default function MyWork() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projectNames, setProjectNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>("month");

  useEffect(() => {
    let alive = true;
    Promise.all([tasksApi.list({ scope: "mine" }), projectApi.listMyProjects().catch(() => ({ projects: [] }))])
      .then(([t, p]) => {
        if (!alive) return;
        setTasks(t.tasks ?? []);
        const map: Record<string, string> = {};
        for (const pr of (p.projects ?? [])) map[pr.projectId] = pr.projectName;
        setProjectNames(map);
      })
      .catch(() => { if (alive) setTasks([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const projName = (id: string | null) => (id ? projectNames[id] ?? `Project ${id}` : "No project");

  const today = useMemo(() => {
    const t = new Date().toISOString().slice(0, 10);
    return tasks.filter((x) => x.dueDate === t && x.status !== "COMPLETE");
  }, [tasks]);

  const grouped = useMemo(() => {
    const g: Record<string, Task[]> = {};
    for (const s of STATUS_ORDER) g[s] = [];
    for (const t of tasks) (g[t.status] ??= []).push(t);
    for (const s of Object.keys(g)) {
      g[s].sort((a, b) => {
        const ao = isOverdue(a) ? 0 : 1, bo = isOverdue(b) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
      });
    }
    return g;
  }, [tasks]);

  const byProject = useMemo(() => {
    const m: Record<string, number> = {};
    for (const t of tasks) {
      if (t.status === "COMPLETE") continue;
      const k = projName(t.projectId);
      m[k] = (m[k] ?? 0) + 1;
    }
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, projectNames]);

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

  if (loading) {
    return <div className="text-sm text-muted-foreground py-8 text-center">Loading your work.</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-4">
          <ListTodo size={18} className="text-muted-foreground" />
          <h2 className="text-section text-foreground">My Work</h2>
          <Link to="/tasks" className="text-caption text-primary hover:underline ml-auto">Open Tasks</Link>
        </div>

        {tasks.length === 0 ? (
          <Card className="border-border border-dashed">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nothing assigned to you yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {today.length > 0 && (
              <Card className="border-border">
                <CardContent className="pt-5">
                  <div className="text-overline text-primary mb-3">Due today ({today.length})</div>
                  <div className="divide-y divide-border">
                    {today.map((t) => <TaskRow key={t.id} t={t} project={projName(t.projectId)} />)}
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {STATUS_ORDER.filter((s) => grouped[s]?.length).map((s) => (
                <Card key={s} className="border-border">
                  <CardContent className="pt-5">
                    <div className="flex items-center gap-2 mb-3">
                      <span className={`w-2 h-2 rounded-full ${STATUS_META[s].dot}`} />
                      <span className="text-overline text-muted-foreground">{STATUS_META[s].label}</span>
                      <span className="text-caption text-muted-foreground/70">{grouped[s].length}</span>
                    </div>
                    <div className="divide-y divide-border">
                      {grouped[s].slice(0, 6).map((t) => <TaskRow key={t.id} t={t} project={projName(t.projectId)} />)}
                    </div>
                    {grouped[s].length > 6 && (
                      <Link to="/tasks" className="text-caption text-primary hover:underline mt-2 inline-block">
                        {grouped[s].length - 6} more
                      </Link>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-overline text-muted-foreground mb-4">Open tasks by project</div>
            {byProject.length === 0 ? (
              <div className="h-[280px] flex items-center justify-center text-caption text-muted-foreground">No open tasks</div>
            ) : (
              <ChartContainer
                config={byProject.reduce((a, d, i) => ({ ...a, [d.name]: { label: d.name, color: CHART_COLORS[i % CHART_COLORS.length] } }), {})}
                className="h-[280px] w-full"
              >
                <PieChart>
                  <Pie data={byProject} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={95}>
                    {byProject.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <div className="text-overline text-muted-foreground">Committed vs completed</div>
              <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
                <SelectTrigger className="h-7 w-32 text-caption"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
                    <SelectItem key={p} value={p}>{PERIOD_LABEL[p]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <ChartContainer
              config={{ committed: { label: "Committed", color: "var(--chart-2)" }, completed: { label: "Completed", color: "var(--chart-3)" } }}
              className="h-[280px] w-full"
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function TaskRow({ t, project }: { t: Task; project: string }) {
  const over = isOverdue(t);
  const due = relativeDue(t.dueDate);
  return (
    <Link to="/tasks" className="flex items-center gap-2 py-1.5 group">
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRIORITY_META[t.priority].className.replace("text-", "bg-")}`} />
      <span className={`text-caption truncate flex-1 ${over ? "text-crit font-medium" : "text-foreground"} group-hover:underline`}>
        {t.title}
      </span>
      <span className="text-overline text-muted-foreground/70 shrink-0 hidden sm:inline">{project}</span>
      {due && (
        <Badge variant={due.tone === "over" ? "critical" : due.tone === "soon" ? "warning" : "secondary"} className="shrink-0">
          {due.label}
        </Badge>
      )}
    </Link>
  );
}
