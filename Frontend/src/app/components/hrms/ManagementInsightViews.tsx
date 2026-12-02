import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "../ui/button";
import { Bars, Donut, Insight, MeterRows, Num, Panel, Ring, Stat, Trend, TONE, inr, monthLabel, ppl, short, type Tone } from "../charts/kit";
import { hrmsApi, ManagementDeep, ManagementInsights, PerformanceRow } from "../../services/hrmsApi";

/**
 * What a director sees when a topic is opened: the figures that decide something, what they mean, and what to do next.
 * Each view reads in the same order: how things stand, what needs attention, why, then the detail underneath.
 */
type Remind = (subject: string, message: string) => void;
const pct = (a: number, b: number | null | undefined) => (b ? Math.round(((a - b) / b) * 100) : null);
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
const Grid = ({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 }) => (
  <div className={`grid grid-cols-2 gap-3 ${cols === 4 ? "@3xl:grid-cols-4" : cols === 3 ? "@3xl:grid-cols-3" : ""}`}>{children}</div>
);
const Two = ({ children }: { children: ReactNode }) => <div className="grid gap-4 @3xl:grid-cols-2">{children}</div>;
const Stack = ({ children }: { children: ReactNode }) => <div className="space-y-4">{children}</div>;
const RemindBtn = ({ onClick, children = "Remind HR" }: { onClick: () => void; children?: ReactNode }) => <Button write size="xs" onClick={onClick} className="text-white">{children}</Button>;
const Wait = () => <div className="viz-shimmer h-48 rounded-3xl" aria-busy="true" />;

/* ─────────────── Payroll ─────────────── */
export function PayrollView({ data, deep, remind }: { data: ManagementInsights; deep: ManagementDeep | null; remind: Remind }) {
  const p = data.payroll;
  if (!p) return <Panel title="Payroll"><p className="text-body text-muted-foreground">No payslips have been generated yet.</p></Panel>;
  if (!deep?.payroll) return <Wait />;
  const d = deep.payroll; const ms = deep.payMonths; const last = ms[ms.length - 1]; const prev = ms[ms.length - 2];
  const gDelta = pct(last.gross, prev?.gross); const otShare = last.gross ? (last.overtime / last.gross) * 100 : 0;
  const people = last.people - (prev?.people ?? last.people);
  return (
    <Stack>
      <Grid>
        <Stat label={`Gross pay, ${monthLabel(p.month)}`} value={last.gross} format={short} delta={gDelta} goodWhen="down" hint={`${last.people} people paid`} tone="indigo" />
        <Stat label="Take-home paid out" value={last.net} format={short} tone="teal" delay={60} hint={`${Math.round((last.net / (last.gross || 1)) * 100)}% of gross`} />
        <Stat label="True cost to company" value={last.employerCost} format={short} tone="violet" delay={120} hint="gross + employer PF and ESI" />
        <Stat label="Yearly cost at this pace" value={d.annualRunRate} format={short} tone="sky" delay={180} hint="this month's cost × 12" />
      </Grid>

      {d.unpaidOnRoll > 0 && (
        <Insight kind="urgent" title={`${d.unpaidOnRoll} of ${d.staffOnRoll} people on the roll have no payslip for ${monthLabel(d.month)}`} action={<RemindBtn onClick={() => remind("Payslips missing", `${d.unpaidOnRoll} people on the active roll have no payslip for ${monthLabel(d.month)}. Please check and complete payroll, and tell me who was left out and why.`)} />}>
          People who are not paid, or paid late, lose trust quickly. Check whether they joined mid-month, are on notice, or were missed.
        </Insight>
      )}
      {otShare > 10 && <Insight kind="warn" title={`Overtime is ${Math.round(otShare)}% of this month's pay (${inr(last.overtime)})`}>More than one rupee in ten is overtime. That can mean the team is understaffed or hours are not planned well: it is cheaper to hire than to keep paying overtime.</Insight>}
      {gDelta !== null && gDelta >= 10 && <Insight kind="warn" title={`Payroll rose ${gDelta}% since last month`}>{people > 0 ? `${people} more people were paid, which explains part of it. ` : "No extra people were paid, so pay per person went up. "}Worth a look before the next run is approved.</Insight>}
      {gDelta !== null && gDelta <= -10 && <Insight kind="info" title={`Payroll fell ${Math.abs(gDelta)}% since last month`}>{people < 0 ? `${Math.abs(people)} fewer people were paid. ` : "Pay per person fell. "}Check this is expected and not people missed.</Insight>}
      {last.lopAmount > 0 && <Insight kind="info" title={`${inr(last.lopAmount)} was not paid for ${last.lopDays} days of lost pay`}>These are absences that leave and arrears did not cover. Frequent loss of pay in one department points to a morale or planning problem there.</Insight>}
      {d.unpaidOnRoll === 0 && otShare <= 10 && (gDelta === null || Math.abs(gDelta) < 10) && <Insight kind="good" title="Payroll looks steady">Everyone on the roll was paid, overtime is under control and the total is in line with last month.</Insight>}

      <Two>
        <Panel title="Gross and take-home, month by month" subtitle="The gap between the two is deductions: PF, tax, advances" delay={80}>
          <Trend data={ms.map((m) => ({ label: monthLabel(m.month), gross: m.gross, net: m.net }))} xKey="label" series={[{ key: "gross", name: "Gross", tone: "indigo" }, { key: "net", name: "Take-home", tone: "teal" }]} format={short} yDomain={[(m) => Math.floor((m * 0.88) / 10000) * 10000, (m) => Math.ceil(m * 1.04)]} />
        </Panel>
        <Panel title="Where the deductions went" subtitle={`${monthLabel(d.month)} · total ${inr(last.deductions)}`} delay={140}>
          <Donut data={d.deductionsSplit.map((x, i) => ({ ...x, tone: (["indigo", "teal", "amber", "violet", "sky"] as Tone[])[i % 5] }))} format={inr} center={{ value: short(last.deductions), label: "deducted" }} />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">{d.deductionsSplit.map((x, i) => <span key={x.name} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: TONE[(["indigo", "teal", "amber", "violet", "sky"] as Tone[])[i % 5]].solid }} />{x.name} {inr(x.value)}</span>)}</div>
        </Panel>
      </Two>

      <Two>
        <Panel title="Who the money goes to" subtitle="Share of this month's gross by department; the arrow is the change since last month" delay={100}>
          <MeterRows rows={d.byDepartment.map((x) => ({ label: x.department, value: x.share, note: `${ppl(x.people)} · avg ${short(x.avg)}${x.changePct !== null && Math.abs(x.changePct) >= 1 ? (x.changePct > 0 ? ` ▲${x.changePct}%` : ` ▼${Math.abs(x.changePct)}%`) : ""}`, tone: x.changePct !== null && x.changePct >= 15 ? "amber" : "indigo" }))} format={(v) => `${v}%`} max={100} />
        </Panel>
        <Panel title="How pay is spread" subtitle="People in each monthly pay band" delay={160}>
          <Bars data={d.bands.map((b) => ({ band: b.band, people: b.people }))} xKey="band" series={[{ key: "people", name: "People", tone: "violet" }]} height={230} />
        </Panel>
      </Two>

      <Panel title="Overtime and advances, month by month" subtitle="Both are pay that is not in the fixed salary. Rising lines deserve a question." delay={120}>
        <Bars data={ms.map((m) => ({ label: monthLabel(m.month), overtime: m.overtime, advances: m.advances }))} xKey="label" series={[{ key: "overtime", name: "Overtime", tone: "amber" }, { key: "advances", name: "Advances recovered", tone: "sky" }]} format={short} legend height={220} />
      </Panel>
    </Stack>
  );
}

