import { useEffect, useState } from "react";
import { Card, CardContent } from "../ui/card";
import { hrmsApi, PerformanceRow, ScoreFormulaPart } from "../../services/hrmsApi";
import { ScoreBadge, ScoreBreakdown } from "./ScoreParts";

/** The person's own score this month, with every part of it, so nothing about them is hidden from them. */
export default function MyScoreCard() {
  const [row, setRow] = useState<PerformanceRow | null | undefined>(undefined);
  const [formula, setFormula] = useState<ScoreFormulaPart[]>([]);
  useEffect(() => {
    hrmsApi.getMyPerformance().then((r) => { setRow(r.data ?? null); setFormula(r.formula ?? []); }).catch(() => setRow(null));
  }, []);
  if (!row) return null; // no employee record, contract worker, or not loaded: nothing to show
  return (
    <Card className="mb-8">
      <CardContent className="pt-6">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <div className="text-overline text-muted-foreground">My performance score this month</div>
            <div className="text-5xl font-bold tabular mt-1">{row.score ?? "-"}<span className="text-body text-muted-foreground"> / 100</span></div>
          </div>
          <ScoreBadge row={row} />
        </div>
        <ScoreBreakdown row={row} formula={formula} />
      </CardContent>
    </Card>
  );
}
