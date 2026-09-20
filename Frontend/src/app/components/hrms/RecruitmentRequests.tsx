import { useEffect, useState } from "react";
import { RefreshCw, FileText, Paperclip, Clock, ThumbsUp, ThumbsDown, ExternalLink } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { uploadFile } from "../../utils/supabaseStorage";
import {
  recruitmentRequestsApi,
  JdRequestRow,
  ApplicationReviewRow,
  ApplicationReviewDetail,
} from "../../services/recruitmentApi";

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" }) : "");
const titleCase = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();

/* ── one JD request card ─────────────────────────────────────────────────── */

function JdRequestCard({ row, onChanged }: { row: JdRequestRow; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = row.status === "JD Pending";

  const upload = async (file: File | null) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { setError("The file must be under 15 MB."); return; }
    setBusy(true);
    setError(null);
    try {
      const { downloadURL } = await uploadFile(file, "recruitment-jd");
      const res = await recruitmentRequestsApi.submitJd(row.id, { fileUrl: downloadURL, fileName: file.name });
      if (res.success) { notify.success("Job description uploaded."); onChanged(); }
      else { setError(res.error || "Could not save the file."); }
    } catch {
      setError("The file could not be uploaded. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-card border border-border bg-card p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-label text-foreground">{row.title}</div>
          <div className="text-caption text-muted-foreground">
            {row.department || "No department"}
            {row.jdRequestedAt ? ` · asked ${fmtDate(row.jdRequestedAt)}` : ""}
          </div>
        </div>
        <Badge variant={pending ? "warning" : "success"}>{pending ? "JD pending" : "Submitted"}</Badge>
      </div>

      {row.jdRequestNote && (
        <p className="text-caption text-muted-foreground">Note from HR: {row.jdRequestNote}</p>
      )}

      {pending ? (
        <>
          <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-field border border-dashed border-border px-3 py-3 text-caption text-muted-foreground hover:border-primary hover:text-foreground">
            <Paperclip className="w-4 h-4" />
            {busy ? "Uploading." : "Upload the job description (PDF or Word)"}
            <input
              type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              disabled={busy}
              onChange={(e) => { upload(e.target.files?.[0] ?? null); e.target.value = ""; }}
            />
          </label>
          <p className="text-caption text-muted-foreground">The role opens for hiring as soon as you upload this.</p>
        </>
      ) : (
        <a
          href={row.jdFileUrl ?? "#"}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-caption text-primary hover:underline"
        >
          <FileText className="w-3.5 h-3.5" /> {row.jdFileName || "View the job description"}
          {row.jdSubmittedAt ? ` · ${fmtDate(row.jdSubmittedAt)}` : ""}
        </a>
      )}
      {error && <p className="text-caption text-crit">{error}</p>}
    </div>
  );
}

/* ── application review drawer ───────────────────────────────────────────── */

function ApplicationReviewDrawer({
  candidateId, onClose, onDecided,
}: { candidateId: string; onClose: () => void; onDecided: () => void }) {
  const [detail, setDetail] = useState<ApplicationReviewDetail | null>(null);
  const [error, setError] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    recruitmentRequestsApi.getApplication(candidateId)
      .then((r) => { if (alive) { if (r.success) setDetail(r.candidate); else setError(true); } })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [candidateId]);

  const decide = async (decision: "Approved" | "Rejected") => {
    setBusy(true);
    try {
      const res = await recruitmentRequestsApi.decide(candidateId, { decision, note: note.trim() || undefined });
      if (res.success) { notify.success(`Application ${decision.toLowerCase()}.`); onDecided(); }
      else notify.error(res.error || "Could not record your decision.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  const fd = (detail?.application?.formData ?? {}) as Record<string, unknown>;
  const scalars = Object.entries(fd).filter(
    ([k, v]) => !["cvUrl", "cvFileName", "ratings"].includes(k) && v != null && typeof v !== "object" && String(v).trim() !== "",
  );
  const decided = detail?.applicationDecision ?? null;

  return (
    <ResizableDrawer open onClose={onClose} size="regular" title={detail?.name ?? "Application"} subtitle={detail?.positionTitle}>
      <div className="p-5 space-y-4">
        {error && <p className="text-caption text-crit">Could not load this application.</p>}
        {!detail && !error && <p className="text-caption text-muted-foreground">Loading.</p>}

        {detail && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-caption text-muted-foreground">{detail.email}{detail.phone ? ` · ${detail.phone}` : ""}</span>
              {detail.cvUrl && (
                <a href={detail.cvUrl} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="outline" type="button">
                    <FileText className="w-3.5 h-3.5" /> {detail.cvFileName || "Download CV"}
                  </Button>
                </a>
              )}
            </div>

            {decided ? (
              <div className={`rounded-field border px-3 py-2 text-caption ${decided === "Approved" ? "border-good/30 bg-good-soft text-good" : "border-crit/30 bg-crit-soft text-crit"}`}>
                You {decided.toLowerCase()} this application{detail.applicationDecisionAt ? ` on ${fmtDate(detail.applicationDecisionAt)}` : ""}.
                {detail.applicationDecisionNote ? ` Note: ${detail.applicationDecisionNote}` : ""}
              </div>
            ) : (
              <div className="rounded-field border border-border p-3 space-y-2">
                <Label className="text-caption">Your note (optional)</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything for HR" />
                <div className="flex gap-2">
                  <Button size="sm" className="text-good" variant="secondary" onClick={() => decide("Approved")} disabled={busy}>
                    <ThumbsUp className="w-3.5 h-3.5" /> Approve
                  </Button>
                  <Button size="sm" className="text-crit" variant="secondary" onClick={() => decide("Rejected")} disabled={busy}>
                    <ThumbsDown className="w-3.5 h-3.5" /> Reject
                  </Button>
                </div>
                <p className="text-caption text-muted-foreground">HR schedules the interviews once you approve.</p>
              </div>
            )}

            {detail.application?.submittedAt && (
              <p className="text-caption text-muted-foreground">Submitted {fmtDate(detail.application.submittedAt)}</p>
            )}
            <div className="rounded-card border border-border divide-y divide-border/60">
              {scalars.length === 0 ? (
                <p className="p-3 text-caption text-muted-foreground">The application form has not been filled in yet.</p>
              ) : scalars.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[10rem_1fr] gap-3 p-2.5">
                  <span className="text-caption text-muted-foreground">{titleCase(k)}</span>
                  <span className="text-caption text-foreground whitespace-pre-wrap">{String(v)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </ResizableDrawer>
  );
}

/* ── page ────────────────────────────────────────────────────────────────── */

export default function RecruitmentRequests() {
  const [jdRequests, setJdRequests] = useState<JdRequestRow[]>([]);
  const [applications, setApplications] = useState<ApplicationReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openCandidate, setOpenCandidate] = useState<string | null>(null);

  const load = (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true);
    return recruitmentRequestsApi.list()
      .then((r) => {
        if (r.success) { setJdRequests(r.jdRequests); setApplications(r.applications); }
      })
      .catch(() => {})
      .finally(() => { setLoading(false); setRefreshing(false); });
  };

  useEffect(() => {
    let alive = true;
    recruitmentRequestsApi.list()
      .then((r) => { if (alive && r.success) { setJdRequests(r.jdRequests); setApplications(r.applications); } })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const pendingJd = jdRequests.filter((r) => r.status === "JD Pending");
  const pendingApps = applications.filter((a) => !a.applicationDecision);
  const doneApps = applications.filter((a) => a.applicationDecision);

  return (
    <PageContainer title="Recruitment Requests">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-caption text-muted-foreground">
            {pendingJd.length + pendingApps.length > 0
              ? `${pendingJd.length} JD${pendingJd.length === 1 ? "" : "s"} and ${pendingApps.length} application${pendingApps.length === 1 ? "" : "s"} waiting on you`
              : "Nothing needs your attention right now."}
          </p>
          <Button variant="ghost" size="sm" onClick={() => load(true)} disabled={loading || refreshing}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {loading ? (
          <p className="text-caption text-muted-foreground">Loading.</p>
        ) : jdRequests.length === 0 && applications.length === 0 ? (
          <div className="rounded-card border border-dashed border-border p-10 text-center text-caption text-muted-foreground">
            <Clock className="w-6 h-6 mx-auto mb-2 opacity-60" />
            When HR asks you for a job description, or an interview application comes in for a role you own, it shows up here.
          </div>
        ) : (
          <>
            <section className="space-y-3">
              <h2 className="text-section text-foreground">Job descriptions</h2>
              {jdRequests.length === 0 ? (
                <p className="text-caption text-muted-foreground">No job description requests.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {jdRequests.map((row) => <JdRequestCard key={row.id} row={row} onChanged={() => load(true)} />)}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-section text-foreground">Applications to review</h2>
              {applications.length === 0 ? (
                <p className="text-caption text-muted-foreground">No applications yet.</p>
              ) : (
                <div className="rounded-card border border-border overflow-hidden">
                  <table className="w-full text-caption">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Candidate</th>
                        <th className="px-3 py-2 font-medium">Role</th>
                        <th className="px-3 py-2 font-medium">CV</th>
                        <th className="px-3 py-2 font-medium">Your decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...pendingApps, ...doneApps].map((a) => (
                        <tr
                          key={a.id}
                          onClick={() => setOpenCandidate(a.id)}
                          className="border-t border-border cursor-pointer hover:bg-muted/40 transition-colors"
                        >
                          <td className="px-3 py-2">
                            <div className="text-label text-foreground">{a.name}</div>
                            <div className="text-caption text-muted-foreground">{a.email}</div>
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {a.positionTitle}{a.department ? ` · ${a.department}` : ""}
                          </td>
                          <td className="px-3 py-2">
                            {a.cvUrl ? <FileText className="w-3.5 h-3.5 text-primary" /> : <span className="text-muted-foreground">-</span>}
                          </td>
                          <td className="px-3 py-2">
                            {a.applicationDecision ? (
                              <Badge variant={a.applicationDecision === "Approved" ? "success" : "critical"}>
                                {a.applicationDecision}
                              </Badge>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-warn">
                                <ExternalLink className="w-3 h-3" /> Review
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {openCandidate && (
        <ApplicationReviewDrawer
          candidateId={openCandidate}
          onClose={() => setOpenCandidate(null)}
          onDecided={() => { setOpenCandidate(null); load(true); }}
        />
      )}
    </PageContainer>
  );
}