/* ─────────────── Corrections ─────────────── */
export function CorrectionsView({ data, deep, remind, children }: { data: ManagementInsights; deep: ManagementDeep | null; remind: Remind; children: ReactNode }) {
  if (!deep) return <Wait />;
  const c = deep.corrections; const withHr = data.waitingOnHr.correctionsWithHr;
  const total = c.byMonth.reduce((s, m) => s + m.approved + m.rejected + m.open, 0);
  return (
    <Stack>
      <Grid>
        <Stat label="Waiting for a decision" value={c.openNow} tone={c.openNow ? "amber" : "green"} hint={withHr ? `${withHr} with HR` : "none with HR"} />
        <Stat label="Oldest still waiting" value={c.oldestOpenDays} format={(x) => days(Math.round(x))} tone={c.oldestOpenDays > 3 ? "rose" : "teal"} delay={60} />
        <Stat label="Average time to decide" value={c.avgDecisionDays ?? 0} format={(x) => (c.avgDecisionDays === null ? "-" : `${x.toFixed(1)} d`)} tone="indigo" delay={120} />
        <Stat label="Approved" value={c.approvalRate ?? 0} format={(x) => (c.approvalRate === null ? "-" : `${Math.round(x)}%`)} tone="violet" delay={180} hint="of decided corrections" />
      </Grid>
      {c.oldestOpenDays > 3 && <Insight kind="urgent" title={`A correction has been waiting ${days(c.oldestOpenDays)}`} action={withHr > 0 ? <RemindBtn onClick={() => remind("Attendance corrections waiting", `${withHr} attendance corrections are with HR and the oldest has waited ${days(c.oldestOpenDays)}. Please decide them today.`)} /> : undefined}>People who wait a week to hear about their own attendance stop trusting the record. A same-day answer, even a refusal, keeps trust.</Insight>}
      {c.openNow === 0 && total > 0 && <Insight kind="good" title="Nothing is waiting">Every correction has been decided. Thank the team handling them.</Insight>}
      {c.avgDecisionDays !== null && c.avgDecisionDays > 2 && <Insight kind="warn" title={`Decisions take ${c.avgDecisionDays} days on average`}>Aim for one working day. Slow decisions push the same people to raise more corrections.</Insight>}
      {c.approvalRate !== null && c.approvalRate >= 95 && total >= 10 && <Insight kind="info" title={`${c.approvalRate}% of corrections are approved`}>If nearly all are approved, check whether the rule that produces the problem (shift timing, punch rules) needs changing, rather than correcting by hand each time.</Insight>}
      <Two>
        <Panel title="Corrections raised, month by month" subtitle="Green decided yes · rose decided no · amber still open" delay={80}>
          <Bars data={c.byMonth.map((m) => ({ label: monthLabel(m.month), approved: m.approved, rejected: m.rejected, open: m.open }))} xKey="label" series={[{ key: "approved", name: "Approved", tone: "green" }, { key: "rejected", name: "Rejected", tone: "rose" }, { key: "open", name: "Open", tone: "amber" }]} stacked legend />
        </Panel>
        <Panel title="Which departments raise them" subtitle="This month. A department far above the rest has a timing or planning problem." delay={140}>
          {c.byDepartment.length ? <MeterRows rows={c.byDepartment.map((x) => ({ label: x.department, value: x.count }))} format={(v) => String(v)} /> : <p className="text-body text-muted-foreground">None raised this month.</p>}
        </Panel>
      </Two>
      {children}
    </Stack>
  );
}

