import { formatDisplayDate } from "../../utils/dateFormat";
import { useEffect, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { ExternalLink, Award, CalendarDays, Clock } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";
import { TrainingCalendar, RequestTraining } from "./TrainingExtras";
import TrainingPlanSheet from "./TrainingPlanSheet";
import { getCurrentUser } from "../../utils/auth";

interface Mine {
  id: string; status: string; completedAt: string | null; score: number | null; certificateNo: string | null; feedbackRating: number | null; feedbackComment: string | null; priority: string; dueDate: string | null; topics: string | null;
  training: { id: string; title: string; kind: string; description: string | null; trainer: string | null; vendor: string | null; link: string | null; venue: string | null; startDate: string | null; endDate: string | null; durationHours: number | null };
}
const LABEL: Record<string, string> = { ASSIGNED: "To do", ATTENDED: "Attended", COMPLETED: "Completed", NO_SHOW: "Missed" };
const TONE: Record<string, "secondary" | "warning" | "success" | "critical"> = { ASSIGNED: "warning", ATTENDED: "secondary", COMPLETED: "success", NO_SHOW: "critical" };
const when = (a: Mine["training"]) => (a.startDate ? `${formatDisplayDate(a.startDate)}${a.endDate && a.endDate !== a.startDate ? ` to ${formatDisplayDate(a.endDate)}` : ""}` : "Date not set");

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return <div><dt className="text-caption text-muted-foreground">{label}</dt><dd className="text-body text-foreground">{value}</dd></div>;
}

