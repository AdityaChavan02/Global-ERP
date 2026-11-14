import { Badge } from "../ui/badge";
import { PerformanceRow, ScoreFormulaPart } from "../../services/hrmsApi";

const BAND_VARIANT = { Excellent: "success", Good: "success", "Needs attention": "warning", Concern: "critical" } as const;

export function ScoreBadge({ row }: { row?: PerformanceRow | null }) {
  if (!row || row.score === null) return <Badge variant="secondary">{row?.basis === "too early" ? "Too early" : row?.basis === "no punches" ? "No punches" : "No data"}</Badge>;
  return (
    <Badge variant={BAND_VARIANT[row.band ?? "Good"]}>
      {row.score} · {row.band}
    </Badge>
  );
}

/** Every part of the number, so the score explains itself. */
export function ScoreBreakdown({ row, formula }: { row: PerformanceRow; formula?: ScoreFormulaPart[] }) {
  const f = row.facts;
  const parts: [string, number | null, string][] = [
    ["Attendance", row.components.attendance, `${f.present} present, ${f.halfDays} half-day, ${f.leave} leave, ${f.absent} absent`],
    ["Punctuality", row.components.punctuality, `${f.late} late of ${f.present} days present`],
    ["Full days", row.components.fullDays, `${f.shortDays} short-hours of ${f.present} days present`],
    ["Department head review", row.components.review, f.reviews ? `${f.reviews} review(s) this month` : "No review yet, so it is left out"],
  ];
  return (
    <div className="space-y-2">
      {parts.map(([label, value, why], i) => (
        <div key={label} className="flex items-center justify-between gap-4 text-body">
          <div>
            <span className="text-foreground">{label}</span>
            <span className="text-caption text-muted-foreground"> {formula?.[i] ? `(${formula[i].weight}%)` : ""} {why}</span>
          </div>
          <span className="tabular font-semibold">{value === null ? "-" : value}</span>
        </div>
      ))}
      <div className="text-caption text-muted-foreground pt-1">
        {row.basis === "attendance only" ? "Worked out from attendance only, because there is no review for the month. " : ""}
        The score is advice for a person to act on. It never changes pay or attendance by itself.
      </div>
    </div>
  );
}

export function FormulaNote({ formula }: { formula: ScoreFormulaPart[] }) {
  return (
    <div className="rounded-field border border-border p-4 text-caption text-muted-foreground space-y-1">
      <div className="text-overline">How the score is worked out (0 to 100)</div>
      {formula.map((p) => (
        <div key={p.key}><span className="text-foreground font-medium">{p.label} {p.weight}%:</span> {p.how}</div>
      ))}
      <div>Bands: 85 and above Excellent, 70 to 84 Good, 55 to 69 Needs attention, below 55 Concern. Contract workers are not scored.</div>
    </div>
  );
}