/* ─────────────── Documents ─────────────── */
export function DocumentsView({ data, deep, remind, children }: { data: ManagementInsights; deep: ManagementDeep | null; remind: Remind; children: ReactNode }) {
  if (!deep) return <Wait />;
  const dc = data.documents; const worst = deep.documents.byDepartment.find((x) => x.percent < 100);
  const oldest = Math.max(0, ...dc.onboardingPending.map((o) => o.waitingDays));
  return (
    <Stack>
      <Panel delay={0}>
        <div className="flex flex-wrap items-center gap-6">
          <Ring percent={dc.percentComplete} tone={dc.percentComplete >= 100 ? "green" : dc.percentComplete >= 70 ? "amber" : "rose"} label="complete" size={132} />
          <div className="min-w-0 flex-1">
            <div className="text-section font-bold text-foreground"><Num value={dc.peopleComplete} /> of {dc.peopleTotal} people have every document</div>
            <p className="mt-1 text-caption text-muted-foreground">Required: {dc.required.join(", ")}. Missing papers delay PF, bank pay and any legal check.</p>
            <div className="mt-3 flex flex-wrap gap-2 text-caption">
              <span className="rounded-full px-3 py-1 font-semibold" style={{ background: TONE.amber.soft, color: TONE.amber.text }}>{dc.missing.length} people missing something</span>
              <span className="rounded-full px-3 py-1 font-semibold" style={{ background: TONE.sky.soft, color: TONE.sky.text }}>{dc.onboardingPending.length} onboarding forms waiting</span>
            </div>
          </div>
        </div>
      </Panel>
      {dc.percentComplete >= 100 && dc.onboardingPending.length === 0 && <Insight kind="good" title="Every file is complete">Nothing is missing and no onboarding form is waiting. This is what a clean audit looks like.</Insight>}
      {dc.percentComplete < 100 && <Insight kind={dc.percentComplete < 60 ? "urgent" : "warn"} title={`${dc.missing.length} people have papers missing${worst ? `, most in ${worst.department} (${worst.percent}% complete)` : ""}`} action={<RemindBtn onClick={() => remind("Documents missing", `${dc.missing.length} people have required documents missing (${dc.percentComplete}% complete). Please collect them this week, starting with ${worst?.department ?? "the lowest department"}.`)} />}>A missing PAN or bank proof stops tax and salary credit; a missing offer letter weakens you in any dispute. Collecting them in one drive is faster than one by one.</Insight>}
      {oldest > 3 && <Insight kind="warn" title={`An onboarding form has waited ${days(oldest)} for HR`}>New joiners judge the company by their first week. A form left waiting says the company is slow.</Insight>}
      <Two>
        <Panel title="Which document is most missing" subtitle="People who have it, out of everyone on payroll" delay={80}>
          <MeterRows rows={deep.documents.byType.map((t) => ({ label: t.name, value: t.have, note: `of ${t.total}` }))} max={deep.documents.byType[0]?.total || 1} format={(v) => String(v)} goodFrom={deep.documents.byType[0]?.total || 1} urgentBelow={Math.round((deep.documents.byType[0]?.total || 1) * 0.6)} />
        </Panel>
        <Panel title="Which department is behind" subtitle="Share of people with every document" delay={140}>
          <MeterRows rows={deep.documents.byDepartment.map((x) => ({ label: x.department, value: x.percent, note: `${x.complete}/${x.total}` }))} max={100} format={(v) => `${v}%`} goodFrom={100} urgentBelow={60} />
        </Panel>
      </Two>
      {children}
    </Stack>
  );
}

