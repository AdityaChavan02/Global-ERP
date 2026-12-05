import { useCallback, useEffect, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useNavigate } from "react-router";
import { AlertCircle, ArrowRight, Briefcase, Cake, CalendarCheck, CheckCircle2, ClipboardCheck, Clock, Compass, GraduationCap, Hourglass, LogIn, LogOut, Moon, PencilLine, ShieldAlert, Umbrella, UserPlus, UserX, Users, type LucideIcon } from "lucide-react";
import { Bars, Donut, Insight, MeterRows, Num, PageSkeleton, Panel, Ring, SERIES, TONE, ppl, type Tone } from "../charts/kit";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { getCurrentUser, hasArea } from "../../utils/auth";
import { hrmsApi, HrDashOverview, HrDashDetail } from "../../services/hrmsApi";
import { HrReportsBody } from "./HrReportsHrms";

/**
 * The HR Dashboard. Every number is a button: it opens the people or records behind it in a panel on the right, and each
 * item in the panel opens the place where it can be handled. Nothing here shows salary.
 */

const TYPE_LABEL: Record<string, string> = {
  PERMANENT: "Permanent", PROBATION: "Probation", INTERN: "Intern", APPRENTICE: "Apprentice", CONTRACT: "Contract", CONTRACTOR_LABOR: "Contract labour",
};
const typeLabel = (t: string) => TYPE_LABEL[t] ?? t.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

type Pick = { kind: string; value?: string; label: string };

