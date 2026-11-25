import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { notify } from "../ui/notify";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";
import { getCurrentUser, hasArea } from "../../utils/auth";

type Tab = "summary" | "vacancies" | "training" | "salary" | "letters";
const inr = (n: number | null | undefined) => (n ? `INR ${n.toLocaleString("en-IN")}` : "-");
const th = "px-3 py-2";
const box = "rounded-card border border-border overflow-x-auto";

async function downloadCsv(path: string, name: string) {
  try {
    const send = () => fetch(`${API_BASE}${path}${path.includes("?") ? "&" : "?"}format=csv`, { credentials: "same-origin" });
    let r = await send();
    if (r.status === 401 && (await refreshOnce())) r = await send();
    if (!r.ok) { notify.error("Could not download."); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a"); a.href = url; a.download = `${name}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch { notify.error("Could not download."); }
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-card border border-border bg-card px-4 py-3 min-w-[9rem]">
      <div className="text-section text-foreground">{value}</div>
      <div className="text-caption text-muted-foreground">{label}</div>
      {sub && <div className="text-caption text-muted-foreground">{sub}</div>}
    </div>
  );
}

function Summary() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { request<any>(`/hr-reports/summary`).then((r) => (r.success ? setD(r) : setErr(r.message || "Could not load."))).catch((e) => setErr(e?.message || "Could not load.")); }, []);
  if (err) return <p className="text-caption text-crit">{err}</p>;
  if (!d) return <p className="text-caption text-muted-foreground">Loading.</p>;
  const stages = Object.entries(d.recruitment.candidatesByStage as Record<string, number>);
  return (
    <div className="space-y-5">
      <Section title="People">
        <Stat label="Active employees" value={d.headcount.total} />
        {Object.entries(d.headcount.byType as Record<string, number>).map(([k, n]) => <Stat key={k} label={k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, " ")} value={n} />)}
      </Section>
      <Section title="Hiring">
        <Stat label="Requisitions waiting for HR" value={d.requisitions.waitingHr} />
        <Stat label="In recruitment" value={d.requisitions.inRecruitment} />
        <Stat label="Open roles" value={d.recruitment.openRoles} sub={`${d.recruitment.openPositions} positions`} />
        {stages.map(([k, n]) => <Stat key={k} label={`Candidates: ${k}`} value={n} />)}
      </Section>
      <Section title="Salary decisions">
        <Stat label="With HR (draft)" value={d.salaryDecisions.draft} /><Stat label="With the director" value={d.salaryDecisions.withDirector} />
        <Stat label="With finance" value={d.salaryDecisions.withFinance} /><Stat label="Fixed" value={d.salaryDecisions.fixed} />
      </Section>
      <Section title={`Training ${d.training.planYear}`}>
        <Stat label="Trainings" value={d.training.trainings} sub={`${d.training.completedTrainings} completed`} />
        <Stat label="People assigned" value={d.training.assigned} sub={`${d.training.completedAssignments} completed`} />
        <Stat label="Cost" value={inr(d.training.cost)} />
      </Section>
      <Section title="Induction, uniform and shoes">
        <Stat label="Inductions in progress" value={d.induction.inProgress} /><Stat label="Inductions complete" value={d.induction.complete} />
        <Stat label="Replacements overdue" value={d.uniformAndShoes.replacementOverdue} /><Stat label="Non-compliance days (30 days)" value={d.uniformAndShoes.nonComplianceDaysLast30} />
      </Section>
      {d.appraisal && (
        <Section title={`Appraisal ${d.appraisal.cycle}`}>
          <Stat label="Appraisals" value={d.appraisal.total} />
          {Object.entries(d.appraisal.byStatus as Record<string, number>).map(([k, n]) => <Stat key={k} label={`At ${k.toLowerCase()}`} value={n} />)}
        </Section>
      )}
      <div>
        <h3 className="text-label text-foreground mb-2">Headcount by department</h3>
        <div className="flex flex-wrap gap-2">{d.headcount.byDepartment.map((x: any) => <Badge key={x.department} variant="secondary">{x.department}: {x.n}</Badge>)}</div>
      </div>
    </div>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><h3 className="text-label text-foreground mb-2">{title}</h3><div className="flex flex-wrap gap-2">{children}</div></div>;
}

