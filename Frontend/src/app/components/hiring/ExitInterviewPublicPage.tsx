import { useEffect, useState } from "react";
import { useParams } from "react-router";
import PublicFormShell from "../recruitment/PublicFormShell";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { publicHiringApi } from "../../services/hiringApi";

const REASONS = [
  "Better career opportunity", "Higher education", "Higher compensation", "Relocation",
  "Personal reasons", "Work environment", "Career growth", "Health reasons", "Other",
];
const FEEDBACK_ROWS = [
  "Job role and responsibilities", "Reporting manager", "Work environment", "Team cooperation",
  "Learning and development", "Career growth opportunities", "Compensation and benefits", "HR support",
];
const RATINGS = ["Excellent", "Good", "Average", "Poor"];

export default function ExitInterviewPublicPage() {
  const { token = "" } = useParams();
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [emp, setEmp] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const [reasons, setReasons] = useState<string[]>([]);
  const [ratings, setRatings] = useState<Record<string, string>>({});
  const [f, setF] = useState<Record<string, string>>({
    reasonOther: "", enjoyedMost: "", factorsInfluencing: "", improvements: "",
    wouldRejoin: "", wouldRecommend: "", additionalComments: "",
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    let alive = true;
    publicHiringApi.getExitInterview(token)
      .then((r) => {
        if (!alive) return;
        if (!r.success) { setState("error"); setError(r.error ?? null); return; }
        setEmp(r.form.employeeName);
        setState(r.form.submitted ? "submitted" : "ready");
      })
      .catch(() => { if (alive) { setState("error"); setError("Could not load the form."); } });
    return () => { alive = false; };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await publicHiringApi.submitExitInterview(token, { ...f, reasons, ratings });
      if (r.success) setState("submitted");
      else setError(r.error ?? "Could not submit the form.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const toggleReason = (r: string) =>
    setReasons((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));

  return (
    <PublicFormShell title="Exit Interview" subtitle={emp || undefined} state={state} errorMessage={error}>
      <form onSubmit={submit} className="space-y-5">
        <section className="space-y-2">
          <h2 className="text-overline text-primary">Reason for leaving</h2>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {REASONS.map((r) => (
              <label key={r} className="flex items-center gap-2 text-caption">
                <input type="checkbox" checked={reasons.includes(r)} onChange={() => toggleReason(r)} /> {r}
              </label>
            ))}
          </div>
          {reasons.includes("Other") && (
            <input value={f.reasonOther} onChange={set("reasonOther")} placeholder="Please specify" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-overline text-primary">Your feedback</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead><tr className="text-overline text-muted-foreground">
                <th className="text-left font-medium py-1.5">Area</th>
                {RATINGS.map((r) => <th key={r} className="px-2 py-1.5 text-center font-medium">{r}</th>)}
              </tr></thead>
              <tbody>
                {FEEDBACK_ROWS.map((row) => (
                  <tr key={row} className="border-t border-border">
                    <td className="py-1.5 text-foreground">{row}</td>
                    {RATINGS.map((r) => (
                      <td key={r} className="text-center px-2 py-1.5">
                        <input type="radio" name={`r-${row}`} checked={ratings[row] === r} onChange={() => setRatings((p) => ({ ...p, [row]: r }))} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Feedback and suggestions</h2>
          {[
            ["enjoyedMost", "What did you enjoy most about working at Sukhakarta Gen. Engg Cluster Private Limited?"],
            ["factorsInfluencing", "What factors influenced your decision to leave?"],
            ["improvements", "What improvements would you recommend?"],
            ["additionalComments", "Additional comments"],
          ].map(([k, label]) => (
            <div key={k} className="space-y-1">
              <Label className="text-caption">{label}</Label>
              <textarea value={f[k]} onChange={set(k)} rows={2} className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-caption">Would you consider rejoining Sukhakarta Gen. Engg Cluster Private Limited?</Label>
              <div className="flex gap-4 text-caption pt-1">
                {["Yes", "No", "Maybe"].map((o) => (
                  <label key={o} className="flex items-center gap-1.5">
                    <input type="radio" name="rejoin" checked={f.wouldRejoin === o} onChange={() => setF((p) => ({ ...p, wouldRejoin: o }))} /> {o}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Would you recommend Sukhakarta Gen. Engg Cluster Private Limited as a workplace?</Label>
              <div className="flex gap-4 text-caption pt-1">
                {["Yes", "No"].map((o) => (
                  <label key={o} className="flex items-center gap-1.5">
                    <input type="radio" name="recommend" checked={f.wouldRecommend === o} onChange={() => setF((p) => ({ ...p, wouldRecommend: o }))} /> {o}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        {error && state === "ready" && (
          <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
        )}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting." : "Submit"}</Button>
      </form>
    </PublicFormShell>
  );
}
