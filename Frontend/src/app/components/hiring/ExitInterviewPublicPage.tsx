import { useEffect, useState } from "react";
import { useParams } from "react-router";
import PublicFormShell from "../recruitment/PublicFormShell";
import { Button } from "../ui/button";
import { publicHiringApi } from "../../services/hiringApi";
import InterviewQuestions from "../hrms/exit/InterviewQuestions";

export default function ExitInterviewPublicPage() {
  const { token = "" } = useParams();
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [emp, setEmp] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const [answers, setAnswers] = useState<Record<string, unknown>>({});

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
      const r = await publicHiringApi.submitExitInterview(token, answers);
      if (r.success) setState("submitted");
      else setError(r.error ?? "We couldn't submit the form just now. Please try again.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFormShell title="Exit Interview" subtitle={emp || undefined} state={state} errorMessage={error}>
      <form onSubmit={submit} className="space-y-4">
        <InterviewQuestions value={answers} onChange={setAnswers} />

        {error && state === "ready" && (
          <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
        )}
        <Button type="submit" className="w-full" disabled={busy || Object.keys(answers).length === 0}>{busy ? "Sending..." : "Send"}</Button>
      </form>
    </PublicFormShell>
  );
}
