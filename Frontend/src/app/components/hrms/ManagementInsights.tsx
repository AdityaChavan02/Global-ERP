import { formatDisplayDate } from "../../utils/dateFormat";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useSearchParams } from "react-router";
import { Bars, Trend, Panel, Insight, Stat, PageSkeleton, inr, short, monthLabel, type Tone } from "../charts/kit";
import { PayrollView, CorrectionsView, DocumentsView, RecruitmentView, PerformanceView, ScoresView, ContractorsView, PolicyView, IssuesInsight, DefaultersInsight } from "./ManagementInsightViews";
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
import { hrmsApi, ManagementInsights, ManagementDeep, GraceWindow, DepartmentPerson, EmployeeInsightDetail, PerformanceRow, ScoreFormulaPart } from "../../services/hrmsApi";
import { ScoreBadge, ScoreBreakdown, FormulaNote } from "./ScoreParts";


function Kpi({ label, value, format, hint, tone, onClick, delay }: { label: string; value: number; format?: (x: number) => string; hint?: string; tone?: Tone; onClick?: () => void; delay?: number }) {
  const inner = <Stat label={label} value={value} format={format} hint={hint} tone={tone} delay={delay} />;
  return onClick ? <button type="button" onClick={onClick} className="block rounded-2xl text-left transition-transform hover:-translate-y-0.5 active:scale-[0.99]">{inner}</button> : inner;
}

function Section({ title, children, action }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="text-section font-bold text-foreground">{title}</div>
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
      <div className="mt-1 text-display font-bold tabular text-foreground">{inr(w.total)}</div>
      <div className="text-caption text-muted-foreground mt-2">
        {inr(w.policy)} late and short days with no deduction ({Math.round(w.lateMinutes / 60)} h late in total) + {inr(w.corrections)} from HR corrections
      </div>
    </div>
  );
}

type Reminder = { subject: string; message: string; toEmpno?: string; about?: string };