/* ─────────────── Recruitment ─────────────── */
export function RecruitmentView({ data, deep, remind, children }: { data: ManagementInsights; deep: ManagementDeep | null; remind: Remind; children: ReactNode }) {
  if (!deep) return <Wait />;
  const r = deep.recruitment; const rec = data.recruitment;
  return (
    <Stack>
      <Grid>
        <Stat label="Roles open" value={rec.openRoles} tone="indigo" hint={`${r.openOver30} open over 30 days`} />
        <Stat label="Average days open" value={r.avgDaysOpen ?? 0} format={(x) => (r.avgDaysOpen === null ? "-" : `${Math.round(x)} d`)} tone={r.avgDaysOpen && r.avgDaysOpen > 45 ? "amber" : "teal"} delay={60} hint={r.avgDaysToFill !== null ? `usually filled in ${r.avgDaysToFill} d` : undefined} />
        <Stat label="Offers waiting" value={r.offersWaiting} tone={r.offersWaiting ? "violet" : "slate"} delay={120} hint="candidate to answer" />
        <Stat label="Hired, last 90 days" value={r.hiredLast90} tone="green" delay={180} />
      </Grid>
      {r.offersWaiting > 0 && <Insight kind="urgent" title={`${r.offersWaiting} offer${r.offersWaiting === 1 ? " is" : "s are"} waiting for an answer`} action={<RemindBtn onClick={() => remind("Offers waiting", `${r.offersWaiting} job offers are waiting for the candidate's answer. Please follow up today; good candidates take other offers within days.`)} />}>An offer that sits for a week is often lost. A friendly call from a senior person usually closes it.</Insight>}
      {rec.stalled.length > 0 && <Insight kind="warn" title={`${rec.stalled.length} candidate${rec.stalled.length === 1 ? " has" : "s have"} not moved for two weeks`} action={<RemindBtn onClick={() => remind("Candidates stalled", `${rec.stalled.length} candidates have had no movement for two weeks (${rec.stalled.slice(0, 5).map((s) => s.name).join(", ")}). Please move them forward or close them kindly.`)} />}>{rec.stalled.slice(0, 4).map((s) => `${s.name} (${s.stage}, ${s.idleDays} d)`).join(", ")}{rec.stalled.length > 4 ? ` and ${rec.stalled.length - 4} more` : ""}. Silence makes good people look elsewhere.</Insight>}
      {r.openOver30 > 0 && <Insight kind="warn" title={`${r.openOver30} role${r.openOver30 === 1 ? " has" : "s have"} been open more than 30 days`}>Each week an important seat stays empty, someone else carries the work. Ask what is blocking: pay offered, the job description, or too few applicants.</Insight>}
      {r.hiredLast90 > 0 && r.offersWaiting === 0 && rec.stalled.length === 0 && <Insight kind="good" title={`${r.hiredLast90} hired in the last 90 days and nothing is stuck`}>Hiring is moving. Keep the pace.</Insight>}
      <Two>
        <Panel title="Where candidates are" subtitle="People at each stage right now" delay={80}>
          <Bars data={rec.funnel.map((f) => ({ stage: f.stage, count: f.count }))} xKey="stage" series={[{ key: "count", name: "Candidates", tone: "indigo" }]} layout="vertical" height={230} />
        </Panel>
        <Panel title="How many make it forward" subtitle="Share of all applicants who got at least this far" delay={140}>
          <MeterRows rows={r.conversion.map((c) => ({ label: c.stage, value: c.reachedPct, note: ppl(c.reached) }))} max={100} format={(v) => `${v}%`} />
        </Panel>
      </Two>
      <Two>
        <Panel title="Where applicants come from" subtitle="Which channel brings people" delay={100}>
          {r.bySource.length ? <Donut data={r.bySource} center={{ value: String(r.bySource.reduce((s, x) => s + x.value, 0)), label: "candidates" }} /> : <p className="text-body text-muted-foreground">No candidates recorded yet.</p>}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">{r.bySource.map((x) => <span key={x.name}>{x.name} <span className="font-semibold text-foreground">{x.value}</span></span>)}</div>
        </Panel>
        <Panel title="Open seats by department" subtitle="Positions still to fill" delay={160}>
          {r.openPositionsByDepartment.length ? <MeterRows rows={r.openPositionsByDepartment.map((x) => ({ label: x.department, value: x.positions }))} format={(v) => String(v)} /> : <p className="text-body text-muted-foreground">No open positions.</p>}
        </Panel>
      </Two>
      {children}
    </Stack>
  );
}

