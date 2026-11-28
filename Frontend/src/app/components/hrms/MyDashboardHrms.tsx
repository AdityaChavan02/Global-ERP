import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, LineChart, Line } from "recharts";
import PageContainer from "../shell/PageContainer";
import MyScoreCard from "./MyScoreCard";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "../ui/chart";
import { getCurrentUser } from "../../utils/auth";
import { hrmsApi, AttendanceRecord, AttendanceSummary, LeaveBalance, Grievance, PolicyDocumentWithStatus } from "../../services/hrmsApi";
import { payslipApi, Payslip } from "../../services/payslipApi";

/**
 * My HR Dashboard: only this person's own numbers, read from their own records each time the page opens.
 * Nothing on this page is an example: a card with nothing behind it says so instead of showing a made-up figure.
 */

const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const inr = (n: number) => `INR ${Math.round(n).toLocaleString("en-IN")}`;

function Stat({ label, value, sub, to }: { label: string; value: string; sub?: string; to?: string }) {
  const body = (
    <Card className={to ? "hover:border-primary/50 transition-colors h-full" : "h-full"}>
      <CardHeader className="pb-2"><CardTitle className="text-body font-medium text-muted-foreground max-md:flex max-md:min-h-10 max-md:items-start">{label}</CardTitle></CardHeader>
      <CardContent>
        <div className="text-display font-bold tabular">{value}</div>
        {sub && <p className="text-caption text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

export default function MyDashboardHrms() {
  const user = getCurrentUser();
  const [records, setRecords] = useState<AttendanceRecord[] | null>(null);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [balances, setBalances] = useState<LeaveBalance[] | null>(null);
  const [issues, setIssues] = useState<Grievance[] | null>(null);
  const [policies, setPolicies] = useState<PolicyDocumentWithStatus[] | null>(null);
  const [payslips, setPayslips] = useState<Payslip[] | null>(null);

  useEffect(() => {
    const month = monthKey();
    hrmsApi.listMyAttendance(month).then((r) => setRecords(r.data ?? [])).catch(() => setRecords([]));
    hrmsApi.getMyAttendanceSummary(month).then((r) => setSummary(r.data ?? null)).catch(() => setSummary(null));
    hrmsApi.getMyLeaveBalances().then((r) => setBalances(r.data ?? [])).catch(() => setBalances([]));
    hrmsApi.listMyGrievances().then((r) => setIssues(r.data ?? [])).catch(() => setIssues([]));
    hrmsApi.getMyPolicyStatus().then((r) => setPolicies(r.data ?? [])).catch(() => setPolicies([]));
    if (user?.employee_id) payslipApi.listMine(user.employee_id).then((r) => setPayslips(r.data ?? [])).catch(() => setPayslips([]));
    else setPayslips([]);
  }, [user?.employee_id]);

  const present = useMemo(() => (records ?? []).filter((r) => r.punchIn).length, [records]);
  const late = useMemo(() => (records ?? []).filter((r) => r.isLate).length, [records]);
  const hoursByDay = useMemo(
    () => (records ?? []).filter((r) => r.hoursWorked != null).slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(-15).map((r) => ({ day: new Date(r.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), hours: Math.round((r.hoursWorked as number) * 10) / 10 })),
    [records],
  );

  // Earned leave is the only kind: accrued plus carried forward, less what is used or waiting for a decision.
  const earned = (balances ?? []).filter((b) => b.leaveType === "CL");
  const available = earned.reduce((t, b) => t + b.accrued + b.carriedForward - b.used - b.pending, 0);
  const waiting = earned.reduce((t, b) => t + b.pending, 0);
  const used = earned.reduce((t, b) => t + b.used, 0);

  const openIssues = (issues ?? []).filter((g) => ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(g.status)).length;
  const pendingPolicies = (policies ?? []).filter((p) => !p.acknowledged).length;

  const payTrend = useMemo(
    () => (payslips ?? []).slice().sort((a, b) => a.payYear * 100 + a.payMonth - (b.payYear * 100 + b.payMonth)).slice(-6)
      .map((p) => ({ month: `${MONTHS[p.payMonth - 1]} ${String(p.payYear).slice(2)}`, gross: Math.round(p.grossEarnings), net: Math.round(p.netPayable) })),
    [payslips],
  );
  const latest = payTrend.length ? payTrend[payTrend.length - 1] : null;

  const loading = records === null || balances === null || issues === null || policies === null;

  return (
    <PageContainer title="My HR Dashboard">
      <MyScoreCard />
      <div className="grid grid-cols-2 @3xl:grid-cols-4 gap-2 md:gap-6 mb-4 md:mb-8">
        <Stat label="Attendance this month" value={loading ? "..." : `${present} day${present === 1 ? "" : "s"}`}
          sub={loading ? undefined : `${late} late${summary ? ` · ${summary.halfDayPenalties} half-day cut${summary.halfDayPenalties === 1 ? "" : "s"}` : ""}`} to="/hrms/my-attendance" />
        <Stat label="Earned leave" value={loading ? "..." : `${Math.round(available * 100) / 100} day${available === 1 ? "" : "s"}`}
          sub={loading ? undefined : `${used} taken${waiting ? ` · ${waiting} waiting for approval` : ""}`} to="/hrms/my-leave" />
        <Stat label="Open issues" value={loading ? "..." : String(openIssues)} sub={openIssues ? "waiting for an answer" : "nothing open"} to="/hrms/my-grievance" />
        <Stat label="Policies" value={loading ? "..." : pendingPolicies ? `${pendingPolicies} to read` : "All read"}
          sub={policies ? `${policies.length - pendingPolicies} of ${policies.length} acknowledged` : undefined} to="/hrms/my-company-policies" />
      </div>

      <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Hours worked this month</CardTitle></CardHeader>
          <CardContent>
            {hoursByDay.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-caption text-muted-foreground">No attendance recorded yet this month.</div>
            ) : (
              <ChartContainer className="h-[260px] w-full" config={{ hours: { label: "Hours", color: "var(--chart-2)" } }}>
                <BarChart data={hoursByDay} margin={{ left: 0, right: 4, top: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={12} />
                  <YAxis width={24} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />

                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="hours" fill="var(--color-hours)" name="Hours worked" maxBarSize={32} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>My pay, last {payTrend.length || 6} months</CardTitle>
          </CardHeader>
          <CardContent>
            {payTrend.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-caption text-muted-foreground">No payslips yet.</div>
            ) : (
              <>
                {latest && <div className="text-caption text-muted-foreground mb-2">Latest ({latest.month}): net {inr(latest.net)}</div>}
                <ChartContainer className="h-[230px] w-full" config={{ gross: { label: "Gross", color: "var(--chart-3)" }, net: { label: "Net", color: "var(--chart-5)" } }}>
                  <LineChart data={payTrend} margin={{ left: 0, right: 8, top: 6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} padding={{ left: 8, right: 8 }} />
                    <YAxis width={34} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />

                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Line type="monotone" dataKey="gross" stroke="var(--color-gross)" name="Gross" />
                    <Line type="monotone" dataKey="net" stroke="var(--color-net)" name="Net" />
                  </LineChart>
                </ChartContainer>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
