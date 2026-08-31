import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Pie, PieChart, Cell, AreaChart, Area } from "recharts";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig, ChartLegend, ChartLegendContent } from "../ui/chart";
import { FolderKanban, ClipboardCheck, CalendarClock, UserCheck, UserX, CalendarOff, Clock, LogOut, Users, Trophy } from "lucide-react";
import { getCurrentUser, isHrOrAdmin } from "../../utils/auth";
import { hrmsApi, LeaveBalance, LEAVE_TYPE_LABELS, PendingApprovalItem, OrgDashboardStats } from "../../services/hrmsApi";
import { projectApi, MyProject } from "../../services/projectApi";

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const STATUS_STYLES: Record<string, string> = {
  "On Track": "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900",
  "At Risk": "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900",
  Delayed: "bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-900",
};

const leaveChartConfig: ChartConfig = {
  available: { label: "Available", color: "var(--chart-1)" },
};

function inrCrores(amount: number | null): string {
  if (amount == null) return "—";
  return `₹${(amount / 1e7).toFixed(2)} Cr`;
}

const GENDER_COLORS: Record<string, string> = {
  Male: "var(--chart-1)",
  Female: "var(--chart-2)",
  Other: "var(--chart-3)",
  Unspecified: "var(--chart-4)",
};

const attendanceChartConfig: ChartConfig = {
  present: { label: "Present", color: "var(--chart-1)" },
  late: { label: "Late", color: "var(--chart-3)" },
  onLeave: { label: "On Leave", color: "var(--chart-2)" },
  absent: { label: "Absent", color: "var(--chart-5)" },
};

const genderChartConfig: ChartConfig = {
  count: { label: "Employees", color: "var(--chart-1)" },
};

function AttendanceKpiCard({
  icon,
  label,
  count,
  total,
  color,
  barColor,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  total: number;
  color: string;
  barColor: string;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between mb-2">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}>{icon}</div>
          <span className="text-xs font-medium text-muted-foreground">{pct}%</span>
        </div>
        <div className="text-2xl font-bold text-foreground">
          {count}
          <span className="text-sm font-normal text-muted-foreground"> / {total}</span>
        </div>
        <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mt-0.5">{label}</div>
        <div className="w-full h-1.5 rounded-full bg-secondary mt-3 overflow-hidden">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
      </CardContent>
    </Card>
  );
}

const departmentPerformanceConfig: ChartConfig = {
  output: { label: "Output", color: "var(--chart-1)" },
  target: { label: "Target", color: "var(--chart-2)" },
};

const resourceAllocationConfig: ChartConfig = {
  resources: { label: "Resources", color: "var(--chart-1)" },
};

