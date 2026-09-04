import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Bar, CartesianGrid, XAxis, YAxis, ComposedChart, Line, AreaChart, Area } from "recharts";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "../ui/chart";
import { ListTodo, Settings, CheckCircle2, CalendarDays } from "lucide-react";
import { tasksApi, Task } from "../../services/tasksApi";
import { projectApi } from "../../services/projectApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META, isOverdue, relativeDue } from "../tasks/taskMeta";
import { getCurrentUser } from "../../utils/auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Label } from "../ui/label";
import { Switch } from "../ui/switch";
import { Button } from "../ui/button";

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
  
  // Dashboard Config State lazily initialized
  const [widgetVisibility, setWidgetVisibility] = useState(() => {
    const saved = localStorage.getItem("mywork-dashboard-config");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.widgetVisibility) return parsed.widgetVisibility;
      } catch (e) {
        console.error(e);
      }
    }
    return {
      tasks: true,
      efficiency: true,
      projectProgress: true,
      committedVsCompleted: true
    };
  });
  
  const [accentColor, setAccentColor] = useState(() => {
    const saved = localStorage.getItem("mywork-dashboard-config");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.accentColor) return parsed.accentColor;
      } catch (e) {
        console.error(e);
      }
    }
    return "var(--primary)";
  });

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

  const saveConfig = (vis: typeof widgetVisibility, col: string) => {
    setWidgetVisibility(vis);
    setAccentColor(col);
    localStorage.setItem("mywork-dashboard-config", JSON.stringify({ widgetVisibility: vis, accentColor: col }));
  };

  const projName = (id: string | null) => (id ? projectNames[id] ?? `Project ${id}` : "No project");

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

  const efficiencyData = useMemo(() => {
    const buckets = buildBuckets(period);
    return buckets.map((b) => {
      let completed = 0;
      for (const t of tasks) {
        if (t.completedAt) {
          const c = new Date(t.completedAt).getTime();
          if (c >= b.start && c < b.end) completed++;
        }
      }
      return { period: b.label, efficiency: Math.round(completed * 2.5) }; // Mock metric for efficiency rate
    });
  }, [tasks, period]);
  
  const projectProgress = useMemo(() => {
    let completed = 0, total = 0;
    let nextDue: Date | null = null;
    for (const t of tasks) {
      if (t.projectId) {
        total++;
        if (t.status === "COMPLETE") completed++;
        if (t.status !== "COMPLETE" && t.dueDate) {
          const d = new Date(t.dueDate);
          if (!nextDue || d < nextDue) nextDue = d;
        }
      }
    }
    return { completed, total, percent: total ? Math.round((completed / total) * 100) : 0, nextDue: nextDue ? nextDue.toISOString().slice(0, 10) : null };
  }, [tasks]);

  if (loading) {
    return <div className="text-sm text-muted-foreground py-8 text-center">Loading your work.</div>;
  }

  const user = getCurrentUser();
  const isJunior = user?.role === "JUNIOR";

  return (
    <div className="space-y-6" style={{ "--primary-dashboard": accentColor } as React.CSSProperties}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ListTodo size={18} className="text-muted-foreground" />
          <h2 className="text-section text-foreground">My Work</h2>
        </div>
        
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="gap-2">
              <Settings size={14} /> Customize Dashboard
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Customize Dashboard</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="flex items-center justify-between">
                <Label>Tasks Overview</Label>
                <Switch checked={widgetVisibility.tasks} onCheckedChange={(c) => saveConfig({...widgetVisibility, tasks: c}, accentColor)} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Efficiency Rate</Label>
                <Switch checked={widgetVisibility.efficiency} onCheckedChange={(c) => saveConfig({...widgetVisibility, efficiency: c}, accentColor)} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Project Progress</Label>
                <Switch checked={widgetVisibility.projectProgress} onCheckedChange={(c) => saveConfig({...widgetVisibility, projectProgress: c}, accentColor)} />
              </div>
              {!isJunior && (
                <div className="flex items-center justify-between">
                  <Label>Committed vs Completed</Label>
                  <Switch checked={widgetVisibility.committedVsCompleted} onCheckedChange={(c) => saveConfig({...widgetVisibility, committedVsCompleted: c}, accentColor)} />
                </div>
              )}
              <div className="pt-4 border-t">
                <Label className="block mb-2">Accent Color</Label>
                <div className="flex gap-2">
                  {["var(--primary)", "#10b981", "#3b82f6", "#f59e0b", "#ec4899"].map(col => (
                    <div key={col} className={`w-6 h-6 rounded-full cursor-pointer ${accentColor === col ? 'ring-2 ring-offset-2 ring-black dark:ring-white' : ''}`} style={{ background: col }} onClick={() => saveConfig(widgetVisibility, col)} />
                  ))}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {widgetVisibility.tasks && (
          <Card className="border-border">
            <CardContent className="pt-5">
              <div className="text-overline text-muted-foreground mb-4">Task Pipeline</div>
              <div className="space-y-6">
                {["TODO", "IN_PROGRESS", "COMPLETE"].map(s => {
                  if (!grouped[s]?.length) return null;
                  return (
                    <div key={s}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`w-2 h-2 rounded-full ${STATUS_META[s as keyof typeof STATUS_META]?.dot}`} />
                        <span className="text-caption font-medium">{STATUS_META[s as keyof typeof STATUS_META]?.label}</span>
                        <span className="text-caption text-muted-foreground/70">{grouped[s].length}</span>
                      </div>
                      <div className="divide-y divide-border">
                        {grouped[s].slice(0, 3).map((t) => <TaskRow key={t.id} t={t} project={projName(t.projectId)} />)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {widgetVisibility.efficiency && (
          <Card className="border-transparent shadow-none bg-transparent">
            <CardContent className="pt-5 px-0">
              <div className="flex items-center justify-between mb-4">
                <div className="text-overline text-muted-foreground">Efficiency Rate</div>
                <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
                  <SelectTrigger className="h-7 w-28 text-caption border-0 bg-transparent"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
                      <SelectItem key={p} value={p}>{PERIOD_LABEL[p]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="text-display font-medium text-[var(--primary-dashboard)] mb-2">{efficiencyData[efficiencyData.length-1]?.efficiency || 0}%</div>
              <div className="text-caption text-muted-foreground mb-6">Avg output relative to man-hours</div>
              <ChartContainer
                config={{ efficiency: { label: "Efficiency", color: "var(--primary-dashboard)" } }}
                className="h-[120px] w-full"
              >
                <AreaChart data={efficiencyData}>
                  <defs>
                    <linearGradient id="effGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary-dashboard)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--primary-dashboard)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="efficiency" stroke="var(--primary-dashboard)" fillOpacity={1} fill="url(#effGrad)" />
                  <ChartTooltip content={<ChartTooltipContent />} />
                </AreaChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        {widgetVisibility.projectProgress && (
          <Card className="border-border">
            <CardContent className="pt-5">
              <div className="text-overline text-muted-foreground mb-4">Project Progress</div>
              
              <div className="flex justify-between items-end mb-2">
                <div className="text-display font-medium">{projectProgress.percent}%</div>
                <div className="text-caption text-muted-foreground mb-1">{projectProgress.completed} / {projectProgress.total} tasks</div>
              </div>
              
              <div className="w-full bg-muted rounded-full h-2.5 mb-6">
                <div className="bg-[var(--primary-dashboard)] h-2.5 rounded-full transition-all duration-500" style={{ width: `${projectProgress.percent}%` }}></div>
              </div>
              
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-muted rounded-md"><CheckCircle2 size={16} className="text-muted-foreground" /></div>
                  <div>
                    <div className="text-caption font-medium">Tasks Completed</div>
                    <div className="text-xs text-muted-foreground">{projectProgress.completed} tasks done</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-muted rounded-md"><CalendarDays size={16} className="text-muted-foreground" /></div>
                  <div>
                    <div className="text-caption font-medium">Next Milestone</div>
                    <div className="text-xs text-muted-foreground">{projectProgress.nextDue ? new Date(projectProgress.nextDue).toLocaleDateString() : "No upcoming due dates"}</div>
                  </div>
                </div>
              </div>

            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {!isJunior && widgetVisibility.committedVsCompleted && (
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
        )}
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
