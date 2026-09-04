import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from "../ui/chart";
import { FolderKanban, ClipboardCheck, CalendarClock } from "lucide-react";
import { getCurrentUser, isHr } from "../../utils/auth";
import { hrmsApi, LeaveBalance, LEAVE_TYPE_LABELS, PendingApprovalItem } from "../../services/hrmsApi";
import { projectApi, MyProject } from "../../services/projectApi";
import MyWork from "./MyWork";

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const STATUS_STYLES: Record<string, string> = {
  "On Track": "bg-good-soft text-good border-transparent",
  "At Risk": "bg-warn-soft text-warn border-transparent",
  Delayed: "bg-crit-soft text-crit border-transparent",
};

const leaveChartConfig: ChartConfig = {
  available: { label: "Available", color: "var(--chart-1)" },
};

function inrCrores(amount: number | null): string {
  if (amount == null) return "-";
  return `₹${(amount / 1e7).toFixed(2)} Cr`;
}

export default function DashboardHome() {
  const user = getCurrentUser();
  const hrOrAdmin = isHr(user);

  const [projects, setProjects] = useState<MyProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [pendingQueue, setPendingQueue] = useState<PendingApprovalItem[]>([]);
  const [myApplicationsPending, setMyApplicationsPending] = useState(0);
  const [loadingActivity, setLoadingActivity] = useState(true);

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

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hour = new Date().getHours();
  const chartData = balances.map((b) => ({
    type: LEAVE_TYPE_LABELS[b.leaveType],
    available: Math.max(0, b.accrued + b.carriedForward - b.used - b.pending),
  }));

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto space-y-8">
      <div>
        <h1 className="text-page-title text-foreground">
          {greetingForHour(hour)}, {user?.name?.split(" ")[0] ?? "there"}
        </h1>
        <p className="text-body text-muted-foreground mt-1">Here's what's happening across your work today.</p>
      </div>

      <MyWork />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Card className="border-border lg:col-span-2">
          <CardContent className="pt-6">
            <div className="text-overline text-muted-foreground mb-4">Leave Balance</div>
            {chartData.length === 0 ? (
              <div className="text-caption text-muted-foreground py-10 text-center">No leave balance data yet.</div>
            ) : (
              <ChartContainer config={leaveChartConfig} className="h-[220px] w-full">
                <BarChart data={chartData} barCategoryGap="35%">
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="type" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} width={28} allowDecimals={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="available" fill="var(--color-available)" radius={[4, 4, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-overline text-muted-foreground mb-4">Pending Critical Work</div>
            {loadingActivity && <div className="text-sm text-muted-foreground py-6 text-center">Loading...</div>}
            {!loadingActivity && (
              <div className="space-y-3">
                <Link to="/hrms/leave" className="flex items-center gap-3 p-3 rounded-card border border-border hover:border-primary/40 transition-colors">
                  <CalendarClock size={18} className="text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground">My pending leave</div>
                    <div className="text-xs text-muted-foreground">{myApplicationsPending} awaiting decision</div>
                  </div>
                </Link>
                {hrOrAdmin && (
                  <Link to="/hrms/leave" className="flex items-center gap-3 p-3 rounded-card border border-border hover:border-primary/40 transition-colors">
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

      <div>
        <div className="flex items-center gap-2 mb-4">
          <FolderKanban size={18} className="text-muted-foreground" />
          <h2 className="text-section text-foreground">My Projects</h2>
        </div>
        {projectsLoading && <div className="text-sm text-muted-foreground py-6">Loading...</div>}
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
