import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import PublicFormShell from "./PublicFormShell";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildInterviewSubmissionDoc } from "../../utils/exitFormDocs";
import { publicRecruitmentFormApi } from "../../services/recruitmentApi";

const CRITERIA = [
  "Technical knowledge", "Relevant experience", "Problem-solving ability", "Communication skills",
  "Confidence and attitude", "Teamwork and collaboration", "Leadership and ownership",
  "Learning ability", "Role fit", "Overall impression",
];
const RATINGS = ["Poor", "Below average", "Average", "Good", "Excellent"];
const RECOMMENDATIONS = ["Strongly recommended", "Recommended", "Hold / further discussion", "Not recommended"];

export default function InterviewFeedbackForm() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">(token ? "loading" : "error");
  const [errorMessage, setErrorMessage] = useState<string | null>(token ? null : "Missing form token.");
  const [meta, setMeta] = useState<{ candidateName: string; position: string; roundNumber: number | null; interviewer: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const [ratings, setRatings] = useState<Record<string, string>>({});
  const [f, setF] = useState<Record<string, string>>({
    interviewerName: "", recommendation: "", recommendedPosition: "", recommendedCtc: "",
    expectedJoiningDate: "", strengths: "", concerns: "", comments: "",
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (!token) return;
    let alive = true;
    publicRecruitmentFormApi.get(token)
      .then((res) => {
        if (!alive) return;
        if (!res.success) { setState("error"); setErrorMessage(res.error ?? null); return; }
        if (res.form.formType !== "interview_feedback") { setState("error"); setErrorMessage("Wrong form type for this link."); return; }
        setMeta({
          candidateName: res.form.candidate.name,
          position: res.form.candidate.positionTitle,
          roundNumber: res.form.roundNumber,
          interviewer: res.form.recipientName,
        });
        setF((p) => ({ ...p, interviewerName: res.form.recipientName ?? "" }));
        setState(res.form.submittedAt ? "submitted" : "ready");
      })
      .catch(() => { if (alive) { setState("error"); setErrorMessage("Could not load the form."); } });
    return () => { alive = false; };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.interviewerName.trim() || !f.recommendation) {
      setErrorMessage("Your name and a final recommendation are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await publicRecruitmentFormApi.submit(token, { ...f, ratings });
      if (res.success) setState("submitted");
      else setErrorMessage(res.error ?? "Could not submit the form.");
    } catch {
      setErrorMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFormShell
      title="Interview Feedback Form"
      subtitle={meta ? `${meta.candidateName} · ${meta.position}${meta.roundNumber ? ` · Round ${meta.roundNumber}` : ""}` : undefined}
      state={state}
      errorMessage={errorMessage}
      submittedExtra={
        <DownloadPdfButton
          filename={`interview-feedback-${(meta?.candidateName ?? "candidate").replace(/\s+/g, "-")}`}
          label="Download a copy (PDF)"
          variant="outline"
          html={() => buildInterviewSubmissionDoc({
            formType: "interview_feedback",
            formData: { ...f, ratings },
            candidate: meta ? { name: meta.candidateName, positionTitle: meta.position } : undefined,
            roundNumber: meta?.roundNumber ?? undefined,
            submittedAt: new Date().toISOString(),
          })}
        />
      }
    >
      <form onSubmit={submit} className="space-y-5">
        {errorMessage && state === "ready" && (
          <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{errorMessage}</div>
        )}

        <div className="space-y-1">
          <Label className="text-caption">Interviewer name</Label>
          <Input value={f.interviewerName} onChange={set("interviewerName")} placeholder="Your name" />
        </div>

        <section className="space-y-2">
          <h2 className="text-overline text-primary">Evaluation</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="text-overline text-muted-foreground">
                  <th className="text-left font-medium py-1.5 pr-2">Criteria</th>
                  {RATINGS.map((r) => <th key={r} className="font-medium px-1 py-1.5 text-center">{r}</th>)}
                </tr>
              </thead>
              <tbody>
                {CRITERIA.map((c) => (
                  <tr key={c} className="border-t border-border">
                    <td className="py-1.5 pr-2 text-foreground">{c}</td>
                    {RATINGS.map((r) => (
                      <td key={r} className="text-center px-1 py-1.5">
                        <input
                          type="radio"
                          name={c}
                          checked={ratings[c] === r}
                          onChange={() => setRatings((p) => ({ ...p, [c]: r }))}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Recommendation</h2>
          <div className="space-y-1">
            <Label className="text-caption">Final recommendation</Label>
            <Select value={f.recommendation} onValueChange={(v) => setF((p) => ({ ...p, recommendation: v }))}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{RECOMMENDATIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 @md:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-caption">Recommended position</Label>
              <Input value={f.recommendedPosition} onChange={set("recommendedPosition")} placeholder="Role" />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Recommended CTC</Label>
              <Input value={f.recommendedCtc} onChange={set("recommendedCtc")} placeholder="Annual, in INR" />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Expected joining date</Label>
              <Input type="date" value={f.expectedJoiningDate} onChange={set("expectedJoiningDate")} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Key strengths observed</Label>
            <textarea value={f.strengths} onChange={set("strengths")} rows={2} placeholder="What stood out" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Concerns / gaps</Label>
            <textarea value={f.concerns} onChange={set("concerns")} rows={2} placeholder="Any reservations" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Additional comments</Label>
            <textarea value={f.comments} onChange={set("comments")} rows={2} placeholder="Anything else for HR" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </div>
        </section>

        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting." : "Submit feedback"}</Button>
      </form>
    </PublicFormShell>
  );
}