/** A number that opens the records behind it. Colour says how it should feel: rose act now, amber waiting, green clear. */
function Tile({ label, value, sub, tone = "indigo", icon: Icon, delay = 0, onOpen }: { label: string; value: number; sub?: string; tone?: Tone; icon: LucideIcon; delay?: number; onOpen: () => void }) {
  const c = TONE[tone]; const loud = tone === "rose";
  return (
    <button type="button" onClick={onOpen} style={{ animationDelay: `${delay}ms`, ...(loud ? { background: c.soft, borderColor: `color-mix(in srgb, ${c.solid} 45%, transparent)` } : {}) }}
      className={`viz-in group relative flex h-full flex-col justify-start overflow-hidden rounded-2xl border border-border bg-card p-4 text-left shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-14px_rgb(0_0_0/0.14)] transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`}>
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${c.from}, ${c.to})` }} />
      <span className="flex items-start justify-between gap-2">
        <span className="text-[30px] font-bold leading-none tabular text-foreground"><Num value={value} /></span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: c.soft, color: c.solid }}><Icon className="h-[18px] w-[18px]" aria-hidden /></span>
      </span>
      <span className="mt-2 block text-label font-semibold text-foreground">{label}</span>
      {sub && <span className="block text-caption text-muted-foreground">{sub}</span>}
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-section-title text-foreground">{title}</h2>
        {hint && <span className="text-caption text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** Zero is good news (green, with a tick); anything waiting is amber. */
const waitingTone = (n: number): Tone => (n > 0 ? "amber" : "green");
const Pill = ({ children, onClick, dot }: { children: React.ReactNode; onClick: () => void; dot?: string }) => (
  <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-caption text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-sm">
    {dot && <span className="h-2 w-2 rounded-full" style={{ background: dot }} />}{children}
  </button>
);

const looksLikePerson = (t: string) => /^[A-Z][A-Za-z.'-]+( [A-Z(][A-Za-z.'()-]*){0,3}$/.test(t.trim()) && !/\d/.test(t);
const initials = (t: string) => t.replace(/\(.*?\)/g, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

/** The items behind a number, as a table: who or what, the facts about it, its status, and a way to open it. */
function DetailTable({ rows, onGo }: { rows: HrDashDetail["rows"]; onGo: (path?: string) => void }) {
  const split = (r: HrDashDetail["rows"][number]) => {
    const parts = (r.sub ?? "").split(" · ").map((s) => s.trim()).filter(Boolean);
    const id = parts.find((p) => /^[A-Z]{2,}-?\d+$/.test(p));
    return { id, facts: parts.filter((p) => p !== id).join(" · ") };
  };
  const hasStatus = rows.some((r) => r.tag);
  const hasDetails = rows.some((r) => split(r).facts);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          {hasDetails && <TableHead>Details</TableHead>}
          {hasStatus && <TableHead>Status</TableHead>}
          <TableHead className="w-8" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => {
          const { id, facts } = split(r);
          const person = looksLikePerson(r.title);
          return (
            <TableRow key={`${r.id}-${r.title}`} onClick={() => onGo(r.link)} className={r.link ? "cursor-pointer" : undefined}>
              <TableCell className="whitespace-normal align-top">
                <div className="flex items-start gap-2.5 min-w-0">
                  {person && <span className="h-8 w-8 shrink-0 rounded-full bg-primary/10 text-primary text-caption font-semibold flex items-center justify-center">{initials(r.title)}</span>}
                  <div className="min-w-0">
                    <div className="text-body font-medium text-foreground break-words">{r.title}</div>
                    {id && <div className="text-caption text-muted-foreground tabular">{id}</div>}
                  </div>
                </div>
              </TableCell>
              {hasDetails && <TableCell className="whitespace-normal align-top text-caption text-muted-foreground"><span className="line-clamp-3">{facts}</span></TableCell>}
              {hasStatus && <TableCell className="whitespace-normal align-top">{r.tag && <Badge variant="outline" className="text-caption font-normal whitespace-normal">{r.tag}</Badge>}</TableCell>}
              <TableCell className="align-top">{r.link && <ArrowRight className="w-4 h-4 text-muted-foreground" />}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function QuickView({ pick, onClose }: { pick: Pick | null; onClose: () => void }) {
  const navigate = useNavigate();
  const [data, setData] = useState<HrDashDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pick) return;
    let alive = true;
    setData(null); setError("");
    hrmsApi.hrDashboardDetail(pick.kind, pick.value)
      .then((r) => { if (alive) setData(r); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : "Could not load the details."); });
    return () => { alive = false; };
  }, [pick]);

  const go = (path?: string) => { if (path) { onClose(); navigate(path); } };

  return (
    <ResizableDrawer open={!!pick} onClose={onClose} title={data?.title ?? pick?.label} subtitle={data ? `${data.count} item${data.count === 1 ? "" : "s"}${data.note ? ` · ${data.note}` : ""}` : undefined}
      size="content" storageKey="global-erp.hr-dashboard.drawer"
      headerAction={data?.moduleLink ? <Button size="sm" variant="outline" onClick={() => go(data.moduleLink!.path)}>{data.moduleLink.label} <ArrowRight className="w-3.5 h-3.5" /></Button> : undefined}>
      {!data && !error && <div className="py-10 text-center text-muted-foreground text-body">Loading...</div>}
      {error && <div className="py-10 text-center text-crit text-body">{error}</div>}
      {data && data.rows.length === 0 && <div className="py-10 text-center text-muted-foreground text-body">Nothing here.</div>}
      {data && data.rows.length > 0 && (
        <div className="p-2"><DetailTable rows={data.rows} onGo={go} /></div>
      )}
    </ResizableDrawer>
  );
}

export default function HRDashboard() {
  const user = getCurrentUser();
  const [d, setD] = useState<HrDashOverview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Pick | null>(null);

  const load = useCallback(() => {
    setBusy(true);
    hrmsApi.hrDashboardOverview()
      .then((r) => { setD(r); setError(""); })
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load the dashboard."); notify.error("Could not load the dashboard."); })
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => { load(); }, [load]);
  // Keep the numbers fresh without anyone pressing a button.
  useLiveRefresh(() => { hrmsApi.hrDashboardOverview().then((r) => { setD(r); setError(""); }).catch(() => undefined); });

  const open = (kind: string, label: string, value?: string) => () => setPick({ kind, label, value });

  return (
    <PageContainer title="HR Dashboard">
      <div className="space-y-8">
        {error && !d && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
        {!d && !error && <PageSkeleton />}

        {d && (() => {
          const inPct = d.people.total ? Math.round((d.today.present / d.people.total) * 100) : 0;
          const waitingAll = d.waiting.leave + d.waiting.regularisation + d.waiting.lateStay + d.waiting.requisitions + d.waiting.issues;
          const typeTone = (i: number) => SERIES[i % SERIES.length];
          return (
          <>
            <Panel>
              <div className="flex flex-col items-center gap-x-8 gap-y-4 text-center @lg:flex-row @lg:text-left">
                <Ring percent={inPct} tone={inPct >= 75 ? "green" : "indigo"} label="in today" size={140} />
                <div className="min-w-0 @lg:flex-1">
                  <div className="text-overline text-muted-foreground">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div>
                  <div className="mt-1 text-section font-bold text-foreground"><Num value={d.today.present} /> of {d.people.total} people have punched in</div>
                  <p className="mt-1 text-caption text-muted-foreground">Attendance so far. Press any number to see who it is.</p>
                </div>
              </div>
            </Panel>

            <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-5 [&>*:last-child]:col-span-2 @2xl:[&>*:last-child]:col-span-1">
              <Tile label="People" value={d.people.total} sub="on the books" tone="indigo" icon={Users} onOpen={open("headcount", "Everyone on the books")} />
              <Tile label="Punched in" value={d.today.present} tone="teal" icon={LogIn} delay={50} onOpen={open("present", "Punched in today")} />
              <Tile label="Late" value={d.today.late} tone={d.today.late ? "rose" : "green"} icon={Clock} delay={100} onOpen={open("late", "Late today")} />
              <Tile label="Not in yet" value={d.today.notPunchedYet} sub="no punch, not on leave" tone="slate" icon={UserX} delay={150} onOpen={open("notpunched", "Not punched in yet")} />
              <Tile label="On leave" value={d.today.onLeave} tone="violet" icon={Umbrella} delay={200} onOpen={open("onleave", "On leave today")} />
            </div>

            {d.waiting.overdueIssues > 0 && <Insight kind="urgent" title={`${d.waiting.overdueIssues} employee issue${d.waiting.overdueIssues === 1 ? " is" : "s are"} past the answer date`} action={<Button size="xs" className="text-white" onClick={open("overdueissues", "Overdue issues")}>See them</Button>}>Someone is still waiting for a reply. Clear these first.</Insight>}
            {d.waiting.leave > 0 && <Insight kind="warn" title={`${d.waiting.leave} leave request${d.waiting.leave === 1 ? " is" : "s are"} waiting for approval`} action={<Button size="xs" variant="outline" onClick={open("leave", "Leave waiting for approval")}>Review</Button>}>People plan their days around the answer.</Insight>}
            {waitingAll === 0 && <Insight kind="good" title="All caught up">Nothing is waiting for HR right now. Well done.</Insight>}

            <Section title="Waiting for HR" hint="Things that need a decision">
              <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-5 [&>*:last-child]:col-span-2 @2xl:[&>*:last-child]:col-span-1">
                <Tile label="Leave" value={d.waiting.leave} sub="to approve" tone={waitingTone(d.waiting.leave)} icon={d.waiting.leave ? CalendarCheck : CheckCircle2} onOpen={open("leave", "Leave waiting for approval")} />
                <Tile label="Attendance corrections" value={d.waiting.regularisation} tone={waitingTone(d.waiting.regularisation)} icon={d.waiting.regularisation ? PencilLine : CheckCircle2} delay={50} onOpen={open("regularisation", "Attendance corrections")} />
                <Tile label="Late-stay requests" value={d.waiting.lateStay} tone={waitingTone(d.waiting.lateStay)} icon={d.waiting.lateStay ? Moon : CheckCircle2} delay={100} onOpen={open("latestay", "Late-stay requests")} />
                <Tile label="Requisitions" value={d.waiting.requisitions} sub="new people asked for" tone={waitingTone(d.waiting.requisitions)} icon={d.waiting.requisitions ? UserPlus : CheckCircle2} delay={150} onOpen={open("requisitions", "Requisitions waiting")} />
                <Tile label="Open issues" value={d.waiting.issues} tone={d.waiting.overdueIssues > 0 ? "rose" : waitingTone(d.waiting.issues)}
                  sub={d.waiting.overdueIssues > 0 ? `${d.waiting.overdueIssues} past the answer date` : "all within time"} icon={d.waiting.issues ? AlertCircle : CheckCircle2} delay={200}
                  onOpen={open(d.waiting.overdueIssues > 0 ? "overdueissues" : "issues", "Open issues")} />
              </div>
            </Section>

            <div className="grid gap-4 @4xl:grid-cols-2">
              <Panel title="People" subtitle="Press a department or a type to see who is in it" delay={60}>
                <div className="mb-5 grid grid-cols-2 gap-3">
                  <Tile label="Joined this month" value={d.people.joinedThisMonth} tone="green" icon={UserPlus} onOpen={open("joined", "Joined this month")} />
                  <Tile label="Leaving this month" value={d.people.exitsThisMonth} tone={d.people.exitsThisMonth ? "amber" : "slate"} icon={LogOut} onOpen={open("exits", "Leaving this month")} />
                </div>
                <div className="mb-2 text-overline text-muted-foreground">By department</div>
                <MeterRows rows={d.people.byDepartment.map((x) => ({ label: x.department, value: x.n, onClick: open("department", x.department, x.department) }))} />
                {d.people.byType.length > 0 && (
                  <>
                    <div className="mb-1 mt-6 text-overline text-muted-foreground">By type of employment</div>
                    <Donut data={d.people.byType.map((x, i) => ({ name: typeLabel(x.type), value: x.n, tone: typeTone(i) }))} center={{ value: String(d.people.total), label: "people" }} height={190} />
                    <div className="mt-2 flex flex-wrap justify-center gap-2">
                      {d.people.byType.map((x, i) => <Pill key={x.type} dot={TONE[typeTone(i)].solid} onClick={open("type", typeLabel(x.type), x.type)}>{typeLabel(x.type)} <span className="font-semibold tabular">{x.n}</span></Pill>)}
                    </div>
                  </>
                )}
              </Panel>

              <div className="space-y-4">
                <Panel title="Hiring" subtitle="Press a bar to see the candidates at that stage" delay={120}>
                  <div className="mb-5 grid grid-cols-2 gap-3">
                    <Tile label="Open roles" value={d.hiring.openRoles} sub={`${d.hiring.openPositions} position${d.hiring.openPositions === 1 ? "" : "s"}`} tone="indigo" icon={Briefcase} onOpen={open("roles", "Open roles")} />
                    <Tile label="Requisitions waiting" value={d.hiring.vacanciesWaitingHr} sub="vacancies not yet taken up" tone={waitingTone(d.hiring.vacanciesWaitingHr)} icon={Hourglass} onOpen={open("requisitions", "Requisitions waiting")} />
                  </div>
                  <div className="mb-1 text-overline text-muted-foreground">Candidates by stage</div>
                  {d.hiring.candidatesByStage.length === 0 ? <div className="text-body text-muted-foreground">No candidates yet.</div> : (
                    <Bars data={d.hiring.candidatesByStage.map((x) => ({ stage: x.stage, n: x.n }))} xKey="stage" series={[{ key: "n", name: "Candidates", tone: "indigo" }]} layout="vertical"
                      colorBy={(r) => (/reject|withdr/i.test(String(r.stage)) ? "slate" : /hired|onboard/i.test(String(r.stage)) ? "green" : /offer/i.test(String(r.stage)) ? "violet" : undefined)}
                      onBarClick={(r) => open("stage", String(r.stage), String(r.stage))()} height={Math.max(140, d.hiring.candidatesByStage.length * 44)} />
                  )}
                </Panel>

                <Panel title="Growth and compliance" subtitle={`Plan year ${d.development.planYear}`} delay={180}>
                  <div className="grid grid-cols-2 gap-3">
                    <Tile label="Trainings" value={d.development.trainings} sub={`${d.development.trainingsDone} completed`} tone="violet" icon={GraduationCap} onOpen={open("trainings", "Trainings this year")} />
                    <Tile label="Inductions" value={d.development.inductionsInProgress} sub="in progress" tone="sky" icon={Compass} onOpen={open("inductions", "Inductions in progress")} />
                    <Tile label="Replacements overdue" value={d.compliance.replacementOverdue} sub="uniform, shoes, ID" tone={d.compliance.replacementOverdue ? "rose" : "green"} icon={ShieldAlert} onOpen={open("overdueitems", "Replacements overdue")} />
                    <Tile label="Probation ending" value={d.upcoming.probationEnding} sub="within 30 days" tone={d.upcoming.probationEnding ? "amber" : "slate"} icon={Hourglass} onOpen={open("probation", "Probation ending")} />
                    <Tile label="Birthdays" value={d.upcoming.birthdaysThisWeek} sub="this week" tone={d.upcoming.birthdaysThisWeek ? "violet" : "slate"} icon={Cake} onOpen={open("birthdays", "Birthdays this week")} />
                    {d.development.appraisals.map((a) => (
                      <Tile key={a.status} label={`Appraisals: ${a.status.toLowerCase().replace(/_/g, " ")}`} value={a.n} sub={d.development.appraisalCycle ?? undefined} tone="indigo" icon={ClipboardCheck} onOpen={open("appraisals", `Appraisals: ${a.status}`, a.status)} />
                    ))}
                  </div>
                </Panel>
              </div>
            </div>

            {hasArea(user, "hr_reports") && (
              <Section title="Reports" hint="Download any of them as a spreadsheet">
                <Panel delay={80}><HrReportsBody withSummary={false} /></Panel>
              </Section>
            )}
          </>
          );
        })()}
      </div>
      <QuickView pick={pick} onClose={() => setPick(null)} />
    </PageContainer>
  );
}