/** An employee's own trainings. A card opens the full details, the link for an outside training, the certificate and feedback. */
export default function MyTrainingsHrms() {
  const [rows, setRows] = useState<Mine[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const load = async () => {
    setLoading((v) => v);
    try { const r = await request<{ success: boolean; data: Mine[] }>(`/training/mine`); if (r.success) setRows(r.data); } catch { /* shown as empty */ } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  useLiveRefresh(() => void load());
  const [printing, setPrinting] = useState(false);
  const empNo = getCurrentUser()?.employee_id;
  const open = rows.find((r) => r.id === openId) ?? null;

  const feedback = async (a: Mine) => {
    try {
      const r = await request<{ success: boolean; message?: string }>(`/training/mine/${a.id}/feedback`, { method: "POST", body: JSON.stringify({ rating, comment }) });
      if (r.success) { notify.success("Thank you."); setRating(0); setComment(""); load(); } else notify.error(r.message || "Could not send.");
    } catch { notify.error("Could not send."); }
  };
  const cert = async (a: Mine) => {
    try {
      const send = () => fetch(`${API_BASE}/training/assignments/${a.id}/certificate`, { credentials: "same-origin" });
      let r = await send(); if (r.status === 401 && (await refreshOnce())) r = await send();
      if (!r.ok) { notify.error("We couldn't open the certificate just now. Please try again."); return; }
      const url = URL.createObjectURL(await r.blob()); window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { notify.error("We couldn't open the certificate just now. Please try again."); }
  };
  const todo = rows.filter((r) => r.status === "ASSIGNED");

  return (
    <PageContainer title="My Trainings">
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <p className="text-caption text-muted-foreground">{todo.length ? `${todo.length} training${todo.length === 1 ? "" : "s"} waiting for you. Open one to see everything about it.` : "You are up to date. Open a training to see its details."}</p>
          {empNo && rows.length > 0 && <Button size="sm" variant="outline" onClick={() => setPrinting(true)}>My training plan</Button>}
        </div>
        {rows.length === 0 ? (
          <div className="rounded-card border border-dashed border-border p-10 text-center text-caption text-muted-foreground">{loading ? "Loading." : "No trainings assigned to you yet."}</div>
        ) : (
          <div className="grid gap-3 @lg:grid-cols-2">
            {rows.map((a) => (
              <button key={a.id} onClick={() => { setOpenId(a.id); setRating(0); setComment(""); }} className="text-left rounded-card border border-border bg-card p-4 space-y-2 hover:border-primary/40 hover:shadow-flat transition">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-label text-foreground truncate">{a.training.title}</div>
                    <div className="text-caption text-muted-foreground">{a.training.kind === "EXTERNAL" ? "Outside training" : "Internal training"}</div>
                  </div>
                  <span className="flex shrink-0 gap-1">{a.priority === "HIGH" && a.status === "ASSIGNED" && <Badge variant="critical">High</Badge>}<Badge variant={TONE[a.status] ?? "secondary"}>{LABEL[a.status] ?? a.status}</Badge></span>
                </div>
                <div className="flex flex-wrap gap-3 text-caption text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" /> {when(a.training)}</span>
                  {a.training.durationHours ? <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {a.training.durationHours} h</span> : null}
                  {a.dueDate && a.status === "ASSIGNED" ? <span className="font-medium text-foreground">Complete by {formatDisplayDate(a.dueDate)}</span> : null}
                  {a.certificateNo ? <span className="inline-flex items-center gap-1 text-good"><Award className="w-3 h-3" /> Certificate</span> : null}
                </div>
              </button>
            ))}
          </div>
        )}
        <RequestTraining />
        <TrainingCalendar />
      </div>

      {printing && empNo && <TrainingPlanSheet empNo={empNo} onClose={() => setPrinting(false)} />}

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
          {open && (
            <>
              <DialogHeader><DialogTitle>{open.training.title}</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Badge variant={TONE[open.status] ?? "secondary"}>{LABEL[open.status] ?? open.status}</Badge>
                  <span className="text-caption text-muted-foreground">{open.training.kind === "EXTERNAL" ? "Outside training" : "Internal training"}</span>
                </div>
                {open.training.description && <p className="text-body text-foreground whitespace-pre-wrap">{open.training.description}</p>}
                <dl className="grid grid-cols-2 gap-3">
                  <Detail label="When" value={when(open.training)} />
                  <Detail label="Complete by" value={open.dueDate ? formatDisplayDate(open.dueDate) : null} />
                  <Detail label="Priority" value={{ HIGH: "High", MEDIUM: "Medium", LOW: "Low" }[open.priority]} />
                  <Detail label="Topics for you" value={open.topics} />
                  <Detail label="Length" value={open.training.durationHours ? `${open.training.durationHours} hours` : null} />
                  <Detail label="Trainer" value={open.training.trainer} />
                  <Detail label="Run by" value={open.training.vendor} />
                  <Detail label="Where" value={open.training.venue} />
                  <Detail label="Completed on" value={open.completedAt ? new Date(open.completedAt).toLocaleDateString("en-GB") : null} />
                  <Detail label="Your score" value={open.score != null ? String(open.score) : null} />
                  <Detail label="Your rating" value={open.feedbackRating ? `${open.feedbackRating} / 5` : null} />
                </dl>
                {open.training.link && (
                  <a href={open.training.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-body text-primary hover:underline"><ExternalLink className="w-4 h-4" /> Open the training link</a>
                )}
                {open.certificateNo && <div><Button size="sm" variant="outline" onClick={() => cert(open)}><Award className="w-3.5 h-3.5" /> Open certificate {open.certificateNo.slice(-12)}</Button></div>}
                {open.status === "COMPLETED" && !open.feedbackRating && (
                  <div className="border-t border-border pt-3 space-y-2">
                    <div className="text-label text-foreground">How was it?</div>
                    <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} className={`h-8 w-8 rounded-full border text-caption ${rating === n ? "bg-primary text-primary-foreground border-primary" : "border-border"}`}>{n}</button>)}</div>
                    <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Your remark (required)" className="w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none" />
                    <Button size="sm" disabled={!rating || !comment.trim()} onClick={() => feedback(open)}>Send feedback</Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
