import Loader from "../ui/loader";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { notify } from "../ui/notify";
import { hrmsApi, TeamReviewRow, ScoreFormulaPart } from "../../services/hrmsApi";
import { request } from "../../services/apiClient";
import { getCurrentUser, isSenior } from "../../utils/auth";
import { ScoreBadge, ScoreBreakdown, FormulaNote } from "./ScoreParts";

const CRITERIA: { key: "quality" | "ownership" | "teamwork" | "initiative"; label: string; hint: string }[] = [
  { key: "quality", label: "Quality of work", hint: "Accuracy and finish" },
  { key: "ownership", label: "Ownership", hint: "Reliability, finishes what they start" },
  { key: "teamwork", label: "Teamwork", hint: "Helps others, communicates" },
  { key: "initiative", label: "Initiative", hint: "Improves things without being asked" },
];

// Optional ratings and the target record. Written by a person; they do not change the average or the score.
const EXTRA: { key: "discipline" | "behaviour"; label: string; hint: string }[] = [
  { key: "discipline", label: "Discipline", hint: "Follows rules and safety" },
  { key: "behaviour", label: "Behaviour", hint: "Conduct with people" },
];
const RESULTS = [["MET", "Met"], ["PARTLY", "Partly"], ["NOT_MET", "Not met"]] as const;
const resultName = (v?: string | null) => RESULTS.find(([k]) => k === v)?.[1] ?? "";

interface Extras { discipline?: number | null; behaviour?: number | null; target?: string | null; targetResult?: string | null; achieved?: string | null }
export interface WrittenReview extends Extras {
  id: string; period: string; quality: number; ownership: number; teamwork: number; initiative: number; comment: string | null; writtenOn: string; reviewer: string;
}
export const average = (r: { quality: number; ownership: number; teamwork: number; initiative: number }) => (r.quality + r.ownership + r.teamwork + r.initiative) / 4;
export const monthName = (period: string) => new Date(`${period}-01T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const written = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** One earlier review, closed to a line: the date it was written on the left, its score on the right. */
export function ReviewLine({ r, who }: { r: WrittenReview; who?: boolean }) {
  return (
    <details className="group rounded-field border border-border bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-foreground">{written(r.writtenOn)}</span>
          <span className="block truncate text-caption text-muted-foreground">{who ? `${r.reviewer} · ` : ""}{monthName(r.period)}</span>
        </span>
        <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">{average(r).toFixed(1)} <span className="text-caption font-normal text-muted-foreground">/ 5</span></span>
      </summary>
      <div className="space-y-1.5 border-t border-border px-3 py-3">
        {CRITERIA.map((c) => (
          <div key={c.key} className="flex items-center justify-between text-body"><span className="text-foreground">{c.label}</span><span className="font-semibold tabular-nums">{r[c.key]}</span></div>
        ))}
        {EXTRA.filter((c) => r[c.key]).map((c) => (
          <div key={c.key} className="flex items-center justify-between text-body"><span className="text-foreground">{c.label}</span><span className="font-semibold tabular-nums">{r[c.key]}</span></div>
        ))}
        {(r.target || r.achieved) && (
          <div className="space-y-0.5 rounded-field bg-muted/40 p-2 text-caption">
            {r.target && <p className="whitespace-pre-wrap text-foreground"><span className="text-muted-foreground">Target: </span>{r.target}{r.targetResult ? ` (${resultName(r.targetResult)})` : ""}</p>}
            {r.achieved && <p className="whitespace-pre-wrap text-foreground"><span className="text-muted-foreground">Achieved: </span>{r.achieved}</p>}
          </div>
        )}
        {r.comment && <p className="whitespace-pre-wrap pt-1 text-caption text-muted-foreground">{r.comment}</p>}
        {!who && <p className="pt-1 text-caption text-muted-foreground">Written by {r.reviewer}</p>}
      </div>
    </details>
  );
}

/** How the ratings and targets have moved over the reviews so far, oldest on the left. Counts what people wrote; nothing is worked out beyond that. */
export function Trend({ reviews }: { reviews: WrittenReview[] }) {
  const rows = [...reviews].sort((a, b) => a.period.localeCompare(b.period)).slice(-12);
  const count = (k: string) => rows.filter((r) => r.targetResult === k).length;
  const set = count("MET") + count("PARTLY") + count("NOT_MET");
  if (rows.length < 2 && !set) return null;
  return (
    <div className="space-y-2 rounded-card border border-border bg-card p-3">
      {rows.length > 1 && (
        <div className="flex h-20 items-end gap-1.5" role="img" aria-label={rows.map((r) => `${monthName(r.period)} ${average(r).toFixed(1)}`).join(", ")}>
          {rows.map((r) => (
            <div key={r.id} className="flex h-full min-w-0 max-w-10 flex-1 flex-col items-center justify-end" title={`${monthName(r.period)}: ${average(r).toFixed(1)} / 5`}>
              <span className="text-[10px] tabular-nums text-muted-foreground">{average(r).toFixed(1)}</span>
              <div className="w-full rounded-t bg-primary" style={{ height: `${(average(r) / 5) * 60}%` }} />
              <span className="text-[10px] text-muted-foreground">{new Date(`${r.period}-01T12:00:00`).toLocaleDateString("en-GB", { month: "short" })}</span>
            </div>
          ))}
        </div>
      )}
      {set > 0 && <p className="text-caption text-foreground">Targets: <b>{count("MET")}</b> met · <b>{count("PARTLY")}</b> partly · <b>{count("NOT_MET")}</b> not met</p>}
    </div>
  );
}

/** Five small numbered buttons for one rating. */
function Rating({ label, value, onPick }: { label: string; value?: number; onPick: (n: number) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onPick(n)}
          className={`flex h-9 w-9 items-center justify-center rounded-full border text-body font-semibold tabular-nums transition-colors ${value === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground active:bg-muted"}`}>
          {n}
        </button>
      ))}
    </div>
  );
}