/* ─────────────── Performance ─────────────── */
export function PerformanceView({ data, deep, remind, children }: { data: ManagementInsights; deep: ManagementDeep | null; remind: Remind; children: ReactNode }) {
  if (!deep) return <Wait />;
  const p = deep.performance; const dims = p.dimensions.filter((d) => d.value !== null) as { name: string; value: number }[];
  const weakest = [...dims].sort((a, b) => a.value - b.value)[0]; const strongest = [...dims].sort((a, b) => b.value - a.value)[0];
  const coverage = data.performance.eligible ? Math.round((data.performance.reviewed / data.performance.eligible) * 100) : 0;
  const avg = dims.length ? dims.reduce((s, d) => s + d.value, 0) / dims.length : null;
  const lowest = p.coverage[0];
  return (
    <Stack>
      <Panel>
        <div className="flex flex-wrap items-center gap-6">
          <Ring percent={coverage} tone={coverage >= 80 ? "green" : coverage >= 40 ? "amber" : "rose"} label="reviewed" size={132} />
          <div className="min-w-0 flex-1">
            <div className="text-section font-bold text-foreground"><Num value={data.performance.reviewed} /> of {data.performance.eligible} people reviewed by their head</div>
            <p className="mt-1 text-caption text-muted-foreground">Reviews for {monthLabel(p.period)}. Without a review, a person's score is worked out from attendance alone, which is a thinner picture.</p>
            {avg !== null && <div className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-caption font-semibold" style={{ background: TONE[avg >= 4 ? "green" : avg >= 3 ? "indigo" : "amber"].soft, color: TONE[avg >= 4 ? "green" : avg >= 3 ? "indigo" : "amber"].text }}>Average rating {avg.toFixed(1)} out of 5</div>}
          </div>
        </div>
      </Panel>
      {coverage < 50 && <Insight kind={coverage < 20 ? "urgent" : "warn"} title={`Only ${data.performance.reviewed} of ${data.performance.eligible} people have been reviewed`} action={<RemindBtn onClick={() => remind("Team reviews due", `Only ${coverage}% of the team has a review for ${monthLabel(p.period)}. Please finish your team reviews this week.`)}>Remind department heads</RemindBtn>}>{lowest ? `${lowest.department} is furthest behind (${lowest.reviewed} of ${lowest.total}). ` : ""}People who are never reviewed assume nobody notices their work.</Insight>}
      {coverage >= 80 && <Insight kind="good" title="Reviews are nearly complete">Department heads are giving feedback on time. Regular feedback is the cheapest way to keep good people.</Insight>}
      {weakest && strongest && weakest.name !== strongest.name && <Insight kind="info" title={`Strongest: ${strongest.name} (${strongest.value}). Weakest: ${weakest.name} (${weakest.value})`}>{weakest.value < 3.3 ? `${weakest.name} is the area to invest in. A short workshop or a clear expectation from heads usually lifts it.` : `Both are healthy; the gap is small.`}</Insight>}
      <Two>
        <Panel title="How the team rates on each quality" subtitle="Average out of 5, from department heads" delay={80}>
          <MeterRows rows={dims.map((d) => ({ label: d.name, value: d.value }))} max={5} format={(v) => v.toFixed(1)} goodFrom={4} urgentBelow={3} />
        </Panel>
        <Panel title="How ratings are spread" subtitle="Number of people at each overall rating" delay={140}>
          <Bars data={p.distribution.map((d) => ({ rating: `${d.rating} ★`, count: d.count }))} xKey="rating" series={[{ key: "count", name: "People", tone: "violet" }]} colorBy={(r) => (String(r.rating).startsWith("1") || String(r.rating).startsWith("2") ? "amber" : String(r.rating).startsWith("5") || String(r.rating).startsWith("4") ? "green" : "indigo")} height={210} />
        </Panel>
      </Two>
      <Two>
        <Panel title="Average rating over time" delay={100}>
          <Trend data={data.performance.trend.map((t) => ({ label: monthLabel(t.month), average: t.average }))} xKey="label" series={[{ key: "average", name: "Average rating", tone: "violet" }]} yDomain={[0, 5]} height={210} target={{ value: 3, label: "expected" }} />
        </Panel>
        <Panel title="Who has been reviewed, by department" subtitle="Share of people with a review this month" delay={160}>
          <MeterRows rows={p.coverage.map((c) => ({ label: c.department, value: c.percent, note: `${c.reviewed}/${c.total}` }))} max={100} format={(v) => `${v}%`} goodFrom={90} urgentBelow={30} />
        </Panel>
      </Two>
      {children}
    </Stack>
  );
}

/* ─────────────── Scores ─────────────── */
const BAND_TONE: Record<string, Tone> = { Excellent: "green", Good: "teal", "Needs attention": "amber", Concern: "rose" };
export function ScoresView({ scores, remind, children }: { scores: PerformanceRow[]; remind: Remind; children: ReactNode }) {
  const scored = scores.filter((s) => s.score !== null);
  const bands = useMemo(() => ["Excellent", "Good", "Needs attention", "Concern"].map((b) => ({ name: b, value: scored.filter((s) => s.band === b).length, tone: BAND_TONE[b] })), [scored]);
  const byDept = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const s of scored) m.set(s.department || "Unassigned", [...(m.get(s.department || "Unassigned") ?? []), s.score as number]);
    return [...m.entries()].map(([department, v]) => ({ department, score: Math.round(v.reduce((a, b) => a + b, 0) / v.length), people: v.length })).sort((a, b) => a.score - b.score);
  }, [scored]);
  const avg = scored.length ? Math.round(scored.reduce((s, r) => s + (r.score as number), 0) / scored.length) : 0;
  const concern = scored.filter((s) => s.band === "Concern"); const needs = scored.filter((s) => s.band === "Needs attention"); const stars = scored.filter((s) => s.band === "Excellent");
  const noData = scores.length - scored.length;
  if (scores.length === 0) return <Stack><Panel title="Performance scores"><p className="text-body text-muted-foreground">No scores yet this month.</p></Panel>{children}</Stack>;
  return (
    <Stack>
      <Grid>
        <Stat label="Company average score" value={avg} tone={avg >= 75 ? "green" : avg >= 55 ? "indigo" : "amber"} hint="out of 100" />
        <Stat label="Excellent" value={stars.length} tone="green" delay={60} hint="score 85 and above" />
        <Stat label="Need attention" value={needs.length} tone="amber" delay={120} />
        <Stat label="Concern" value={concern.length} tone={concern.length ? "rose" : "slate"} delay={180} hint={noData ? `${noData} not scored yet` : undefined} />
      </Grid>
      {concern.length > 0 && <Insight kind="urgent" title={`${concern.length} ${concern.length === 1 ? "person is" : "people are"} in the Concern band`} action={<RemindBtn onClick={() => remind("People who need support", `These people scored in the Concern band this month: ${concern.slice(0, 8).map((c) => `${c.name} (${c.department})`).join(", ")}. Please speak to each and tell me the plan.`)}>Ask their heads to act</RemindBtn>}>{concern.slice(0, 5).map((c) => c.name).join(", ")}{concern.length > 5 ? ` and ${concern.length - 5} more` : ""}. A low score is a reason for a kind conversation first: it is often about workload or something at home.</Insight>}
      {needs.length > 0 && <Insight kind="warn" title={`${needs.length} more ${needs.length === 1 ? "person needs" : "people need"} attention`}>A word now costs less than a resignation or a warning letter later.</Insight>}
      {stars.length > 0 && <Insight kind="good" title={`${stars.length} ${stars.length === 1 ? "person is" : "people are"} doing excellently`}>{stars.slice(0, 5).map((s) => s.name).join(", ")}{stars.length > 5 ? ` and ${stars.length - 5} more` : ""}. Recognition costs nothing and keeps the best people: a thank-you from you means a great deal.</Insight>}
      <Two>
        <Panel title="How the company is spread" subtitle="People in each band" delay={80}>
          <Donut data={bands} center={{ value: String(scored.length), label: "scored" }} />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">{bands.map((b) => <span key={b.name} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: TONE[b.tone].solid }} />{b.name} {b.value}</span>)}</div>
        </Panel>
        <Panel title="Average score by department" subtitle="Lowest first: where a conversation will help most" delay={140}>
          <MeterRows rows={byDept.map((d) => ({ label: d.department, value: d.score, note: ppl(d.people) }))} max={100} format={(v) => String(v)} goodFrom={75} urgentBelow={55} />
        </Panel>
      </Two>
      {children}
    </Stack>
  );
}

