import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { RefreshCw, ArrowRight } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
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

function Tile({ label, value, sub, tone, onOpen }: { label: string; value: number | string; sub?: string; tone?: "alert" | "quiet"; onOpen: () => void }) {
  const alert = tone === "alert" && Number(value) > 0;
  return (
    <button type="button" onClick={onOpen}
      className={`text-left rounded-card border px-4 py-3 transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${alert ? "border-crit/40 bg-crit-soft" : "border-border bg-card"}`}>
      <div className={`text-display font-bold tabular ${alert ? "text-crit" : "text-foreground"}`}>{value}</div>
      <div className="text-body text-foreground">{label}</div>
      {sub && <div className="text-caption text-muted-foreground">{sub}</div>}
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3">
        <h2 className="text-section-title text-foreground">{title}</h2>
        {hint && <span className="text-caption text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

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
  useEffect(() => { const t = setInterval(load, 120_000); return () => clearInterval(t); }, [load]);

  const open = (kind: string, label: string, value?: string) => () => setPick({ kind, label, value });
  const maxDept = Math.max(1, ...(d?.people.byDepartment.map((x) => x.n) ?? [1]));

  return (
    <PageContainer title="HR Dashboard">
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <p className="text-body text-muted-foreground">
            {d ? `As of ${new Date(d.asOf).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}. ` : ""}Click any number to see who or what is behind it.
          </p>
          <Button variant="ghost" size="sm" onClick={load} disabled={busy}><RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} /> Refresh</Button>
        </div>

        {error && !d && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
        {!d && !error && <div className="py-16 text-center text-muted-foreground text-body">Loading...</div>}

        {d && (
          <>
            <Section title="Today" hint="Attendance so far">
              <div className="grid grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-5 gap-3">
                <Tile label="People" value={d.people.total} sub="on the books" onOpen={open("headcount", "Everyone on the books")} />
                <Tile label="Punched in" value={d.today.present} onOpen={open("present", "Punched in today")} />
                <Tile label="Late" value={d.today.late} tone="alert" onOpen={open("late", "Late today")} />
                <Tile label="Not in yet" value={d.today.notPunchedYet} sub="no punch, not on leave" onOpen={open("notpunched", "Not punched in yet")} />
                <Tile label="On leave" value={d.today.onLeave} onOpen={open("onleave", "On leave today")} />
              </div>
            </Section>

            <Section title="Waiting for HR" hint="Things that need a decision">
              <div className="grid grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-5 gap-3">
                <Tile label="Leave" value={d.waiting.leave} sub="to approve" onOpen={open("leave", "Leave waiting for approval")} />
                <Tile label="Attendance corrections" value={d.waiting.regularisation} onOpen={open("regularisation", "Attendance corrections")} />
                <Tile label="Late-stay requests" value={d.waiting.lateStay} onOpen={open("latestay", "Late-stay requests")} />
                <Tile label="Requisitions" value={d.waiting.requisitions} sub="new people asked for" onOpen={open("requisitions", "Requisitions waiting")} />
                <Tile label="Open issues" value={d.waiting.issues} tone={d.waiting.overdueIssues > 0 ? "alert" : "quiet"}
                  sub={d.waiting.overdueIssues > 0 ? `${d.waiting.overdueIssues} past the answer date` : "all within time"}
                  onOpen={open(d.waiting.overdueIssues > 0 ? "overdueissues" : "issues", "Open issues")} />
              </div>
            </Section>

            <div className="grid gap-6 @4xl:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>People</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Tile label="Joined this month" value={d.people.joinedThisMonth} onOpen={open("joined", "Joined this month")} />
                    <Tile label="Leaving this month" value={d.people.exitsThisMonth} onOpen={open("exits", "Leaving this month")} />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-caption text-muted-foreground">By department</div>
                    {d.people.byDepartment.map((x) => (
                      <button key={x.department} type="button" onClick={open("department", x.department, x.department)} className="w-full group text-left">
                        <div className="flex items-center justify-between text-body">
                          <span className="text-foreground group-hover:text-primary">{x.department}</span>
                          <span className="tabular text-muted-foreground">{x.n}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary/70" style={{ width: `${Math.round((x.n / maxDept) * 100)}%` }} /></div>
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {d.people.byType.map((x) => (
                      <button key={x.type} type="button" onClick={open("type", typeLabel(x.type), x.type)}
                        className="rounded-full border border-border px-3 py-1 text-caption text-foreground hover:border-primary/50 hover:bg-accent/40">
                        {typeLabel(x.type)} <span className="tabular text-muted-foreground">{x.n}</span>
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Hiring</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Tile label="Open roles" value={d.hiring.openRoles} sub={`${d.hiring.openPositions} position${d.hiring.openPositions === 1 ? "" : "s"}`} onOpen={open("roles", "Open roles")} />
                    <Tile label="Requisitions waiting" value={d.hiring.vacanciesWaitingHr} sub="vacancies not yet taken up" onOpen={open("requisitions", "Requisitions waiting")} />
                  </div>
                  <div>
                    <div className="text-caption text-muted-foreground mb-1.5">Candidates by stage</div>
                    {d.hiring.candidatesByStage.length === 0 ? <div className="text-body text-muted-foreground">No candidates yet.</div> : (
                      <div className="flex flex-wrap gap-2">
                        {d.hiring.candidatesByStage.map((x) => (
                          <button key={x.stage} type="button" onClick={open("stage", x.stage, x.stage)}
                            className="rounded-full border border-border px-3 py-1 text-caption text-foreground hover:border-primary/50 hover:bg-accent/40">
                            {x.stage} <span className="tabular text-muted-foreground">{x.n}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Section title="Growth and compliance" hint={`Plan year ${d.development.planYear}`}>
              <div className="grid grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4 gap-3">
                <Tile label="Trainings" value={d.development.trainings} sub={`${d.development.trainingsDone} completed`} onOpen={open("trainings", "Trainings this year")} />
                <Tile label="Inductions" value={d.development.inductionsInProgress} sub="in progress" onOpen={open("inductions", "Inductions in progress")} />
                <Tile label="Replacements overdue" value={d.compliance.replacementOverdue} sub="uniform, shoes, ID" tone="alert" onOpen={open("overdueitems", "Replacements overdue")} />
                <Tile label="Probation ending" value={d.upcoming.probationEnding} sub="within 30 days" onOpen={open("probation", "Probation ending")} />
                <Tile label="Birthdays" value={d.upcoming.birthdaysThisWeek} sub="this week" onOpen={open("birthdays", "Birthdays this week")} />
                {d.development.appraisals.map((a) => (
                  <Tile key={a.status} label={`Appraisals: ${a.status.toLowerCase().replace(/_/g, " ")}`} value={a.n} sub={d.development.appraisalCycle ?? undefined} onOpen={open("appraisals", `Appraisals: ${a.status}`, a.status)} />
                ))}
              </div>
            </Section>

            {hasArea(user, "hr_reports") && (
              <Section title="Reports" hint="Download any of them as a spreadsheet">
                <Card><CardContent className="pt-6"><HrReportsBody withSummary={false} /></CardContent></Card>
              </Section>
            )}
          </>
        )}
      </div>
      <QuickView pick={pick} onClose={() => setPick(null)} />
    </PageContainer>
  );
}