function Vacancies() {
  const [d, setD] = useState<{ data: any[]; total: any } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { request<any>(`/hr-reports/vacancies`).then((r) => (r.success ? setD(r) : setErr(r.message || "Could not load."))).catch((e) => setErr(e?.message || "Could not load.")); }, []);
  if (err) return <p className="text-caption text-crit">{err}</p>;
  if (!d) return <p className="text-caption text-muted-foreground">Loading.</p>;
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => downloadCsv("/hr-reports/vacancies", "vacancy-report")}><Download className="w-3.5 h-3.5" /> Download CSV</Button></div>
      <div className={box}><table className="w-full text-caption"><thead><tr className="text-left text-muted-foreground bg-muted/40"><th className={th}>Department</th><th className={th}>Requisitions</th><th className={th}>Asked</th><th className={th}>Waiting for HR</th><th className={th}>In recruitment</th><th className={th}>Filled</th><th className={th}>Open now</th><th className={th}>Rejected</th><th className={th}>Oldest open</th></tr></thead>
        <tbody>
          {d.data.length === 0 ? <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">No requisitions yet.</td></tr> : d.data.map((r) => (
            <tr key={r.department} className="border-t border-border"><td className={th}>{r.department}</td><td className={th}>{r.raised}</td><td className={th}>{r.asked}</td><td className={th}>{r.waitingHr}</td><td className={th}>{r.inRecruitment}</td><td className={th}>{r.filled}</td><td className={`${th} font-medium`}>{r.open}</td><td className={th}>{r.rejected}</td><td className={th}>{r.oldestOpenDays ? `${r.oldestOpenDays} days` : "-"}</td></tr>
          ))}
          {d.data.length > 0 && <tr className="border-t border-border bg-muted/30 font-medium"><td className={th}>Total</td><td className={th}>{d.total.raised}</td><td className={th}>{d.total.asked}</td><td className={th}>{d.total.waitingHr}</td><td className={th}>{d.total.inRecruitment}</td><td className={th}>{d.total.filled}</td><td className={th}>{d.total.open}</td><td className={th}>{d.total.rejected}</td><td className={th} /></tr>}
        </tbody></table></div>
    </div>
  );
}

function TrainingReport() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { request<any>(`/hr-reports/training-effectiveness`).then((r) => (r.success ? setD(r) : setErr(r.message || "Could not load."))).catch((e) => setErr(e?.message || "Could not load.")); }, []);
  if (err) return <p className="text-caption text-crit">{err}</p>;
  if (!d) return <p className="text-caption text-muted-foreground">Loading.</p>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><p className="text-caption text-muted-foreground">Plan year {d.year}. Feedback is the employee's rating from 1 to 5.</p><Button size="sm" variant="outline" onClick={() => downloadCsv(`/hr-reports/training-effectiveness?year=${d.year}`, `training-effectiveness-${d.year}`)}><Download className="w-3.5 h-3.5" /> Download CSV</Button></div>
      <div className={box}><table className="w-full text-caption"><thead><tr className="text-left text-muted-foreground bg-muted/40"><th className={th}>Training</th><th className={th}>Status</th><th className={th}>People</th><th className={th}>Completed</th><th className={th}>No show</th><th className={th}>Avg score</th><th className={th}>Avg feedback</th><th className={th}>Reviewed</th><th className={th}>Cost</th></tr></thead>
        <tbody>{d.data.length === 0 ? <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">No trainings in this year.</td></tr> : d.data.map((r: any) => (
          <tr key={r.id} className="border-t border-border"><td className={th}><div className="text-label text-foreground">{r.title}</div><div className="text-muted-foreground">{r.kind === "EXTERNAL" ? "External" : "Internal"}{r.trainer ? ` · ${r.trainer}` : ""}{r.startDate ? ` · ${r.startDate}` : ""}</div></td><td className={th}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</td><td className={th}>{r.participants}</td><td className={th}>{r.completed} ({r.completionPct}%)</td><td className={th}>{r.noShow}</td><td className={th}>{r.avgScore ?? "-"}</td><td className={th}>{r.avgFeedback ?? "-"}</td><td className={th}>{r.reviewed}/{r.completed}</td><td className={th}>{r.cost ? inr(r.cost) : "-"}{r.costPerHead ? <div className="text-muted-foreground">{inr(r.costPerHead)} a head</div> : null}</td></tr>
        ))}</tbody></table></div>
      {d.byDepartment.length > 0 && (
        <div className={box}><table className="w-full text-caption"><thead><tr className="text-left text-muted-foreground bg-muted/40"><th className={th}>Department</th><th className={th}>Assigned</th><th className={th}>Completed</th><th className={th}>Avg feedback</th></tr></thead>
          <tbody>{d.byDepartment.map((r: any) => <tr key={r.department} className="border-t border-border"><td className={th}>{r.department}</td><td className={th}>{r.assigned}</td><td className={th}>{r.completed} ({r.completionPct}%)</td><td className={th}>{r.avgFeedback ?? "-"}</td></tr>)}</tbody></table></div>
      )}
    </div>
  );
}