/* ─────────────── Contractors ─────────────── */
export function ContractorsView({ data, deep, remind, children }: { data: ManagementInsights; deep: ManagementDeep | null; remind: Remind; children: ReactNode }) {
  if (!deep) return <Wait />;
  const c = deep.contractors; const rows = c.perContractor;
  const settled = c.daysElapsed >= 7; // too early in the month to judge pace or absence
  const billed = rows.reduce((s, r) => s + r.billed, 0); const projected = rows.reduce((s, r) => s + r.projected, 0); const last = rows.reduce((s, r) => s + r.lastMonthBilled, 0);
  const manDays = rows.reduce((s, r) => s + r.manDays, 0); const ot = data.contractors.reduce((s, r) => s + r.otHours, 0);
  const projDelta = settled ? pct(projected, last) : null;
  const idle = settled ? rows.filter((r) => r.workers > 0 && r.manDays === 0) : [];
  const heavyOt = settled ? rows.filter((r) => r.otSharePct >= 20) : [];
  const left = c.daysInMonth - c.daysElapsed;
  return (
    <Stack>
      <Grid>
        <Stat label="Billed so far this month" value={billed} format={short} tone="indigo" hint={`${c.daysElapsed} of ${c.daysInMonth} days gone`} />
        <Stat label="Likely month-end bill" value={projected} format={short} delta={projDelta} goodWhen="down" tone="violet" delay={60} hint={`${left} days to go`} />
        <Stat label="Cost per man-day" value={manDays ? billed / manDays : 0} format={short} tone="teal" delay={120} hint={`${manDays} man-days so far`} />
        <Stat label="Overtime hours" value={ot} format={(x) => `${Math.round(x)} h`} tone={heavyOt.length ? "amber" : "sky"} delay={180} />
      </Grid>
      {projDelta !== null && projDelta >= 15 && <Insight kind="warn" title={`At this pace the contractor bill will be ${projDelta}% above last month (${short(projected)} against ${short(last)})`}>Ask whether the extra work is planned. It is easier to adjust mid-month than to dispute a bill after it arrives.</Insight>}
      {idle.length > 0 && <Insight kind="urgent" title={`${idle.map((r) => r.name).join(", ")} ${idle.length === 1 ? "has" : "have"} workers listed but no attendance this month`} action={<RemindBtn onClick={() => remind("Contractor with no attendance", `${idle.map((r) => r.name).join(", ")} have workers on the list and no punches recorded this month. Please confirm whether the workers are on site and the bill is right.`)}>Ask HR to check</RemindBtn>}>Make sure you are never billed for people who were not here.</Insight>}
      {heavyOt.length > 0 && <Insight kind="warn" title={`Overtime is a fifth or more of the bill for ${heavyOt.map((r) => `${r.name} (${r.otSharePct}%)`).join(", ")}`}>Overtime is paid at a higher rate. If this is regular, adding a worker is cheaper.</Insight>}
      {!settled && rows.length > 0 && <Insight kind="info" title={`Only ${c.daysElapsed} day${c.daysElapsed === 1 ? "" : "s"} into the month`}>Pace and overtime can be judged from the first week. The figures below fill in as attendance is recorded.</Insight>}
      {settled && !idle.length && !heavyOt.length && (projDelta === null || projDelta < 15) && rows.length > 0 && <Insight kind="good" title="Contractor spend is in line">Attendance is recorded for every contractor, overtime is modest and the bill is on track.</Insight>}
      <Two>
        <Panel title="Each contractor: so far, likely, and last month" subtitle="Rupees billed" delay={80}>
          <Bars data={rows.map((r) => ({ name: r.name, billed: r.billed, projected: r.projected, last: r.lastMonthBilled }))} xKey="name" series={[{ key: "last", name: "Last month", tone: "slate" }, { key: "billed", name: "So far", tone: "indigo" }, { key: "projected", name: "Likely month-end", tone: "violet" }]} format={short} legend />
        </Panel>
        <Panel title="Total bill, last six months" subtitle="All contractors together" delay={140}>
          <Trend data={c.trend.map((t) => ({ label: monthLabel(t.month), billed: t.billed }))} xKey="label" series={[{ key: "billed", name: "Billed", tone: "teal" }]} format={short} />
        </Panel>
      </Two>
      <Panel title="Value for money, contractor by contractor" subtitle={`Days each listed worker has actually worked in ${c.daysElapsed} days. A low number means paying for people who are not here.`} delay={100}>
        <MeterRows rows={rows.map((r) => ({ label: r.name, value: r.daysPerWorker, note: `${r.workers} worker${r.workers === 1 ? "" : "s"} · ${short(r.costPerManDay)} a day · OT ${r.otSharePct}%` }))} max={Math.max(c.daysElapsed, 1)} format={(v) => `${v} days`} goodFrom={c.daysElapsed * 0.7} urgentBelow={c.daysElapsed * 0.3} />
      </Panel>
      {children}
    </Stack>
  );
}