/** A topic on the overview: its name and the one number that says whether to open it. */
function Topic({ title, value, hint, bad, onClick }: { title: string; value: string | number; hint?: string; bad?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="viz-in group relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-border bg-card px-4 py-3.5 text-left shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: bad ? "linear-gradient(#f59e0b,#fbbf24)" : "linear-gradient(#4338ca,#818cf8)" }} />
      <span className="min-w-0 pl-1"><span className="block text-label font-semibold text-foreground">{title}</span>{hint && <span className="block text-caption text-muted-foreground">{hint}</span>}</span>
      <span className={`shrink-0 text-section font-bold tabular ${bad ? "text-amber-700 dark:text-amber-400" : "text-foreground"}`}>{value} <span className="text-muted-foreground transition-transform group-hover:translate-x-0.5">›</span></span>
    </button>
  );
}

export default function ManagementInsightsPage() {
  // Which topic is open; kept in the address so Back returns to the overview.
  const [params, setParams] = useSearchParams();
  const view = params.get("view") ?? "";
  // Opening or closing a card replaces the history entry, so Back leaves the page instead of stepping through every card opened.
  // The overview's scroll position is kept and put back when a card is closed.
  const savedScroll = useRef<{ el: Element | Window; top: number } | null>(null);
  const open = (v: string) => {
    if (v) {
      let el: Element | null = document.querySelector("main");
      for (let n: HTMLElement | null = document.querySelector("main"); n; n = n.parentElement) {
        if (n.scrollHeight > n.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) { el = n; break; }
      }
      savedScroll.current = el && el !== document.body ? { el, top: el.scrollTop } : { el: window, top: window.scrollY };
    }
    setParams(v ? { view: v } : {}, { replace: true });
  };
  useEffect(() => {
    if (view || !savedScroll.current) return;
    const s = savedScroll.current;
    savedScroll.current = null;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (s.el instanceof Window) s.el.scrollTo(0, s.top); else s.el.scrollTop = s.top; }));
  }, [view]);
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
  const [deep, setDeep] = useState<ManagementDeep | null>(null);
  const [scores, setScores] = useState<PerformanceRow[]>([]);
  const [formula, setFormula] = useState<ScoreFormulaPart[]>([]);

  const load = useCallback(() => {
    hrmsApi.getManagementInsights().then((r) => setData(r.data ?? null)).catch(() => setFailed(true));
    hrmsApi.getManagementDeep().then((r) => setDeep(r.data ?? null)).catch(() => setDeep(null));
  }, []);
  useEffect(() => {
    load();
    hrmsApi.getPerformanceScores().then((r) => { setScores(r.data ?? []); setFormula(r.formula ?? []); }).catch(() => setScores([]));
    hrmsApi.listReminderRecipients().then((r) => setRecipients(r.data ?? [])).catch(() => setRecipients([]));
  }, [load]);
  useLiveRefresh(() => {
    load();
    hrmsApi.getPerformanceScores().then((r) => { setScores(r.data ?? []); setFormula(r.formula ?? []); }).catch(() => setScores([]));
    hrmsApi.listReminderRecipients().then((r) => setRecipients(r.data ?? [])).catch(() => setRecipients([]));
  });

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
      notify.error(e instanceof Error ? e.message : "We couldn't send the reminder just now. Please try again.");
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
      notify.error(e instanceof Error ? e.message : "We couldn't update the issue just now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <PageContainer title="Management Insights"><p className="text-body text-muted-foreground">The insights are available to senior management only.</p></PageContainer>;
  if (!data) return <PageContainer title="Management Insights"><PageSkeleton /></PageContainer>;

  const g = data.grace;
  const w = data.waitingOnHr;
  const overdueIssues = data.openIssues.filter((i) => i.overdue).length;
  const remind = (subject: string, message: string, about?: string) => setReminder({ subject, message, about });

  return (
    <PageContainer title="Management Insights">
      {view ? (
        <Button variant="ghost" size="sm" className="mb-3" onClick={() => open("")}>‹ Overview</Button>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4 mb-4">
            <Kpi label="In today" value={data.attendanceToday.present} hint={`of ${data.headcount.total}, ${data.attendanceToday.late} late`} tone="teal" />
            <Kpi label="Repeat defaulters" value={data.defaulters.length} tone={data.defaulters.length ? "amber" : "green"} hint={data.defaulters.length ? "keep arriving late" : "none right now"} onClick={() => open("defaulters")} delay={60} />
            <Kpi label="Open issues" value={data.openIssues.length} tone={overdueIssues ? "rose" : "indigo"} hint={overdueIssues ? `${overdueIssues} past deadline` : "none overdue"} onClick={() => open("issues")} delay={120} />
            <Kpi label="Paid for grace" value={g.thisMonth.total} format={short} tone="amber" hint="this month" onClick={() => open("grace")} delay={180} />
          </div>
          <div className="mb-4 space-y-3">
            {overdueIssues > 0 && <Insight kind="urgent" title={`${overdueIssues} employee issue${overdueIssues === 1 ? " is" : "s are"} past the deadline`} action={<Button size="xs" onClick={() => open("issues")} className="text-white">Open issues</Button>}>People are waiting for a reply. This is the first thing to clear.</Insight>}
            {w.correctionsWithHr > 0 && <Insight kind="warn" title={`${w.correctionsWithHr} attendance correction${w.correctionsWithHr === 1 ? " is" : "s are"} waiting with HR`} action={<Button size="xs" variant="outline" onClick={() => open("corrections")}>See corrections</Button>} />}
            {data.documents.percentComplete < 100 && <Insight kind="warn" title={`Only ${data.documents.percentComplete}% of people have every document on file`} action={<Button size="xs" variant="outline" onClick={() => open("documents")}>See who still needs to add</Button>} />}
            {overdueIssues === 0 && w.correctionsWithHr === 0 && data.documents.percentComplete >= 100 && <Insight kind="good" title="Nothing yet needs you right now.">No issues waiting, no corrections pending, and every file is complete.</Insight>}
          </div>
        </>
      )}

      <div className="space-y-6">
        {view === "grace" && (<Section title="What grace has cost">
          <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4 mb-6">
            <GraceCard label="This month" w={g.thisMonth} />
            <GraceCard label="This quarter" w={g.thisQuarter} />
            <GraceCard label="This year" w={g.thisYear} />
            <GraceCard label="Last 3 years" w={g.lastThreeYears} />
          </div>
          <Panel title="Month by month" subtitle="Violet is late and short days that were not deducted; amber is HR corrections">
            <Bars data={g.byMonth.map((b) => ({ label: monthLabel(b.month), policy: b.policy, corrections: b.corrections }))} xKey="label" series={[{ key: "policy", name: "Late and short days, no deduction", tone: "violet" }, { key: "corrections", name: "HR corrections", tone: "amber" }]} stacked legend format={short} />
          </Panel>
        </Section>)}

        {view === "payroll" && <PayrollView data={data} deep={deep} remind={remind} />}

        {!view && (
          <div className="grid gap-4 @3xl:grid-cols-2">
            <Panel title="Late rate by month" subtitle="Share of days that began late. The line is a 20% comfort limit." delay={60}>
              <Trend data={data.lateTrend.map((t) => ({ label: monthLabel(t.month), lateRate: t.lateRate }))} xKey="label" series={[{ key: "lateRate", name: "Late rate", tone: "indigo" }]} format={(v) => `${v}%`} target={{ value: 20, label: "20%" }} height={230} />
            </Panel>
            <Panel title="Late rate by department this month" subtitle="Amber bars are 30% or more. Tap a bar for the people behind it." delay={120}>
              <Bars data={data.attendanceThisMonth.map((r) => ({ department: r.department, lateRate: r.lateRate }))} xKey="department" series={[{ key: "lateRate", name: "Late rate", tone: "indigo" }]} format={(v) => `${v}%`} colorBy={(r) => (Number(r.lateRate) >= 30 ? "amber" : undefined)} onBarClick={(r) => openDept(String(r.department))} height={230} />
            </Panel>
          </div>
        )}

        {view === "defaulters" && (<><DefaultersInsight data={data} /><Section title="Repeat defaulters">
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
        </Section></>)}

        {view === "corrections" && (<CorrectionsView data={data} deep={deep} remind={remind}><Section title="Corrections and grace this month">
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
                    <TableCell className="tabular text-muted-foreground">{formatDisplayDate(c.date)}</TableCell>
                    <TableCell className="text-muted-foreground">{c.raisedBy}</TableCell>
                    <TableCell className="text-muted-foreground max-w-xs">{c.reason}{c.hrRemark ? <div className="text-caption">HR: {c.hrRemark}</div> : null}</TableCell>
                    <TableCell><Badge variant={c.status === "APPROVED" ? "success" : c.status === "REJECTED" ? "secondary" : "warning"}>{c.status === "FORWARDED" ? "With HR" : c.status === "PENDING" ? "With head" : c.status === "APPROVED" ? "Approved" : "Rejected"}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">{c.decidedBy ?? "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section></CorrectionsView>)}

        {view === "issues" && (<><IssuesInsight data={data} remind={remind} /><Section title="Open issues">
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
        </Section></>)}

        <div className="grid gap-6">
          {view === "recruitment" && (<RecruitmentView data={data} deep={deep} remind={remind}><Section title="Recruitment progress">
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
          </Section></RecruitmentView>)}

          {view === "documents" && (<DocumentsView data={data} deep={deep} remind={remind}><Section title="Documents and pending paperwork">
            <Table>
              <TableHeader><TableRow><TableHead>Person</TableHead><TableHead>Missing</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {data.documents.missing.length === 0 && <Empty cols={3} text="Everyone has all their documents." />}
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
          </Section></DocumentsView>)}
        </div>

        {view === "performance" && (
          <PerformanceView data={data} deep={deep} remind={remind}>
            <Section title="Department averages (tap a row for the people)">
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
            </Section>
          </PerformanceView>
        )}

        {view === "scores" && (<ScoresView scores={scores} remind={remind}><Section title="Performance scores">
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
        </Section></ScoresView>)}

        {view === "contractors" && (<ContractorsView data={data} deep={deep} remind={remind}><Section title="Contractors this month">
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
        </Section></ContractorsView>)}

        {view === "policy" && <PolicyView>{(b) => <PolicyChangesSection batches={b} />}</PolicyView>}

        {!view && (
          <div className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
            <Topic title="Payroll" value={data.payroll ? short(data.payroll.gross) : "-"} hint={data.payroll?.previousGross ? `${data.payroll.gross >= data.payroll.previousGross ? "▲" : "▼"} ${Math.abs(Math.round(((data.payroll.gross - data.payroll.previousGross) / data.payroll.previousGross) * 100))}% on last month` : "cost, deductions, overtime"} onClick={() => open("payroll")} />
            <Topic title="Corrections" value={data.corrections.length} hint="how fast they are decided" bad={w.correctionsWithHr > 0} onClick={() => open("corrections")} />
            <Topic title="Documents" value={`${data.documents.percentComplete}%`} hint="who is missing what" bad={data.documents.percentComplete < 100} onClick={() => open("documents")} />
            <Topic title="Recruitment" value={data.recruitment.openRoles} hint={data.recruitment.stalled.length ? `${data.recruitment.stalled.length} stalled` : "roles, offers, pace"} bad={data.recruitment.stalled.length > 0} onClick={() => open("recruitment")} />
            <Topic title="Performance" value={`${data.performance.reviewed}/${data.performance.eligible}`} hint="reviews by department heads" bad={data.performance.reviewed < data.performance.eligible / 2} onClick={() => open("performance")} />
            <Topic title="Scores" value={scores.length} hint="who to praise, who to support" onClick={() => open("scores")} />
            <Topic title="Contractors" value={data.contractors.length} hint="bill, pace, overtime" onClick={() => open("contractors")} />
            <Topic title="Policy changes" value="" hint="what changed and how often" onClick={() => open("policy")} />
          </div>
        )}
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
                  {person?.lateDays.map((l) => <Badge key={l.date} variant={l.deduction === "NONE" ? "secondary" : "warning"}>{formatDisplayDate(l.date)}{l.punchIn ? ` in ${l.punchIn}` : ""}{l.deduction !== "NONE" ? `, ${l.deduction.replace("_", " ").toLowerCase()}` : ""}</Badge>)}
                </div>
              )}
            </div>
            <div>
              <div className="text-overline text-muted-foreground mb-2">Corrections, last 90 days</div>
              {person?.corrections.length === 0 ? <div className="text-caption text-muted-foreground">None.</div> : person?.corrections.map((c, i) => (
                <div key={i} className="text-body py-1 border-b border-border last:border-0"><span className="tabular text-muted-foreground">{formatDisplayDate(c.date)}</span> {c.status.toLowerCase()}: {c.reason}{c.hrRemark ? ` (HR: ${c.hrRemark})` : ""}</div>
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
function PolicyChangesSection({ batches }: { batches: { batchId: string; changedAt: string; changedBy: string | null; changes: { key: string; label: string | null; previous: unknown; next: unknown }[] }[] }) {
  const show = (v: unknown) => (v === true ? "On" : v === false ? "Off" : Array.isArray(v) ? v.join(", ") : v === null || v === undefined ? "-" : String(v));
  return (
    <Section title="Policy changes">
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
                    <span className="font-medium text-foreground">{c.label ?? c.key.split(".").slice(1).join(" ").replace(/_/g, " ")}</span>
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
