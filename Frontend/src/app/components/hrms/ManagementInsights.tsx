import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { hrmsApi, ManagementInsights, GraceWindow, DepartmentPerson, EmployeeInsightDetail, PerformanceRow, ScoreFormulaPart } from "../../services/hrmsApi";
import { ScoreBadge, ScoreBreakdown, FormulaNote } from "./ScoreParts";

const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const short = (v: number) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${v}`);
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
const TOOLTIP_STYLE = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 };

function Kpi({ label, value, hint, tone, onClick }: { label: string; value: string | number; hint?: string; tone?: "bad" | "good"; onClick?: () => void }) {
  return (
    <Card className={`border-border ${onClick ? "cursor-pointer hover:bg-muted/40 transition-colors" : ""}`} onClick={onClick}>
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground">{label}</div>
        <div className={`mt-2 text-5xl font-bold leading-none tabular ${tone === "bad" ? "text-amber-700 dark:text-amber-400" : tone === "good" ? "text-good" : "text-foreground"}`}>{value}</div>
        {hint && <div className="text-caption text-muted-foreground mt-3">{hint}</div>}
      </CardContent>
    </Card>
  );
}

function Section({ title, hint, children, action }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-section font-bold text-foreground">{title}</div>
            {hint && <div className="text-caption text-muted-foreground mt-0.5 max-w-2xl">{hint}</div>}
          </div>
          {action}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

const Empty = ({ cols, text }: { cols: number; text: string }) => (
  <TableRow><TableCell colSpan={cols} className="text-center text-muted-foreground py-6">{text}</TableCell></TableRow>
);

function GraceCard({ label, w }: { label: string; w: GraceWindow }) {
  return (
    <div className="rounded-field border border-border p-4">
      <div className="text-overline text-muted-foreground">{label}</div>
      <div className="mt-1 text-3xl font-bold tabular text-foreground">{inr(w.total)}</div>
      <div className="text-caption text-muted-foreground mt-2">
        {inr(w.policy)} late and short days with no deduction ({Math.round(w.lateMinutes / 60)} h late in total) + {inr(w.corrections)} from HR corrections
      </div>
    </div>
  );
}

type Reminder = { subject: string; message: string; toEmpno?: string; about?: string };

export default function ManagementInsightsPage() {
  const [data, setData] = useState<ManagementInsights | null>(null);
  const [failed, setFailed] = useState(false);
  const [dept, setDept] = useState<{ name: string; rows: DepartmentPerson[] | null } | null>(null);
  const [person, setPerson] = useState<EmployeeInsightDetail | null>(null);
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [recipients, setRecipients] = useState<{ empNo: string; name: string; role: string; department: string }[]>([]);
  const [issue, setIssue] = useState<{ id: string; subject: string } | null>(null);
  const [issueStatus, setIssueStatus] = useState<"IN_PROGRESS" | "RESOLVED">("IN_PROGRESS");
  const [issueNote, setIssueNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [scores, setScores] = useState<PerformanceRow[]>([]);
  const [formula, setFormula] = useState<ScoreFormulaPart[]>([]);

  const load = useCallback(() => {
    hrmsApi.getManagementInsights().then((r) => setData(r.data ?? null)).catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    load();
    hrmsApi.getPerformanceScores().then((r) => { setScores(r.data ?? []); setFormula(r.formula ?? []); }).catch(() => setScores([]));
    hrmsApi.listReminderRecipients().then((r) => setRecipients(r.data ?? [])).catch(() => setRecipients([]));
  }, [load]);

  function openDept(name: string) {
    setDept({ name, rows: null });
    hrmsApi.getDepartmentInsight(name).then((r) => setDept({ name, rows: r.data ?? [] })).catch(() => setDept({ name, rows: [] }));
  }
  function openPerson(empNo: string) {
    hrmsApi.getEmployeeInsight(empNo).then((r) => setPerson(r.data ?? null)).catch(() => notify.error("Could not load this person."));
  }
  async function sendReminder() {
    if (!reminder?.toEmpno || !reminder.message.trim()) return notify.error("Choose who to remind and write the message.");
    setBusy(true);
    try {
      const r = await hrmsApi.sendReminder({ toEmpno: reminder.toEmpno, subject: reminder.subject, message: reminder.message });
      notify.success(r.message || "Reminder sent.");
      setReminder(null);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send the reminder.");
    } finally {
      setBusy(false);
    }
  }
  async function saveIssue() {
    if (!issue) return;
    if (!issueNote.trim()) return notify.error("Add a note on what was done.");
    setBusy(true);
    try {
      const r = await hrmsApi.actOnIssue(issue.id, issueStatus, issueNote.trim());
      notify.success(r.message || "Issue updated.");
      setIssue(null);
      setIssueNote("");
      load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not update the issue.");
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <PageContainer title="Management Insights"><p className="text-body text-muted-foreground">The insights are available to senior management only.</p></PageContainer>;
  if (!data) return <PageContainer title="Management Insights"><p className="text-body text-muted-foreground">Loading...</p></PageContainer>;

  const g = data.grace;
  const w = data.waitingOnHr;
  const payChange = data.payroll?.previousGross ? Math.round(((data.payroll.gross - data.payroll.previousGross) / data.payroll.previousGross) * 1000) / 10 : null;
  const overdueIssues = data.openIssues.filter((i) => i.overdue).length;
  const remind = (subject: string, message: string, about?: string) => setReminder({ subject, message, about });

  return (
    <PageContainer title="Management Insights">
      <p className="text-body text-muted-foreground mb-6 max-w-2xl">
        As of {data.asOf}. Click any chart bar, row or card to see who is behind the number. Reminders go to HR or the department head as a notification.
      </p>

      {/* The numbers that ask for a decision */}
      <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4 mb-4">
        <Kpi label="Paid for grace this month" value={inr(g.thisMonth.total)} tone="bad" hint={`${inr(g.thisYear.total)} this year so far`} />
        <Kpi label="Repeat defaulters" value={data.defaulters.length} tone={data.defaulters.length ? "bad" : "good"} hint="Late 3+ times this month, 3+ deductions or 2+ corrections in 90 days" />
        <Kpi label="Open issues" value={data.openIssues.length} tone={overdueIssues ? "bad" : undefined} hint={overdueIssues ? `${overdueIssues} past their deadline` : "None past their deadline"} />
        <Kpi label="Documents complete" value={`${data.documents.percentComplete}%`} tone={data.documents.percentComplete < 100 ? "bad" : "good"} hint={`${data.documents.peopleComplete} of ${data.documents.peopleTotal} people have all ${data.documents.required.length} required documents`} />
      </div>
      <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4 mb-6">
        <Kpi label="People" value={data.headcount.total} hint={`${data.headcount.company} company payroll, ${data.headcount.contractWorkers} contract workers`} />
        <Kpi label="In today" value={data.attendanceToday.present} hint={`${data.attendanceToday.late} arrived late`} />
        <Kpi label={data.payroll ? `Payroll gross, ${monthLabel(data.payroll.month)}` : "Payroll"} value={data.payroll ? short(data.payroll.gross) : "-"} hint={data.payroll ? `Net ${inr(data.payroll.net)}${payChange !== null ? `, ${payChange >= 0 ? "+" : ""}${payChange}% on the month before` : ""}` : undefined} />
        <Kpi label="Corrections this month" value={data.corrections.length} hint={`${w.attendanceCorrections} waiting (${w.correctionsWithHr} with HR)`} />
      </div>

      <div className="space-y-6">
        <Section title="What grace has cost" hint="Pay given for time not worked: late arrivals and short days that carried no deduction, plus HR corrections valued at the half-day deduction they avoided (an estimate).">
          <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4 mb-6">
            <GraceCard label="This month" w={g.thisMonth} />
            <GraceCard label="This quarter" w={g.thisQuarter} />
            <GraceCard label="This year" w={g.thisYear} />
            <GraceCard label="Last 3 years" w={g.lastThreeYears} />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={g.byMonth.map((b) => ({ ...b, label: monthLabel(b.month) }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={short} tick={{ fontSize: 11 }} width={56} />
                <Tooltip formatter={(v: number) => inr(v)} contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="policy" name="Late and short days, no deduction" stackId="a" fill="var(--chart-1)" />
                <Bar dataKey="corrections" name="HR corrections" stackId="a" fill="var(--chart-3)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <div className="grid gap-6 @3xl:grid-cols-2">
          <Section title="Late rate by month" hint="Share of days company-payroll staff arrived late.">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.lateTrend.map((t) => ({ ...t, label: monthLabel(t.month) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis unit="%" tick={{ fontSize: 11 }} width={44} />
                  <Tooltip formatter={(v: number) => `${v}%`} contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="lateRate" name="Late rate" stroke="var(--chart-1)" strokeWidth={2} dot />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>
          <Section title="Payroll gross by month">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.payrollTrend.map((t) => ({ ...t, label: monthLabel(t.month) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={short} tick={{ fontSize: 11 }} width={56} />
                  <Tooltip formatter={(v: number) => inr(v)} contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="gross" name="Gross" fill="var(--chart-2)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </div>

        <Section title="Late rate by department this month" hint="Click a bar to see every person in that department.">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.attendanceThisMonth}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                <YAxis unit="%" tick={{ fontSize: 11 }} width={44} />
                <Tooltip formatter={(v: number) => `${v}%`} contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="lateRate" name="Late rate" cursor="pointer" onClick={(d: { department?: string }) => d?.department && openDept(d.department)}>
                  {data.attendanceThisMonth.map((r) => <Cell key={r.department} fill={r.lateRate >= 30 ? "var(--chart-4)" : "var(--chart-1)"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Repeat defaulters" hint="Late three or more times this month, three or more deductions in 90 days, or two or more corrections in 90 days. Click a name for the dates.">
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead><TableHead>Department</TableHead>
                  <TableHead className="text-right">Late this month</TableHead><TableHead className="text-right">Late in 90 days</TableHead>
                  <TableHead className="text-right">Deductions in 90 days</TableHead><TableHead className="text-right">Corrections in 90 days</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.defaulters.length === 0 && <Empty cols={7} text="Nobody is a repeat defaulter right now." />}
                {data.defaulters.map((d) => (
                  <TableRow key={d.empNo} className="bg-amber-500/5 hover:bg-amber-500/10 cursor-pointer" onClick={() => openPerson(d.empNo)}>
                    <TableCell className="font-medium text-foreground">{d.name}</TableCell>
                    <TableCell className="text-muted-foreground">{d.department}</TableCell>
                    <TableCell className="text-right tabular">{d.lateMonth}</TableCell>
                    <TableCell className="text-right tabular">{d.late90}</TableCell>
                    <TableCell className="text-right tabular">{d.penalised90}</TableCell>
                    <TableCell className="text-right tabular">{d.corrections90}</TableCell>
                    <TableCell className="text-right">
                      <Button write size="xs" variant="outline" onClick={(e) => { e.stopPropagation(); remind(`${d.name} keeps arriving late`, `${d.name} (${d.department}) was late ${d.lateMonth} times this month and has ${d.corrections90} corrections in 90 days. Please speak to them and tell me what was done.`); }}>Remind</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section title="Corrections and grace this month" hint="Every attendance correction: who asked, why, and what HR decided.">
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Person</TableHead><TableHead>Day</TableHead><TableHead>Raised by</TableHead><TableHead>Reason</TableHead><TableHead>Status</TableHead><TableHead>Decided by</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {data.corrections.length === 0 && <Empty cols={6} text="No corrections this month." />}
                {data.corrections.map((c) => (
                  <TableRow key={c.id} className="cursor-pointer hover:bg-muted" onClick={() => openPerson(c.empNo)}>
                    <TableCell className="font-medium text-foreground">{c.name}<div className="text-caption text-muted-foreground">{c.department}</div></TableCell>
                    <TableCell className="tabular text-muted-foreground">{c.date}</TableCell>
                    <TableCell className="text-muted-foreground">{c.raisedBy}</TableCell>
                    <TableCell className="text-muted-foreground max-w-xs">{c.reason}{c.hrRemark ? <div className="text-caption">HR: {c.hrRemark}</div> : null}</TableCell>
                    <TableCell><Badge variant={c.status === "APPROVED" ? "success" : c.status === "REJECTED" ? "secondary" : "warning"}>{c.status === "FORWARDED" ? "With HR" : c.status === "PENDING" ? "With head" : c.status === "APPROVED" ? "Approved" : "Rejected"}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">{c.decidedBy ?? "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section title="Open issues" hint="Issues employees have raised that are not yet resolved. Take action here, or remind whoever owns it.">
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Issue</TableHead><TableHead>Raised by</TableHead><TableHead>Category</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Age</TableHead><TableHead /></TableRow>
              </TableHeader>
              <TableBody>
                {data.openIssues.length === 0 && <Empty cols={6} text="No open issues." />}
                {data.openIssues.map((i) => (
                  <TableRow key={i.id} className={i.overdue ? "bg-amber-500/5" : ""}>
                    <TableCell className="font-medium text-foreground max-w-xs">{i.subject}</TableCell>
                    <TableCell className="text-muted-foreground">{i.raisedBy}<div className="text-caption">{i.department}</div></TableCell>
                    <TableCell className="text-muted-foreground">{i.category}</TableCell>
                    <TableCell><Badge variant={i.overdue ? "warning" : "secondary"}>{i.overdue ? "Overdue" : i.status.replace("_", " ")}</Badge></TableCell>
                    <TableCell className="text-right tabular">{i.ageDays} d</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button write size="xs" variant="outline" onClick={() => remind(`Open issue: ${i.subject}`, `The issue "${i.subject}" raised by ${i.raisedBy} is ${i.ageDays} days old${i.overdue ? " and past its deadline" : ""}. Please resolve it and update me.`)}>Remind</Button>
                        <Button write size="xs" onClick={() => { setIssue({ id: i.id, subject: i.subject }); setIssueStatus("IN_PROGRESS"); setIssueNote(""); }} className="text-white">Take action</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>

        <div className="grid gap-6 @3xl:grid-cols-2">
          <Section title="Recruitment progress" hint={`${data.recruitment.openRoles} open role(s). Candidates by stage:`}>
            <div className="h-48 mb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.recruitment.funnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="stage" tick={{ fontSize: 11 }} width={80} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Candidates" fill="var(--chart-2)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Table>
              <TableHeader><TableRow><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Candidates</TableHead><TableHead className="text-right">Days open</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {data.recruitment.roles.length === 0 && <Empty cols={5} text="No open roles." />}
                {data.recruitment.roles.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-foreground">{r.title}<div className="text-caption text-muted-foreground">{r.department}</div></TableCell>
                    <TableCell className="text-muted-foreground">{r.status}</TableCell>
                    <TableCell className="text-right tabular">{r.candidates}</TableCell>
                    <TableCell className="text-right tabular">{r.daysOpen}</TableCell>
                    <TableCell className="text-right"><Button write size="xs" variant="outline" onClick={() => remind(`Role: ${r.title}`, `The role "${r.title}" has been open ${r.daysOpen} days with ${r.candidates} candidate(s). What is blocking it?`)}>Remind</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {data.recruitment.stalled.length > 0 && (
              <div className="mt-4 text-caption text-muted-foreground">
                Stalled (no movement for 2+ weeks): {data.recruitment.stalled.map((s) => `${s.name} (${s.stage}, ${s.idleDays} d)`).join(", ")}
              </div>
            )}
          </Section>

          <Section title="Documents and pending paperwork" hint={`Required on file: ${data.documents.required.join(", ")}.`}>
            <Table>
              <TableHeader><TableRow><TableHead>Person</TableHead><TableHead>Missing</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {data.documents.missing.length === 0 && <Empty cols={3} text="Everyone has all required documents." />}
                {data.documents.missing.slice(0, 12).map((m) => (
                  <TableRow key={m.empNo}>
                    <TableCell className="font-medium text-foreground">{m.name}<div className="text-caption text-muted-foreground">{m.department}</div></TableCell>
                    <TableCell className="text-muted-foreground">{m.missing.join(", ")}</TableCell>
                    <TableCell className="text-right"><Button write size="xs" variant="outline" onClick={() => remind(`Documents missing: ${m.name}`, `${m.name} (${m.department}) has not submitted: ${m.missing.join(", ")}. Please collect these.`)}>Remind</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {data.documents.missing.length > 12 && <div className="text-caption text-muted-foreground mt-2">and {data.documents.missing.length - 12} more.</div>}
            <div className="text-overline text-muted-foreground mt-5 mb-2">Onboarding forms waiting for HR</div>
            <Table>
              <TableBody>
                {data.documents.onboardingPending.length === 0 && <Empty cols={3} text="No onboarding forms waiting." />}
                {data.documents.onboardingPending.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="text-foreground">{o.name}<div className="text-caption text-muted-foreground">{o.department}</div></TableCell>
                    <TableCell className="text-right tabular text-muted-foreground">{o.waitingDays} d</TableCell>
                    <TableCell className="text-right"><Button write size="xs" variant="outline" onClick={() => remind(`Onboarding: ${o.name}`, `The onboarding form from ${o.name} has been waiting ${o.waitingDays} days. Please review it.`)}>Remind</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </div>

        <Section title="Performance" hint={`Monthly reviews written by department heads (four ratings out of 5). ${data.performance.reviewed} of ${data.performance.eligible} people reviewed for ${monthLabel(data.performance.period)}. The computed score below is separate and advisory.`}>
          <div className="grid gap-6 @3xl:grid-cols-2">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.performance.trend.map((t) => ({ ...t, label: monthLabel(t.month) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 5]} tick={{ fontSize: 11 }} width={30} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="average" name="Average rating" stroke="var(--chart-3)" strokeWidth={2} dot connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <Table>
              <TableHeader><TableRow><TableHead>Department</TableHead><TableHead className="text-right">Average</TableHead><TableHead className="text-right">Reviews</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.performance.byDepartment.length === 0 && <Empty cols={3} text="No reviews yet this month. Department heads add them under Team Reviews." />}
                {data.performance.byDepartment.map((d) => (
                  <TableRow key={d.department} className="cursor-pointer hover:bg-muted" onClick={() => openDept(d.department)}>
                    <TableCell className="text-foreground">{d.department}</TableCell>
                    <TableCell className="text-right tabular">{d.average ?? "-"}</TableCell>
                    <TableCell className="text-right tabular">{d.reviews}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section title="Performance scores" hint="Worked out from attendance, punctuality, full days and the department head's review. Lowest first. Click a person to see every part of their score.">
          {formula.length > 0 && <div className="mb-4"><FormulaNote formula={formula} /></div>}
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Department</TableHead><TableHead>Score</TableHead><TableHead className="text-right">Attendance</TableHead><TableHead className="text-right">Punctuality</TableHead><TableHead className="text-right">Full days</TableHead><TableHead className="text-right">Review</TableHead></TableRow></TableHeader>
              <TableBody>
                {scores.length === 0 && <Empty cols={7} text="No scores yet this month." />}
                {scores.map((s) => (
                  <TableRow key={s.empNo} className="cursor-pointer hover:bg-muted" onClick={() => openPerson(s.empNo)}>
                    <TableCell className="font-medium text-foreground">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.department}</TableCell>
                    <TableCell><ScoreBadge row={s} /></TableCell>
                    <TableCell className="text-right tabular">{s.components.attendance ?? "-"}</TableCell>
                    <TableCell className="text-right tabular">{s.components.punctuality ?? "-"}</TableCell>
                    <TableCell className="text-right tabular">{s.components.fullDays ?? "-"}</TableCell>
                    <TableCell className="text-right tabular">{s.components.review ?? "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section title="Contractors this month" hint="Man-days present and overtime, billed at each contractor's rates.">
          <Table>
            <TableHeader><TableRow><TableHead>Contractor</TableHead><TableHead className="text-right">Workers</TableHead><TableHead className="text-right">Man-days</TableHead><TableHead className="text-right">OT hours</TableHead><TableHead className="text-right">Billed so far</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.contractors.map((c) => (
                <TableRow key={c.name}>
                  <TableCell className="font-medium text-foreground">{c.name}</TableCell>
                  <TableCell className="text-right tabular">{c.workers}</TableCell>
                  <TableCell className="text-right tabular">{c.manDays}</TableCell>
                  <TableCell className="text-right tabular">{c.otHours}</TableCell>
                  <TableCell className="text-right tabular">{inr(c.billed)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <PolicyChangesSection />
      </div>

      {/* Drill-down: a department */}
      <Dialog open={!!dept} onOpenChange={(o) => !o && setDept(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dept?.name}: this month, person by person</DialogTitle></DialogHeader>
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead className="text-right">Present</TableHead><TableHead className="text-right">Late</TableHead><TableHead className="text-right">Deductions</TableHead><TableHead className="text-right">Corrections</TableHead><TableHead className="text-right">Avg hours</TableHead></TableRow></TableHeader>
            <TableBody>
              {dept?.rows === null && <Empty cols={6} text="Loading..." />}
              {dept?.rows?.map((p) => (
                <TableRow key={p.empNo} className="cursor-pointer hover:bg-muted" onClick={() => openPerson(p.empNo)}>
                  <TableCell className="text-foreground">{p.name}<div className="text-caption text-muted-foreground">{p.designation}</div></TableCell>
                  <TableCell className="text-right tabular">{p.daysPresent}</TableCell>
                  <TableCell className={`text-right tabular ${p.lateDays >= 3 ? "text-amber-700 dark:text-amber-400 font-semibold" : ""}`}>{p.lateDays}</TableCell>
                  <TableCell className="text-right tabular">{p.deductionDays}</TableCell>
                  <TableCell className="text-right tabular">{p.corrections}</TableCell>
                  <TableCell className="text-right tabular">{p.avgHours ?? "-"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>

      {/* Drill-down: one person */}
      <Dialog open={!!person} onOpenChange={(o) => !o && setPerson(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{person?.employee.name} <span className="text-caption text-muted-foreground">{person?.employee.designation}, {person?.employee.department}</span></DialogTitle></DialogHeader>
          <div className="space-y-5 max-h-[70vh] overflow-y-auto">
            {person?.score && person.score.score !== null && (
              <div className="rounded-field border border-border p-3">
                <div className="flex items-center justify-between mb-2"><span className="text-overline text-muted-foreground">Performance score this month</span><ScoreBadge row={person.score} /></div>
                <ScoreBreakdown row={person.score} formula={formula} />
              </div>
            )}
            <div>
              <div className="text-overline text-muted-foreground mb-2">Late days and deductions, last 90 days</div>
              {person?.lateDays.length === 0 ? <div className="text-caption text-muted-foreground">None.</div> : (
                <div className="flex flex-wrap gap-2">
                  {person?.lateDays.map((l) => <Badge key={l.date} variant={l.deduction === "NONE" ? "secondary" : "warning"}>{l.date}{l.punchIn ? ` in ${l.punchIn}` : ""}{l.deduction !== "NONE" ? `, ${l.deduction.replace("_", " ").toLowerCase()}` : ""}</Badge>)}
                </div>
              )}
            </div>
            <div>
              <div className="text-overline text-muted-foreground mb-2">Corrections, last 90 days</div>
              {person?.corrections.length === 0 ? <div className="text-caption text-muted-foreground">None.</div> : person?.corrections.map((c, i) => (
                <div key={i} className="text-body py-1 border-b border-border last:border-0"><span className="tabular text-muted-foreground">{c.date}</span> {c.status.toLowerCase()}: {c.reason}{c.hrRemark ? ` (HR: ${c.hrRemark})` : ""}</div>
              ))}
            </div>
            <div>
              <div className="text-overline text-muted-foreground mb-2">Department head reviews</div>
              {person?.reviews.length === 0 ? <div className="text-caption text-muted-foreground">No reviews yet.</div> : person?.reviews.map((r) => (
                <div key={r.period} className="text-body py-1 border-b border-border last:border-0">
                  <span className="tabular text-muted-foreground">{monthLabel(r.period)}</span> quality {r.quality}, ownership {r.ownership}, teamwork {r.teamwork}, initiative {r.initiative}{r.comment ? `: ${r.comment}` : ""}
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button write variant="outline" onClick={() => person && remind(`${person.employee.name}`, `Please look at ${person.employee.name}'s attendance and conduct and tell me what you will do.`)}>Send a reminder about this person</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reminder */}
      <Dialog open={!!reminder} onOpenChange={(o) => !o && setReminder(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Send a reminder</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-caption mb-1 block">To</Label>
              <Select value={reminder?.toEmpno} onValueChange={(v) => setReminder((r) => (r ? { ...r, toEmpno: v } : r))}>
                <SelectTrigger><SelectValue placeholder="Choose HR or a department head" /></SelectTrigger>
                <SelectContent>
                  {recipients.map((p) => <SelectItem key={p.empNo} value={p.empNo}>{p.name} ({p.role}{p.role === "Department head" ? `, ${p.department}` : ""})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-caption mb-1 block">Subject</Label>
              <Input value={reminder?.subject ?? ""} onChange={(e) => setReminder((r) => (r ? { ...r, subject: e.target.value } : r))} />
            </div>
            <div>
              <Label className="text-caption mb-1 block">Message</Label>
              <textarea className="w-full min-h-24 rounded-field border border-border bg-input-background p-2 text-body" value={reminder?.message ?? ""} onChange={(e) => setReminder((r) => (r ? { ...r, message: e.target.value } : r))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReminder(null)}>Cancel</Button>
            <Button write disabled={busy} onClick={sendReminder} className="text-white">Send reminder</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Act on an issue */}
      <Dialog open={!!issue} onOpenChange={(o) => !o && setIssue(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Take action: {issue?.subject}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-caption mb-1 block">Mark as</Label>
              <Select value={issueStatus} onValueChange={(v) => setIssueStatus(v as "IN_PROGRESS" | "RESOLVED")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN_PROGRESS">In progress</SelectItem>
                  <SelectItem value="RESOLVED">Resolved</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-caption mb-1 block">What was done (the employee sees this)</Label>
              <textarea className="w-full min-h-24 rounded-field border border-border bg-input-background p-2 text-body" value={issueNote} onChange={(e) => setIssueNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIssue(null)}>Cancel</Button>
            <Button write disabled={busy} onClick={saveIssue} className="text-white">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

/** Every change to the Policy Configuration, who made it and when. Only senior management can see this. */
function PolicyChangesSection() {
  const [batches, setBatches] = useState<{ batchId: string; changedAt: string; changedBy: string | null; changes: { key: string; label: string | null; previous: unknown; next: unknown }[] }[]>([]);
  useEffect(() => { hrmsApi.getPolicyChanges().then((r) => setBatches(r.batches ?? [])).catch(() => setBatches([])); }, []);
  const show = (v: unknown) => (v === true ? "On" : v === false ? "Off" : Array.isArray(v) ? v.join(", ") : v === null || v === undefined ? "-" : String(v));
  return (
    <Section title="Policy changes" hint="Every change HR makes to the Policy Configuration is recorded here. Only senior management can see this page section; HR and others are not told.">
      {batches.length === 0 ? (
        <div className="text-body text-muted-foreground py-4">No policy has been changed yet.</div>
      ) : (
        <div className="space-y-4">
          {batches.map((b) => (
            <div key={b.batchId} className="rounded-field border border-border p-3">
              <div className="text-caption text-muted-foreground mb-2">
                {new Date(b.changedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {b.changedBy ?? "HR"}
              </div>
              <div className="space-y-1">
                {b.changes.map((c) => (
                  <div key={c.key} className="flex flex-wrap items-baseline gap-2 text-body">
                    <span className="font-medium text-foreground">{c.label ?? c.key}</span>
                    <span className="text-muted-foreground">{show(c.previous)} → <span className="text-foreground font-medium">{show(c.next)}</span></span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