/* ─────────────── Policy changes ─────────────── */
const plain = (key: string) => key.split(".").slice(1).join(" ").replace(/_/g, " ");
type Batch = { batchId: string; changedAt: string; changedBy: string | null; changes: { key: string; label: string | null; previous: unknown; next: unknown }[] };
export function PolicyView({ children }: { children: (batches: Batch[]) => ReactNode }) {
  const [batches, setBatches] = useState<Batch[] | null>(null);
  useEffect(() => { hrmsApi.getPolicyChanges().then((r) => setBatches(r.batches ?? [])).catch(() => setBatches([])); }, []);
  if (batches === null) return <Wait />;
  if (batches.length === 0) return <Stack><Panel title="Policy changes"><p className="text-body text-muted-foreground">No policy has been changed yet.</p></Panel></Stack>;
  const now = Date.now();
  const ageDays = Math.floor((now - new Date(batches[0].changedAt).getTime()) / 86_400_000);
  const recent = batches.filter((b) => now - new Date(b.changedAt).getTime() < 7 * 86_400_000);
  const month = (b: Batch) => b.changedAt.slice(0, 7);
  const monthMap = new Map<string, number>();
  for (const b of batches) monthMap.set(month(b), (monthMap.get(month(b)) ?? 0) + b.changes.length);
  const perMonth = [...monthMap.entries()].sort().slice(-8).map(([m, n]) => ({ label: monthLabel(m), changes: n }));
  const keyMap = new Map<string, number>(); const whoMap = new Map<string, number>();
  for (const b of batches) { whoMap.set(b.changedBy ?? "HR", (whoMap.get(b.changedBy ?? "HR") ?? 0) + b.changes.length); for (const c of b.changes) keyMap.set(c.label ?? plain(c.key), (keyMap.get(c.label ?? plain(c.key)) ?? 0) + 1); }
  const topKeys = [...keyMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const who = [...whoMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const repeat = topKeys.filter(([, n]) => n >= 3);
  const total = batches.reduce((s, b) => s + b.changes.length, 0);
  return (
    <Stack>
      <Grid cols={3}>
        <Stat label="Last change" value={ageDays} format={(x) => (Math.round(x) === 0 ? "Today" : days(Math.round(x)) + " ago")} tone={ageDays <= 3 ? "amber" : "teal"} hint={`by ${batches[0].changedBy ?? "HR"}`} />
        <Stat label="Changes in last 7 days" value={recent.reduce((s, b) => s + b.changes.length, 0)} tone={recent.length >= 3 ? "amber" : "indigo"} delay={60} />
        <Stat label="Changes on record" value={total} tone="violet" delay={120} hint={`${batches.length} saves`} />
      </Grid>
      {recent.length >= 3 && <Insight kind="warn" title={`Policy was saved ${recent.length} times in the last week`}>Frequent changes confuse staff, and pay or attendance rules that move often feel unfair. Settle the rule, tell people once, and leave it for a month.</Insight>}
      {repeat.length > 0 && <Insight kind="info" title={`${repeat[0][0]} has been changed ${repeat[0][1]} times`}>A setting that keeps being adjusted usually means the rule itself is not right yet. Decide the intent, then fix it properly.</Insight>}
      {recent.length === 0 && <Insight kind="good" title={`Policy has been steady for ${days(ageDays)}`}>Stable rules build trust: people know where they stand.</Insight>}
      <Two>
        <Panel title="Changes, month by month" delay={80}><Bars data={perMonth} xKey="label" series={[{ key: "changes", name: "Settings changed", tone: "indigo" }]} height={210} /></Panel>
        <Panel title="Most changed settings" delay={140}><MeterRows rows={topKeys.map(([label, value]) => ({ label, value }))} format={(v) => `${v}×`} /></Panel>
      </Two>
      <Panel title="Who makes the changes" delay={100}><MeterRows rows={who.map(([label, value]) => ({ label, value }))} format={(v) => String(v)} /></Panel>
      {children(batches)}
    </Stack>
  );
}

/* ─────────────── Smaller views: grace, defaulters, issues ─────────────── */
export function IssuesInsight({ data, remind }: { data: ManagementInsights; remind: Remind }) {
  const list = data.openIssues; if (!list.length) return <Insight kind="good" title="No open issues">Nobody is waiting on an answer. That is worth saying thank you for.</Insight>;
  const buckets = [{ name: "Under 3 days", min: 0, max: 3 }, { name: "3 to 7 days", min: 3, max: 7 }, { name: "A week to 2 weeks", min: 7, max: 14 }, { name: "Over 2 weeks", min: 14, max: 9999 }].map((b) => ({ name: b.name, count: list.filter((i) => i.ageDays >= b.min && i.ageDays < b.max).length }));
  const cats = new Map<string, number>(); for (const i of list) cats.set(i.category, (cats.get(i.category) ?? 0) + 1);
  const overdue = list.filter((i) => i.overdue).length;
  return (
    <Stack>
      {overdue > 0 && <Insight kind="urgent" title={`${overdue} issue${overdue === 1 ? " is" : "s are"} past the deadline`} action={<RemindBtn onClick={() => remind("Overdue issues", `${overdue} employee issues are past their deadline. Please resolve them today and add a note for each person.`)} />}>Someone raised these because it matters to them. A reply, even "we are working on it", changes how they feel about the company.</Insight>}
      <Two>
        <Panel title="How long issues have waited" delay={60}><Bars data={buckets} xKey="name" series={[{ key: "count", name: "Issues", tone: "amber" }]} colorBy={(r) => (String(r.name).startsWith("Over") ? "rose" : String(r.name).startsWith("A week") ? "amber" : "indigo")} height={210} /></Panel>
        <Panel title="What they are about" delay={120}><MeterRows rows={[...cats.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))} format={(v) => String(v)} /></Panel>
      </Two>
    </Stack>
  );
}

export function DefaultersInsight({ data }: { data: ManagementInsights }) {
  const list = data.defaulters; if (!list.length) return <Insight kind="good" title="Nobody is a repeat late-comer">Punctuality is healthy across the company.</Insight>;
  const byDept = new Map<string, number>(); for (const d of list) byDept.set(d.department, (byDept.get(d.department) ?? 0) + 1);
  const worst = [...byDept.entries()].sort((a, b) => b[1] - a[1])[0];
  return (
    <Stack>
      <Insight kind="warn" title={`${list.length} people keep arriving late, most in ${worst[0]} (${worst[1]})`}>Start with a private conversation. Repeated lateness is often a transport or home problem a small shift change can fix.</Insight>
      <Panel title="Repeat late-comers by department" delay={60}><Bars data={[...byDept.entries()].map(([department, count]) => ({ department, count }))} xKey="department" series={[{ key: "count", name: "People", tone: "amber" }]} height={200} /></Panel>
    </Stack>
  );
}