function ReviewPanel({ row, period, formula, onClose, onSaved }: { row: TeamReviewRow; period: string; formula: ScoreFormulaPart[]; onClose: () => void; onSaved: () => void }) {
  const [vals, setVals] = useState<Record<string, number>>(row.review ? { quality: row.review.quality, ownership: row.review.ownership, teamwork: row.review.teamwork, initiative: row.review.initiative } : {});
  const [comment, setComment] = useState(row.review?.comment ?? "");
  const old = row.review as Extras | null;
  const [more, setMore] = useState({ discipline: old?.discipline ?? 0, behaviour: old?.behaviour ?? 0, target: old?.target ?? "", targetResult: old?.targetResult ?? "", achieved: old?.achieved ?? "" });
  const put = (k: keyof typeof more, v: string | number) => setMore((p) => ({ ...p, [k]: v }));
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<WrittenReview[] | null>(null);
  const senior = isSenior(getCurrentUser());
  const thisOne = (row.review as unknown as { id?: string } | null)?.id;

  useEffect(() => {
    request<{ data: WrittenReview[] }>(`/performance/history/${encodeURIComponent(row.EMPNO)}${senior ? "/senior" : ""}`)
      .then((r) => setHistory((r.data ?? []).filter((h) => h.id !== thisOne))).catch(() => setHistory([]));
  }, [row.EMPNO, senior, thisOne]);

  async function save() {
    if (CRITERIA.some((c) => !vals[c.key])) return notify.error("Give each of the four ratings.");
    setSaving(true);
    try {
      await hrmsApi.saveReview({ employeeId: row.EMPNO, period, quality: vals.quality, ownership: vals.ownership, teamwork: vals.teamwork, initiative: vals.initiative, comment, ...more });
      notify.success("Review saved.");
      onSaved();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save the review.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-6">
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
      </div>
      <header className="-mt-2">
        <p className="text-overline text-muted-foreground">Review for {monthName(period)}</p>
        <h2 className="text-xl font-semibold text-foreground">{row.name}</h2>
        <p className="text-caption text-muted-foreground">{[row.designation, row.department].filter(Boolean).join(" · ")}</p>
      </header>

      <section className="rounded-card border border-border bg-card px-4">
        {CRITERIA.map((c, i) => (
          <div key={c.key} className={`flex items-center justify-between gap-3 py-3.5 ${i ? "border-t border-border" : ""}`}>
            <div className="min-w-0">
              <div className="whitespace-nowrap text-[16px] font-semibold leading-tight text-foreground">{c.label}</div>
              <div className="mt-0.5 text-[12px] leading-snug text-muted-foreground">{c.hint}</div>
            </div>
            <Rating label={c.label} value={vals[c.key]} onPick={(n) => setVals((p) => ({ ...p, [c.key]: n }))} />
          </div>
        ))}
        <p className="flex justify-between border-t border-border py-2 text-[11px] text-muted-foreground"><span>1 low</span><span>5 high</span></p>
      </section>

      <section className="rounded-card border border-border bg-card px-4">
        <h3 className="pt-3 text-label font-semibold text-foreground">Conduct <span className="font-normal text-muted-foreground">(optional)</span></h3>
        {EXTRA.map((c, i) => (
          <div key={c.key} className={`flex items-center justify-between gap-3 py-3 ${i ? "border-t border-border" : ""}`}>
            <div className="min-w-0">
              <div className="text-body font-semibold text-foreground">{c.label}</div>
              <div className="text-[12px] leading-snug text-muted-foreground">{c.hint}</div>
            </div>
            <Rating label={c.label} value={more[c.key]} onPick={(n) => put(c.key, more[c.key] === n ? 0 : n)} />
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-card border border-border bg-card p-4">
        <h3 className="text-label font-semibold text-foreground">Target and output <span className="font-normal text-muted-foreground">(optional)</span></h3>
        <label className="block space-y-1"><span className="text-caption text-muted-foreground">Target for the month</span>
          <textarea className="min-h-16 w-full rounded-field border border-border bg-input-background p-3 text-body" value={more.target} onChange={(e) => put("target", e.target.value)} /></label>
        <label className="block space-y-1"><span className="text-caption text-muted-foreground">What was achieved</span>
          <textarea className="min-h-16 w-full rounded-field border border-border bg-input-background p-3 text-body" value={more.achieved} onChange={(e) => put("achieved", e.target.value)} /></label>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Target result">
          {RESULTS.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={more.targetResult === k} onClick={() => put("targetResult", more.targetResult === k ? "" : k)}
              className={`h-9 rounded-full border text-label font-semibold ${more.targetResult === k ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground"}`}>{label}</button>
          ))}
        </div>
      </section>

      <label className="block space-y-1">
        <span className="text-caption text-muted-foreground">Note (optional)</span>
        <textarea className="min-h-24 w-full rounded-field border border-border bg-input-background p-3 text-body" value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button write disabled={saving} onClick={save}>{saving ? "Saving..." : "Save review"}</Button>
      </div>

      {row.computed && row.computed.score !== null && (
        <details className="group rounded-card border border-border bg-card">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 [&::-webkit-details-marker]:hidden">
            <span className="text-label font-semibold text-foreground">Score from the numbers</span>
            <span className="flex items-center gap-2"><ScoreBadge row={row.computed} /><ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" /></span>
          </summary>
          <div className="border-t border-border p-4"><ScoreBreakdown row={row.computed} formula={formula} /></div>
        </details>
      )}

      <section className="space-y-2">
        <h3 className="text-label font-semibold text-foreground">Earlier reviews{history ? ` (${history.length})` : ""}</h3>
        {history === null && <p className="text-caption text-muted-foreground">Loading...</p>}
        {history?.length === 0 && <p className="rounded-field border border-dashed border-border p-4 text-center text-caption text-muted-foreground">No earlier review.</p>}
        {history && <Trend reviews={history} />}
        {history?.map((h) => <ReviewLine key={h.id} r={h} />)}
      </section>
    </div>
  );
}

/** A department head's monthly review of their team. Four ratings and a note, written by a person. */
export default function TeamReviews() {
  const [rows, setRows] = useState<TeamReviewRow[] | null>(null);
  const [period, setPeriod] = useState("");
  const [editing, setEditing] = useState<TeamReviewRow | null>(null);
  const [formula, setFormula] = useState<ScoreFormulaPart[]>([]);

  const load = useCallback(() => {
    hrmsApi.listTeamReviews().then((r) => { setRows(r.data ?? []); setPeriod(r.period); setFormula(r.formula ?? []); }).catch(() => setRows([]));
  }, []);
  useEffect(() => load(), [load]);

  // Reviewing one person is a page of its own: nobody else's name is on it.
  if (editing) {
    return (
      <PageContainer title="Review">
        <ReviewPanel key={editing.EMPNO} row={editing} period={period} formula={formula} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Team Reviews">
      <div className="mx-auto max-w-3xl space-y-3">
        {period && <p className="text-label font-semibold text-foreground">{monthName(period)}</p>}
        {rows === null && <Loader />}
        {rows?.length === 0 && <p className="py-6 text-center text-muted-foreground">No one on your team to review.</p>}
        <ul className="grid gap-2 md:grid-cols-2">
          {rows?.map((r) => (
            <li key={r.EMPNO}>
              <button type="button" onClick={() => setEditing(r)} className="flex min-h-16 w-full items-center gap-3 rounded-card border border-border bg-card px-4 py-3 text-left hover:bg-muted/50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-foreground">{r.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{[r.designation, r.department].filter(Boolean).join(" · ") || "-"}</span>
                </span>
                {r.review
                  ? <Badge variant="success">{average(r.review).toFixed(1)} / 5</Badge>
                  : <Badge variant="secondary">Not reviewed</Badge>}
                <ScoreBadge row={r.computed} />
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {formula.length > 0 && <details className="rounded-card border border-border bg-card"><summary className="min-h-12 cursor-pointer px-4 py-3 text-label font-semibold text-foreground">How the score from the numbers is worked out</summary><div className="p-3"><FormulaNote formula={formula} /></div></details>}
      </div>
    </PageContainer>
  );
}
