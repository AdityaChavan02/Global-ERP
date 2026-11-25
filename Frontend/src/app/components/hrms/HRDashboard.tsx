import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  BarChart, Bar, CartesianGrid, XAxis, YAxis, PieChart, Pie, Cell,
} from "recharts";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "../ui/chart";
import { getHrDashboardStats, HrDashboardStats } from "../../services/adminApi";

const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  PERMANENT: "Permanent",
  PROBATION: "Probation",
  INTERN: "Intern",
  APPRENTICE: "Apprentice",
  CONTRACT: "Contract",
};
const GENDER_LABELS: Record<string, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
  UNSPECIFIED: "Not specified",
};
const STATUS_COLORS = ["var(--chart-3)", "var(--chart-4)", "var(--chart-6)"];
const CATEGORY_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

function StatTile({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-body font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-display font-bold text-foreground tabular">{value}</div>
        {sub && <p className="text-caption text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function HRDashboard() {
  const [stats, setStats] = useState<HrDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyResult = useCallback((res: Awaited<ReturnType<typeof getHrDashboardStats>> | null, failed = false) => {
    if (!failed && res?.success && res.data) {
      setStats(res.data);
      setError(null);
    } else {
      setError(failed ? "Could not reach the server." : "Could not load HR statistics.");
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  const refresh = useCallback(() => {
    setRefreshing(true);
    getHrDashboardStats().then((r) => applyResult(r)).catch(() => applyResult(null, true));
  }, [applyResult]);

  useEffect(() => {
    let alive = true;
    getHrDashboardStats()
      .then((r) => { if (alive) applyResult(r); })
      .catch(() => { if (alive) applyResult(null, true); });
    return () => { alive = false; };
  }, [applyResult]);

  const statusData = useMemo(() => {
    if (!stats) return [];
    return [
      { name: "Active", value: stats.active },
      { name: "On leave", value: stats.onLeave },
      { name: "Exited", value: stats.exited },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const employmentData = useMemo(
    () => (stats?.byEmploymentType ?? []).map((r) => ({ name: EMPLOYMENT_TYPE_LABELS[r.type] ?? r.type, count: r.count })),
    [stats],
  );
  const genderData = useMemo(
    () => (stats?.byGender ?? []).map((r) => ({ name: GENDER_LABELS[r.gender] ?? r.gender, value: r.count })).filter((d) => d.value > 0),
    [stats],
  );

  return (
    <PageContainer title="HR Dashboard">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-body text-muted-foreground">Headcount, movement and the recruitment pipeline at a glance.</p>
          <Button variant="ghost" size="sm" onClick={refresh} disabled={loading || refreshing}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>

        {error && (
          <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
        )}

        {loading && !stats ? (
          <div className="py-16 text-center text-muted-foreground text-body">Loading HR statistics.</div>
        ) : stats ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <StatTile label="Total employees" value={stats.total} sub="On the books" />
              <StatTile label="Active" value={stats.active} sub="Currently working" />
              <StatTile label="On leave" value={stats.onLeave} sub="Away today" />
              <StatTile label="Joined this month" value={stats.joinedThisMonth} sub="New hires" />
              <StatTile label="Exits this month" value={stats.exitedThisMonth} sub="Separations" />
              <StatTile label="Pending onboarding" value={stats.pendingOnboarding} sub="Awaiting completion" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader><CardTitle>Department headcount</CardTitle></CardHeader>
                <CardContent>
                {stats.byDepartment.length === 0 ? (
                  <div className="h-[300px] flex items-center justify-center text-caption text-muted-foreground">No department data</div>
                ) : (
                  <ChartContainer config={{ count: { label: "Employees", color: "var(--chart-1)" } }} className="h-[300px] w-full">
                    <BarChart data={stats.byDepartment} layout="vertical" margin={{ left: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="department" type="category" width={110} tick={{ fontSize: 11 }} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} maxBarSize={48} />
                    </BarChart>
                  </ChartContainer>
                )}
              </CardContent></Card>

              <Card>
                <CardHeader><CardTitle>Employee status</CardTitle></CardHeader>
                <CardContent>
                {statusData.length === 0 ? (
                  <div className="h-[300px] flex items-center justify-center text-caption text-muted-foreground">No status data</div>
                ) : (
                  <ChartContainer
                    config={{
                      Active: { label: "Active", color: STATUS_COLORS[0] },
                      "On leave": { label: "On leave", color: STATUS_COLORS[1] },
                      Exited: { label: "Exited", color: STATUS_COLORS[2] },
                    }}
                    className="h-[300px] w-full"
                  >
                    <PieChart>
                      <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={90}>
                        {statusData.map((_, i) => <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />)}
                      </Pie>
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                    </PieChart>
                  </ChartContainer>
                )}
              </CardContent></Card>

              <Card>
                <CardHeader><CardTitle>Employment type</CardTitle></CardHeader>
                <CardContent>
                {employmentData.length === 0 ? (
                  <div className="h-[280px] flex items-center justify-center text-caption text-muted-foreground">No data</div>
                ) : (
                  <ChartContainer config={{ count: { label: "Employees", color: "var(--chart-2)" } }} className="h-[280px] w-full">
                    <BarChart data={employmentData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ChartContainer>
                )}
              </CardContent></Card>

              <Card>
                <CardHeader><CardTitle>Gender split</CardTitle></CardHeader>
                <CardContent>
                {genderData.length === 0 ? (
                  <div className="h-[280px] flex items-center justify-center text-caption text-muted-foreground">No data</div>
                ) : (
                  <ChartContainer
                    config={genderData.reduce((acc, d, i) => ({ ...acc, [d.name]: { label: d.name, color: CATEGORY_COLORS[i % CATEGORY_COLORS.length] } }), {})}
                    className="h-[280px] w-full"
                  >
                    <PieChart>
                      <Pie data={genderData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90}>
                        {genderData.map((_, i) => <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}
                      </Pie>
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                    </PieChart>
                  </ChartContainer>
                )}
              </CardContent></Card>
            </div>
          </>
        ) : null}
      </div>
    </PageContainer>
  );
}
