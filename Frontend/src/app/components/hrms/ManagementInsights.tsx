import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { hrmsApi, ManagementInsights } from "../../services/hrmsApi";

const inr = (v: number) => `₹${v.toLocaleString("en-IN")}`;

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground">{label}</div>
        <div className="text-title font-bold text-foreground tabular mt-1">{value}</div>
        {hint && <div className="text-caption text-muted-foreground mt-1">{hint}</div>}
      </CardContent>
    </Card>
  );
}

/** A read-only picture of the company for decision makers: people, attendance, payroll cost, what HR has waiting. */
export default function ManagementInsightsPage() {
  const [data, setData] = useState<ManagementInsights | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    hrmsApi.getManagementInsights().then((r) => setData(r.data ?? null)).catch(() => setFailed(true));
  }, []);

  if (failed) {
    return (
      <PageContainer title="Management Insights">
        <p className="text-body text-muted-foreground">The insights are not available to your login.</p>
      </PageContainer>
    );
  }
  if (!data) {
    return <PageContainer title="Management Insights"><p className="text-body text-muted-foreground">Loading...</p></PageContainer>;
  }

  const w = data.waitingOnHr;
  const change = data.payroll?.previousGross
    ? Math.round(((data.payroll.gross - data.payroll.previousGross) / data.payroll.previousGross) * 1000) / 10
    : null;

  return (
    <PageContainer title="Management Insights">
      <p className="text-body text-muted-foreground mb-6 max-w-2xl">
        A read-only view of the company as of {data.asOf}. It updates as HR works.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <Stat label="People" value={data.headcount.total} hint={`${data.headcount.company} on company payroll, ${data.headcount.contractWorkers} contract workers`} />
        <Stat label="In today" value={data.attendanceToday.present} hint={`${data.attendanceToday.late} arrived late`} />
        <Stat
          label={data.payroll ? `Payroll gross, ${data.payroll.month}` : "Payroll"}
          value={data.payroll ? inr(data.payroll.gross) : "-"}
          hint={data.payroll ? `Net ${inr(data.payroll.net)} for ${data.payroll.people} people${change !== null ? `, ${change >= 0 ? "+" : ""}${change}% on the month before` : ""}` : "No payslips yet"}
        />
        <Stat label="Waiting on HR" value={w.leaveRequests + w.attendanceCorrections + w.onboardingForms} hint={`${w.leaveRequests} leave, ${w.attendanceCorrections} attendance corrections, ${w.onboardingForms} onboarding forms`} />
      </div>

      <Card className="border-border mb-6">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-3">Attendance this month, company payroll staff</div>
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead className="text-right">Days present</TableHead>
                  <TableHead className="text-right">Late days</TableHead>
                  <TableHead className="text-right">Late rate</TableHead>
                  <TableHead className="text-right">Days with a deduction</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.attendanceThisMonth.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No attendance recorded this month yet.</TableCell></TableRow>
                )}
                {data.attendanceThisMonth.map((r) => (
                  <TableRow key={r.department}>
                    <TableCell className="font-medium text-foreground">{r.department}</TableCell>
                    <TableCell className="text-right tabular">{r.presentDays}</TableCell>
                    <TableCell className="text-right tabular">{r.lateDays}</TableCell>
                    <TableCell className="text-right tabular">{r.lateRate}%</TableCell>
                    <TableCell className="text-right tabular">{r.penalisedDays}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-overline text-muted-foreground mb-3">People by department</div>
            <Table>
              <TableBody>
                {data.headcount.byDepartment.map((r) => (
                  <TableRow key={r.department}>
                    <TableCell className="text-foreground">{r.department}</TableCell>
                    <TableCell className="text-right tabular">{r.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3">What HR has open</div>
              <Table>
                <TableBody>
                  <TableRow><TableCell>Leave requests</TableCell><TableCell className="text-right tabular">{w.leaveRequests}</TableCell></TableRow>
                  <TableRow><TableCell>Attendance corrections</TableCell><TableCell className="text-right tabular">{w.attendanceCorrections} ({w.correctionsWithHr} with HR)</TableCell></TableRow>
                  <TableRow><TableCell>Onboarding forms</TableCell><TableCell className="text-right tabular">{w.onboardingForms}</TableCell></TableRow>
                  <TableRow><TableCell>Recruitment roles</TableCell><TableCell className="text-right tabular">{w.recruitmentRoles}</TableCell></TableRow>
                  <TableRow><TableCell>Exit cases</TableCell><TableCell className="text-right tabular">{w.exitCases}</TableCell></TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3">Contractors</div>
              <Table>
                <TableBody>
                  {data.contractors.map((c) => (
                    <TableRow key={c.name}><TableCell>{c.name}</TableCell><TableCell className="text-right tabular">{c.workers} workers</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
