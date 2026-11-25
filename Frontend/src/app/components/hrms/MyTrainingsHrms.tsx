import { useEffect, useState } from "react";
import { ExternalLink, Award, RefreshCw } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { notify } from "../ui/notify";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";

interface Mine {
  id: string; status: string; completedAt: string | null; score: number | null; certificateNo: string | null; feedbackRating: number | null; feedbackComment: string | null;
  training: { id: string; title: string; kind: string; description: string | null; trainer: string | null; vendor: string | null; link: string | null; venue: string | null; startDate: string | null; endDate: string | null; durationHours: number | null };
}
const LABEL: Record<string, string> = { ASSIGNED: "To do", ATTENDED: "Attended", COMPLETED: "Completed", NO_SHOW: "Missed" };
const TONE: Record<string, "secondary" | "warning" | "success" | "critical"> = { ASSIGNED: "warning", ATTENDED: "secondary", COMPLETED: "success", NO_SHOW: "critical" };

/** An employee's own trainings, links for external ones, feedback, and their certificates. */
export default function MyTrainingsHrms() {
  const [rows, setRows] = useState<Mine[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState<Record<string, number>>({});
  const [comment, setComment] = useState<Record<string, string>>({});
  const load = async () => { setLoading(true); try { const r = await request<{ success: boolean; data: Mine[] }>(`/training/mine`); if (r.success) setRows(r.data); } catch { /* shown as empty */ } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);
  const feedback = async (a: Mine) => {
    try { const r = await request<{ success: boolean; message?: string }>(`/training/mine/${a.id}/feedback`, { method: "POST", body: JSON.stringify({ rating: rating[a.id], comment: comment[a.id] }) }); if (r.success) { notify.success("Thank you for your feedback."); load(); } else notify.error(r.message || "Could not save."); } catch (e: any) { notify.error(e?.message || "Could not save."); }
  };
  const cert = async (a: Mine) => {
    try {
      const send = () => fetch(`${API_BASE}/training/assignments/${a.id}/certificate`, { credentials: "same-origin" });
      let r = await send(); if (r.status === 401 && (await refreshOnce())) r = await send();
      if (!r.ok) { notify.error("Could not open the certificate."); return; }
      const url = URL.createObjectURL(await r.blob()); window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { notify.error("Could not open the certificate."); }
  };
  const todo = rows.filter((r) => r.status === "ASSIGNED");
  return (
    <PageContainer title="My Trainings">
      <div className="space-y-5">
        <div className="flex items-center justify-between"><p className="text-caption text-muted-foreground">{todo.length ? `${todo.length} training${todo.length === 1 ? "" : "s"} waiting for you.` : "Your trainings and certificates are here."}</p><Button variant="ghost" size="sm" onClick={load} disabled={loading}><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /></Button></div>
        {rows.length === 0 ? <div className="rounded-card border border-dashed border-border p-10 text-center text-caption text-muted-foreground">{loading ? "Loading." : "No trainings assigned to you yet."}</div> : (
          <div className="grid gap-3 md:grid-cols-2">
            {rows.map((a) => (
              <div key={a.id} className="rounded-card border border-border bg-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2"><div><div className="text-label text-foreground">{a.training.title}</div><div className="text-caption text-muted-foreground">{a.training.kind === "EXTERNAL" ? "External" : "Internal"}{a.training.startDate ? ` · ${a.training.startDate}` : ""}{a.training.durationHours ? ` · ${a.training.durationHours} h` : ""}</div></div><Badge variant={TONE[a.status] ?? "secondary"}>{LABEL[a.status] ?? a.status}</Badge></div>
                {a.training.description && <p className="text-caption text-muted-foreground">{a.training.description}</p>}
                <div className="text-caption text-muted-foreground">{[a.training.trainer && `Trainer: ${a.training.trainer}`, a.training.vendor && `By: ${a.training.vendor}`, a.training.venue && `Venue: ${a.training.venue}`].filter(Boolean).join(" · ")}</div>
                {a.training.link && <a href={a.training.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-caption text-primary hover:underline"><ExternalLink className="w-3.5 h-3.5" /> Open the training link</a>}
                {a.certificateNo && <div><Button size="xs" variant="outline" onClick={() => cert(a)}><Award className="w-3 h-3" /> Certificate {a.certificateNo.slice(-12)}</Button></div>}
                {a.status === "COMPLETED" && !a.feedbackRating && (
                  <div className="border-t border-border pt-2 space-y-1.5">
                    <div className="text-caption text-foreground">How was it?</div>
                    <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating({ ...rating, [a.id]: n })} className={`h-7 w-7 rounded-full border text-caption ${rating[a.id] === n ? "bg-primary text-primary-foreground border-primary" : "border-border"}`}>{n}</button>)}</div>
                    <textarea value={comment[a.id] ?? ""} onChange={(e) => setComment({ ...comment, [a.id]: e.target.value })} rows={2} placeholder="Anything to add (optional)" className="w-full rounded-field border border-border bg-background px-2 py-1.5 text-caption resize-none" />
                    <Button size="xs" disabled={!rating[a.id]} onClick={() => feedback(a)}>Send feedback</Button>
                  </div>
                )}
                {a.feedbackRating ? <div className="text-caption text-muted-foreground">Your feedback: {a.feedbackRating}/5</div> : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
