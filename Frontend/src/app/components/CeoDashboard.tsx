import { useEffect, useState } from "react";
import { InsightsSection } from "./ui/insights-section";
import { useNavigate } from "react-router";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis } from "recharts";
import { RefreshCw, PenLine, Users, UserCheck, CalendarClock, UserPlus, FolderKanban, FileStack } from "lucide-react";
import PageContainer from "./shell/PageContainer";
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "./ui/table";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./ui/chart";
import { hiringApi, CeoOverview } from "../services/hiringApi";
import { Hint } from "./ui/hint";

const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  PERMANENT: "Permanent", PROBATION: "Probation", INTERN: "Intern", APPRENTICE: "Apprentice", CONTRACT: "Contract", FIXED_TERM: "Fixed-term", TRAINEE: "Trainee",
};

function fmtDate(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
function daysAgo(iso: string | null): string {
  if (!iso) return "";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  if (d <= 0) return "today";
  if (d === 1) return "1 day";
  return `${d} days`;
}

function StatTile({ icon: Icon, label, value, tone }: {
  icon: typeof Users; label: string; value: number; tone?: "good" | "warn" | "accent";
}) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`w-9 h-9 rounded-field flex items-center justify-center shrink-0 ${
          tone === "warn" ? "bg-warn-soft text-warn" : tone === "good" ? "bg-good-soft text-good" : "bg-primary/10 text-primary"
        }`}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-metric text-foreground tabular leading-none">{value}</div>
          <div className="text-caption text-muted-foreground mt-1">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function CeoDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState<CeoOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let alive = true;
    hiringApi.ceoOverview()
      .then((r) => {
        if (!alive) return;
        if (r.success) { setData(r.data); setError(null); }
        else setError(r.message || "We couldn't load the overview just now. Please try again in a moment.");
      })
      .catch(() => { if (alive) setError("We couldn't reach the server just now. Please try again in a moment."); });
    return () => { alive = false; };
  }, []);

  const refresh = () => {
    setRefreshing(true);
    hiringApi.ceoOverview()
      .then((r) => { if (r.success) { setData(r.data); setError(null); } else setError(r.message || "We couldn't load the overview just now. Please try again in a moment."); })
      .catch(() => setError("We couldn't reach the server just now. Please try again in a moment."))
      .finally(() => setRefreshing(false));
  };

  const deptChart = (data?.headcount.byDepartment ?? []).map((d) => ({ name: d.department, count: d.count }));

  return (
    <PageContainer title="CEO Overview">
      <div className="flex items-center justify-between mb-4">
        <div className="flex justify-end"><Hint>Company-wide people, projects and the agreements waiting on your signature.</Hint></div>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {error && (
        <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3 mb-4">{error}</div>
      )}

      {!data ? (
        <div className="text-muted-foreground py-16 text-center">Loading...</div>
      ) : (
        <div className="space-y-6">
          <InsightsSection id="ceo">
          <div className="grid gap-3 grid-cols-2 @lg:grid-cols-3 @5xl:grid-cols-6">
            <StatTile icon={PenLine} label="Awaiting your signature" value={data.agreements.pending.length} tone={data.agreements.pending.length ? "warn" : "good"} />
            <StatTile icon={UserCheck} label="Active employees" value={data.headcount.active} tone="good" />
            <StatTile icon={CalendarClock} label="On leave" value={data.headcount.onLeave} tone="warn" />
            <StatTile icon={UserPlus} label="Joined last 30 days" value={data.headcount.joinedLast30Days} tone="good" />
            <StatTile icon={FolderKanban} label="Projects" value={data.projects.total} />
            <StatTile icon={FileStack} label="Open roles" value={data.recruitment.openRoles} />
          </div>
          </InsightsSection>

          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="text-overline text-muted-foreground">Awaiting your signature</div>
                <Button size="sm" variant="outline" onClick={() => navigate("/hrms/recruitment-logs?tab=appointments")}>Open Appointment Letters</Button>
              </div>
              {data.agreements.pending.length === 0 ? (
                <div className="text-body text-good py-6 text-center">All caught up. Every approved agreement has been signed.</div>
              ) : (
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Candidate</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Waiting</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.agreements.pending.map((a) => (
                        <TableRow key={a.id} className="hover:bg-muted cursor-pointer" onClick={() => navigate("/hrms/recruitment-logs?tab=appointments")}>
                          <TableCell className="font-medium text-foreground">{a.candidateName}</TableCell>
                          <TableCell className="text-muted-foreground">{a.designation || "-"}</TableCell>
                          <TableCell className="text-muted-foreground">{a.department || "-"}</TableCell>
                          <TableCell className="text-muted-foreground">{daysAgo(a.waitingSince)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 @3xl:grid-cols-2">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="text-overline text-muted-foreground mb-4">Headcount by department</div>
                {deptChart.length === 0 ? (
                  <div className="text-caption text-muted-foreground py-8 text-center">No employee records.</div>
                ) : (
                  <ChartContainer config={{ count: { label: "Employees", color: "var(--chart-1)" } }} className="h-64 w-full">
                    <BarChart data={deptChart} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid horizontal={false} />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                    </BarChart>
                  </ChartContainer>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {data.headcount.byEmploymentType.map((t) => (
                    <Badge key={t.type} variant="secondary">{EMPLOYMENT_TYPE_LABELS[t.type] ?? t.type}: {t.count}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-overline text-muted-foreground">Projects ({data.projects.total})</div>
                  <div className="text-caption text-muted-foreground">{data.projects.totalDrawings.toLocaleString("en-IN")} drawings</div>
                </div>
                <div className="overflow-x-auto min-w-0 max-h-64 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Project</TableHead>
                        <TableHead className="text-right">Drawings</TableHead>
                        <TableHead>Updated</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.projects.list.length === 0 && (
                        <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No projects.</TableCell></TableRow>
                      )}
                      {data.projects.list.map((p) => (
                        <TableRow key={p.projectId} className="hover:bg-muted cursor-pointer" onClick={() => navigate("/pmg-projects")}>
                          <TableCell className="font-mono text-caption text-primary">{p.projectId}</TableCell>
                          <TableCell className="text-foreground">{p.projectName}</TableCell>
                          <TableCell className="text-right tabular text-muted-foreground">{p.totalDrawings.toLocaleString("en-IN")}</TableCell>
                          <TableCell className="text-muted-foreground">{fmtDate(p.updatedAt)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