function SalaryHistory() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { request<any>(`/hr-reports/salary-history`).then((r) => (r.success ? setRows(r.data) : setErr(r.message || "Could not load."))).catch((e) => setErr(e?.message || "Could not load.")); }, []);
  if (err) return <p className="text-caption text-crit">{err}</p>;
  if (!rows) return <p className="text-caption text-muted-foreground">Loading.</p>;
  const f = rows.filter((r) => !q.trim() || `${r.name} ${r.department ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Input className="w-64" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person or department" />
        <Button size="sm" variant="outline" onClick={() => downloadCsv("/hr-reports/salary-history", "salary-history")}><Download className="w-3.5 h-3.5" /> Download CSV</Button>
      </div>
      <p className="text-caption text-muted-foreground">Only finance and the director can open this list. Every row is a decision finance has fixed.</p>
      <div className={box}><table className="w-full text-caption"><thead><tr className="text-left text-muted-foreground bg-muted/40"><th className={th}>Person</th><th className={th}>What</th><th className={th}>Before</th><th className={th}>After</th><th className={th}>Change</th><th className={th}>Designation</th><th className={th}>Effective</th><th className={th}>Letter</th></tr></thead>
        <tbody>{f.length === 0 ? <tr><td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">No salary decisions fixed yet.</td></tr> : f.map((r) => (
          <tr key={r.id} className="border-t border-border"><td className={th}>{r.name}<div className="text-muted-foreground">{r.department}</div></td><td className={th}>{r.kind === "PROMOTION" ? "Promotion" : r.kind === "REVISION" ? "Revision" : "New hire"}</td><td className={th}>{inr(r.previousCtc)}</td><td className={`${th} font-medium`}>{inr(r.newCtc)}</td><td className={th}>{r.changePct != null ? `${r.changePct > 0 ? "+" : ""}${r.changePct}%` : "-"}</td><td className={th}>{r.designationFrom && r.designationTo && r.designationFrom !== r.designationTo ? `${r.designationFrom} to ${r.designationTo}` : r.designationTo || r.designationFrom || "-"}</td><td className={th}>{r.effectiveDate || "-"}</td><td className={`${th} font-mono`}>{r.letterNo || "-"}</td></tr>
        ))}</tbody></table></div>
    </div>
  );
}

function Letters() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { request<any>(`/hr-reports/letters`).then((r) => (r.success ? setRows(r.data) : setErr(r.message || "Could not load."))).catch((e) => setErr(e?.message || "Could not load.")); }, []);
  if (err) return <p className="text-caption text-crit">{err}</p>;
  if (!rows) return <p className="text-caption text-muted-foreground">Loading.</p>;
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => downloadCsv("/hr-reports/letters", "letter-register")}><Download className="w-3.5 h-3.5" /> Download CSV</Button></div>
      <div className={box}><table className="w-full text-caption"><thead><tr className="text-left text-muted-foreground bg-muted/40"><th className={th}>Letter no.</th><th className={th}>Kind</th><th className={th}>Person</th><th className={th}>Issued</th></tr></thead>
        <tbody>{rows.length === 0 ? <tr><td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">No letters numbered yet.</td></tr> : rows.map((r) => <tr key={r.id} className="border-t border-border"><td className={`${th} font-mono`}>{r.letterNo}</td><td className={th}>{r.series}</td><td className={th}>{r.subjectName || "-"}</td><td className={th}>{new Date(r.issuedAt).toLocaleDateString("en-GB")}</td></tr>)}</tbody></table></div>
    </div>
  );
}

/** The report tabs, without a page around them: the HR Dashboard shows them under "Reports". */
export function HrReportsBody({ withSummary = true }: { withSummary?: boolean }) {
  const u = getCurrentUser();
  const canMoney = hasArea(u, "payroll");
  const canHr = hasArea(u, "hr_reports");
  const tabs = ([
    canHr && withSummary && ["summary", "HR summary"], canHr && ["vacancies", "Vacancies"], canHr && ["training", "Training effectiveness"],
    canMoney && ["salary", "Salary history"], canHr && ["letters", "Letter register"],
  ].filter(Boolean) as [Tab, string][]);
  const [tab, setTab] = useState<Tab>(tabs[0]?.[0] ?? "vacancies");
  const [k, setK] = useState(0);
  if (tabs.length === 0) return <p className="text-caption text-muted-foreground">These reports are for people who have been given the HR Reports module.</p>;
  const active = tabs.some(([key]) => key === tab) ? tab : tabs[0][0];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">{tabs.map(([key, label]) => <Button key={key} size="sm" variant={active === key ? "default" : "outline"} onClick={() => setTab(key)}>{label}</Button>)}</div>
        <Button variant="ghost" size="sm" onClick={() => setK(k + 1)}><RefreshCw className="w-3.5 h-3.5" /></Button>
      </div>
      {active === "summary" ? <Summary key={k} /> : active === "vacancies" ? <Vacancies key={k} /> : active === "training" ? <TrainingReport key={k} /> : active === "salary" ? <SalaryHistory key={k} /> : <Letters key={k} />}
    </div>
  );
}

export default function HrReportsHrms() {
  return (
    <PageContainer title="HR Reports">
      <HrReportsBody />
    </PageContainer>
  );
}
