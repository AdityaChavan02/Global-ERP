import { useEffect, useState } from "react";
import { Card, CardContent } from "../ui/card";
import { hrmsApi, PerformanceRow, ScoreFormulaPart } from "../../services/hrmsApi";
import { ScoreBadge, ScoreBreakdown } from "./ScoreParts";
import { useIsMobile } from "../ui/use-mobile";


/** The person's own score this month, with every part of it, so nothing about them is hidden from them. */
export default function MyScoreCard() {
  const [row, setRow] = useState<PerformanceRow | null | undefined>(undefined);
  const [formula, setFormula] = useState<ScoreFormulaPart[]>([]);
  useEffect(() => {
    hrmsApi.getMyPerformance().then((r) => { setRow(r.data ?? null); setFormula(r.formula ?? []); }).catch(() => setRow(null));
  }, []);
  const phone = useIsMobile();
  if (!row) return null; // no employee record, contract worker, or not loaded: nothing to show
  if (phone) {
    // Short form: the score and four bars. The full working stays on the big screen.
    const parts: [string, number | null][] = [["Attendance", row.components.attendance], ["On time", row.components.punctuality], ["Full days", row.components.fullDays], ["Review", row.components.review]];
    return (
      <div className="m-card mb-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-caption text-muted-foreground">My score this month</div>
            <div className="text-display font-bold leading-tight tabular">{row.score ?? "-"}<span className="text-body font-normal text-muted-foreground"> /100</span></div>
          </div>
          <ScoreBadge row={row} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          {parts.map(([label, value]) => (
            <div key={label}>
              <div className="flex justify-between text-caption"><span className="text-muted-foreground">{label}</span><span className="font-semibold tabular">{value ?? "-"}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, value ?? 0)}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Card className="mb-8">
      <CardContent className="pt-6">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <div className="text-overline text-muted-foreground">My performance score this month</div>
            <div className="text-display font-bold tabular mt-1">{row.score ?? "-"}<span className="text-body text-muted-foreground"> / 100</span></div>
          </div>
          <ScoreBadge row={row} />
        </div>
        <ScoreBreakdown row={row} formula={formula} />
      </CardContent>
    </Card>
  );
}
