import Loader from "../ui/loader";
import { RowActions } from "../ui/row-actions";
import { useIsMobile } from "../ui/use-mobile";
import { PencilLine } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Label } from "../ui/label";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { hrmsApi, TeamReviewRow, ScoreFormulaPart } from "../../services/hrmsApi";
import { ScoreBadge, ScoreBreakdown, FormulaNote } from "./ScoreParts";

const CRITERIA: { key: "quality" | "ownership" | "teamwork" | "initiative"; label: string; hint: string }[] = [
  { key: "quality", label: "Quality of work", hint: "Accuracy and finish" },
  { key: "ownership", label: "Ownership", hint: "Reliability, finishes what they start" },
  { key: "teamwork", label: "Teamwork", hint: "Helps others, communicates" },
  { key: "initiative", label: "Initiative", hint: "Improves things without being asked" },
];

/** A department head's monthly review of their team. Four ratings and a note, written by a person. */
export default function TeamReviews() {
  const [rows, setRows] = useState<TeamReviewRow[] | null>(null);
  const [period, setPeriod] = useState("");
  const [editing, setEditing] = useState<TeamReviewRow | null>(null);
  const [vals, setVals] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [formula, setFormula] = useState<ScoreFormulaPart[]>([]);
  const phone = useIsMobile();


  const load = useCallback(() => {
    hrmsApi.listTeamReviews().then((r) => { setRows(r.data ?? []); setPeriod(r.period); setFormula(r.formula ?? []); }).catch(() => setRows([]));
  }, []);
  useEffect(() => load(), [load]);

  function open(r: TeamReviewRow) {
    setEditing(r);
    setVals(r.review ? { quality: r.review.quality, ownership: r.review.ownership, teamwork: r.review.teamwork, initiative: r.review.initiative } : {});
    setComment(r.review?.comment ?? "");
  }
  async function save() {
    if (!editing) return;
    if (CRITERIA.some((c) => !vals[c.key])) return notify.error("Give each of the four ratings.");
    setSaving(true);
    try {
      await hrmsApi.saveReview({ employeeId: editing.EMPNO, period, quality: vals.quality, ownership: vals.ownership, teamwork: vals.teamwork, initiative: vals.initiative, comment });
      notify.success("Review saved.");
      setEditing(null);
      load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save the review.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageContainer title="Team Reviews">
      {phone && (
        <ul className="space-y-2">
          {rows === null && <li><Loader /></li>}
          {rows?.length === 0 && <li className="py-6 text-center text-muted-foreground">No one on your team to review.</li>}
          {rows?.map((r) => (
            <li key={r.EMPNO} className="m-card flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold">{r.name}</div>
                <div className="truncate text-[12px] text-muted-foreground">{r.designation ?? "-"} · {r.review ? "Reviewed" : "Not reviewed"}</div>
              </div>
              <ScoreBadge row={r.computed} />
              <RowActions moreActions={[{ kind: "custom", write: true, icon: PencilLine, label: r.review ? "Edit review" : "Review", onClick: () => open(r) }]} />
            </li>
          ))}
        </ul>
      )}
      <div className={phone ? "hidden" : ""}>
      <p className="text-body text-muted-foreground mb-6 max-w-2xl">

        Rate each person on your team for {period || "this month"}: four things out of 5, and a note. Senior management reads these. You can change a review until the month ends.
      </p>
      {formula.length > 0 && <div className="mb-6"><FormulaNote formula={formula} /></div>}
      <Card className="border-border">
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Name</TableHead><TableHead>Designation</TableHead><TableHead>Review</TableHead><TableHead>Score from the numbers</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {rows === null && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Loading...</TableCell></TableRow>}
              {rows?.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No one on your team to review.</TableCell></TableRow>}
              {rows?.map((r) => (
                <TableRow key={r.EMPNO}>
                  <TableCell className="font-medium text-foreground">{r.name}<div className="text-caption text-muted-foreground">{r.department}</div></TableCell>
                  <TableCell className="text-muted-foreground">{r.designation ?? "-"}</TableCell>
                  <TableCell>
                    {r.review ? <Badge variant="success">Reviewed, {((r.review.quality + r.review.ownership + r.review.teamwork + r.review.initiative) / 4).toFixed(1)} / 5</Badge> : <Badge variant="secondary">Not reviewed</Badge>}
                  </TableCell>
                  <TableCell><ScoreBadge row={r.computed} /></TableCell>

                  <TableCell className="text-right"><Button write size="xs" variant="outline" onClick={() => open(r)}>{r.review ? "Edit" : "Review"}</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      </div>

      <Dialog open={!!editing}
 onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Review {editing?.name}, {period}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {editing?.computed && editing.computed.score !== null && (
              <div className="rounded-field border border-border p-3">
                <div className="flex items-center justify-between mb-2"><span className="text-overline text-muted-foreground">Score from the numbers</span><ScoreBadge row={editing.computed} /></div>
                <ScoreBreakdown row={editing.computed} formula={formula} />
              </div>
            )}
            {CRITERIA.map((c) => (
              <div key={c.key} className="flex items-center justify-between gap-4">
                <div>
                  <Label className="text-body">{c.label}</Label>
                  <div className="text-caption text-muted-foreground">{c.hint}</div>
                </div>
                <Select value={vals[c.key] ? String(vals[c.key]) : undefined} onValueChange={(v) => setVals((p) => ({ ...p, [c.key]: Number(v) }))}>
                  <SelectTrigger className="w-28"><SelectValue placeholder="Rate" /></SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>{n}{n === 1 ? " (low)" : n === 5 ? " (high)" : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
            <div>
              <Label className="text-caption mb-1 block">Note (optional)</Label>
              <textarea className="w-full min-h-20 rounded-field border border-border bg-input-background p-2 text-body" value={comment} onChange={(e) => setComment(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button write disabled={saving} onClick={save} className="text-white">Save review</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