export default function DashboardHome() {
  const user = getCurrentUser();
  const hrOrAdmin = isHrOrAdmin(user);

  const [projects, setProjects] = useState<MyProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [pendingQueue, setPendingQueue] = useState<PendingApprovalItem[]>([]);
  const [myApplicationsPending, setMyApplicationsPending] = useState(0);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [orgStats, setOrgStats] = useState<OrgDashboardStats | null>(null);
  const [orgStatsLoading, setOrgStatsLoading] = useState(hrOrAdmin);

  useEffect(() => {
    (async () => {
      try {
        const res = await projectApi.listMyProjects();
        setProjects(res.projects ?? []);
      } catch {
        setProjects([]);
      } finally {
        setProjectsLoading(false);
      }
    })();

    (async () => {
      setLoadingActivity(true);
      try {
        const [balanceRes, applicationsRes] = await Promise.all([
          hrmsApi.getMyLeaveBalances(),
          hrmsApi.listMyLeaveApplications(),
        ]);
        setBalances(balanceRes.data ?? []);
        setMyApplicationsPending((applicationsRes.data ?? []).filter((a) => a.status === "PENDING").length);
        if (hrOrAdmin) {
          const queueRes = await hrmsApi.listPendingApprovalQueue();
          setPendingQueue(queueRes.data ?? []);
        }
      } catch {
        // A dashboard widget failing to load shouldn't blank the whole page.
      } finally {
        setLoadingActivity(false);
      }
    })();

    if (hrOrAdmin) {
      (async () => {
        setOrgStatsLoading(true);
        try {
          const res = await hrmsApi.getOrgDashboardStats();
          setOrgStats(res.data ?? null);
        } catch {
          setOrgStats(null);
        } finally {
          setOrgStatsLoading(false);
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hour = new Date().getHours();
  const chartData = balances.map((b) => ({
    type: LEAVE_TYPE_LABELS[b.leaveType],
    available: Math.max(0, b.accrued + b.carriedForward - b.used - b.pending),
  }));

  const attendanceBreakdown = orgStats
    ? [
        { key: "present", name: "Present", value: Math.max(0, orgStats.present - orgStats.lateArrivals) },
        { key: "late", name: "Late", value: orgStats.lateArrivals },
        { key: "onLeave", name: "On Leave", value: orgStats.onLeave },
        { key: "absent", name: "Absent", value: orgStats.absent },
      ].filter((d) => d.value > 0)
    : [];

  const genderBreakdown = orgStats
    ? [
        { name: "Male", value: orgStats.headcountByGender.MALE },
        { name: "Female", value: orgStats.headcountByGender.FEMALE },
        { name: "Other", value: orgStats.headcountByGender.OTHER },
        { name: "Unspecified", value: orgStats.headcountByGender.UNSPECIFIED },
      ].filter((d) => d.value > 0)
    : [];

  const departmentOutputData = [
    { month: "Jan", output: 120, target: 100 },
    { month: "Feb", output: 132, target: 110 },
    { month: "Mar", output: 101, target: 115 },
    { month: "Apr", output: 143, target: 125 },
    { month: "May", output: 155, target: 135 },
    { month: "Jun", output: 162, target: 140 },
  ];

  const departmentResourceData = [
    { name: "Engineering", value: 45, fill: "var(--chart-1)" },
    { name: "Design", value: 25, fill: "var(--chart-2)" },
    { name: "Product", value: 15, fill: "var(--chart-3)" },
    { name: "QA", value: 15, fill: "var(--chart-4)" },
  ];

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          {greetingForHour(hour)}, {user?.name?.split(" ")[0] ?? "there"}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Here's what's happening across your work today.</p>
      </div>

      {hrOrAdmin && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground">Organisation Attendance Today</h2>
            {orgStats && <span className="text-xs text-muted-foreground">{orgStats.total} active employees</span>}
          </div>

          {orgStatsLoading && <div className="text-sm text-muted-foreground py-6">Loading…</div>}

          {!orgStatsLoading && orgStats && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <AttendanceKpiCard
                  icon={<UserCheck size={18} className="text-green-600" />}
                  label="Present"
                  count={orgStats.present}
                  total={orgStats.total}
                  color="bg-green-50 dark:bg-green-950"
                  barColor="bg-green-500"
                />
                <AttendanceKpiCard
                  icon={<UserX size={18} className="text-red-600" />}
                  label="Absent"
                  count={orgStats.absent}
                  total={orgStats.total}
                  color="bg-red-50 dark:bg-red-950"
                  barColor="bg-red-500"
                />
                <AttendanceKpiCard
                  icon={<CalendarOff size={18} className="text-blue-600" />}
                  label="On Leave"
                  count={orgStats.onLeave}
                  total={orgStats.total}
                  color="bg-blue-50 dark:bg-blue-950"
                  barColor="bg-blue-500"
                />
                <AttendanceKpiCard
                  icon={<Clock size={18} className="text-amber-600" />}
                  label="Late Arrivals"
                  count={orgStats.lateArrivals}
                  total={orgStats.total}
                  color="bg-amber-50 dark:bg-amber-950"
                  barColor="bg-amber-500"
                />
                <AttendanceKpiCard
                  icon={<LogOut size={18} className="text-purple-600" />}
                  label="Early Out"
                  count={orgStats.earlyOut}
                  total={orgStats.total}
                  color="bg-purple-50 dark:bg-purple-950"
                  barColor="bg-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <Card className="border-border">
                  <CardContent className="pt-6">
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Employees Attendance</div>
                    {attendanceBreakdown.length === 0 ? (
                      <div className="text-sm text-muted-foreground py-10 text-center">No attendance data yet.</div>
                    ) : (
                      <ChartContainer config={attendanceChartConfig} className="h-[200px] w-full">
                        <PieChart>
                          <ChartTooltip content={<ChartTooltipContent />} />
                          <Pie data={attendanceBreakdown} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} strokeWidth={2}>
                            {attendanceBreakdown.map((d) => (
                              <Cell key={d.key} fill={`var(--color-${d.key})`} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ChartContainer>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2 justify-center">
                      {attendanceBreakdown.map((d) => (
                        <div key={d.key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: `var(--color-${d.key})` }} />
                          {d.name}: {d.value}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 mb-4">
                      <Trophy size={14} className="text-muted-foreground" />
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Late Comers (30 days)</div>
                    </div>
                    {orgStats.lateComers.length === 0 ? (
                      <div className="text-sm text-muted-foreground py-10 text-center">No late arrivals recorded.</div>
                    ) : (
                      <div className="space-y-2.5">
                        {orgStats.lateComers.map((lc, idx) => (
                          <div key={lc.empNo} className="flex items-center gap-3">
                            <span className="w-5 h-5 rounded-full bg-secondary text-xs font-semibold flex items-center justify-center shrink-0 text-secondary-foreground">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm text-foreground truncate">{lc.name}</div>
                              <div className="text-xs text-muted-foreground">{lc.empNo}</div>
                            </div>
                            <span className="text-sm font-semibold text-foreground shrink-0">{lc.count}×</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 mb-4">
                      <Users size={14} className="text-muted-foreground" />
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Headcount</div>
                    </div>
                    {genderBreakdown.length === 0 ? (
                      <div className="text-sm text-muted-foreground py-10 text-center">No headcount data yet.</div>
                    ) : (
                      <>
                        <ChartContainer config={genderChartConfig} className="h-[140px] w-full">
                          <PieChart>
                            <ChartTooltip content={<ChartTooltipContent />} />
                            <Pie data={genderBreakdown} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62} strokeWidth={2}>
                              {genderBreakdown.map((d) => (
                                <Cell key={d.name} fill={GENDER_COLORS[d.name]} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ChartContainer>
                        <div className="text-center text-2xl font-bold text-foreground -mt-[104px] pointer-events-none">{orgStats.total}</div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-8 justify-center">
                          {genderBreakdown.map((d) => (
                            <div key={d.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: GENDER_COLORS[d.name] }} />
                              {d.name}: {d.value}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 mb-4">
                      <UserX size={14} className="text-muted-foreground" />
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Absent Today</div>
                    </div>
                    {orgStats.absentToday.length === 0 ? (
                      <div className="text-sm text-muted-foreground py-10 text-center">Everyone is accounted for.</div>
                    ) : (
                      <div className="space-y-2.5 max-h-[220px] overflow-y-auto">
                        {orgStats.absentToday.map((a) => (
                          <div key={a.empNo} className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center justify-center shrink-0">
                              {a.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm text-foreground truncate">{a.name}</div>
                              <div className="text-xs text-muted-foreground">{a.department ?? "—"}</div>
                            </div>
                            <span className="text-xs text-muted-foreground font-mono shrink-0">{a.empNo}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="border-border lg:col-span-2">
          <CardContent className="pt-6">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Leave Balance</div>
            {chartData.length === 0 ? (
              <div className="text-sm text-muted-foreground py-10 text-center">No leave balance data yet.</div>
            ) : (
              <ChartContainer config={leaveChartConfig} className="h-[220px] w-full">
                <BarChart data={chartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="type" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} width={28} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="available" fill="var(--color-available)" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Pending Critical Work</div>
            {loadingActivity && <div className="text-sm text-muted-foreground py-6 text-center">Loading…</div>}
            {!loadingActivity && (
              <div className="space-y-3">
                <Link to="/hrms/leave" className="flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary/40 transition-colors">
                  <CalendarClock size={18} className="text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground">My pending leave</div>
                    <div className="text-xs text-muted-foreground">{myApplicationsPending} awaiting decision</div>
                  </div>
                </Link>
                {hrOrAdmin && (
                  <Link to="/hrms/leave" className="flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary/40 transition-colors">
                    <ClipboardCheck size={18} className="text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground">Approvals waiting on you</div>
                      <div className="text-xs text-muted-foreground">{pendingQueue.length} item(s)</div>
                    </div>
                  </Link>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {user?.department_id && (
        <div>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-lg font-semibold text-foreground">{user.department_id} Analytics</h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Output Trend</div>
                <ChartContainer config={departmentPerformanceConfig} className="h-[300px] w-full">
                  <AreaChart data={departmentOutputData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorOutput" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-output)" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="var(--color-output)" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorTarget" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-target)" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="var(--color-target)" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} fontSize={12} width={40} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Area type="monotone" dataKey="target" stroke="var(--color-target)" fillOpacity={1} fill="url(#colorTarget)" />
                    <Area type="monotone" dataKey="output" stroke="var(--color-output)" fillOpacity={1} fill="url(#colorOutput)" />
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Resource Allocation</div>
                <ChartContainer config={resourceAllocationConfig} className="h-[300px] w-full">
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Pie data={departmentResourceData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100} strokeWidth={2}>
                      {departmentResourceData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 mb-4">
          <FolderKanban size={18} className="text-muted-foreground" />
          <h2 className="text-lg font-semibold text-foreground">My Projects</h2>
        </div>
        {projectsLoading && <div className="text-sm text-muted-foreground py-6">Loading…</div>}
        {!projectsLoading && projects.length === 0 && (
          <Card className="border-border border-dashed">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              You're not staffed on any project yet.
            </CardContent>
          </Card>
        )}
        {!projectsLoading && projects.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <Card key={p.projectId} className="border-border">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <div className="font-semibold text-foreground">{p.projectName}</div>
                      {p.location && <div className="text-xs text-muted-foreground mt-0.5">{p.location}</div>}
                    </div>
                    {p.status && (
                      <Badge variant="outline" className={STATUS_STYLES[p.status] ?? "text-muted-foreground"}>
                        {p.status}
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-xs text-muted-foreground">My Role</div>
                      <div className="text-foreground font-medium">{p.myRole ?? "Team Member"}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Open Order</div>
                      <div className="text-foreground font-medium">{inrCrores(p.currentOpenOrder)}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
