import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildInterviewSubmissionDoc } from "../../utils/exitFormDocs";
import { recruitmentApi, SubmissionDetail } from "../../services/recruitmentApi";

// Human labels for the keys the public forms submit. Anything not listed
// still renders, with the raw key title-cased.
const LABELS: Record<string, string> = {
  fullName: "Full name", dateOfBirth: "Date of birth", mobile: "Mobile", email: "Email",
  currentLocation: "Current location", nationality: "Nationality", maritalStatus: "Marital status",
  languagesKnown: "Languages known", guardianName: "Father's / guardian's name", gender: "Gender", declaration: "Declaration accepted", signature: "Signature (typed)", currentAddress: "Current address", permanentAddress: "Permanent address",
  totalExperience: "Total experience", relevantExperience: "Relevant experience", currentCompany: "Current company",
  currentDesignation: "Current designation", noticePeriod: "Notice period", reasonForChange: "Reason for change",
  currentCtc: "Current CTC", expectedCtc: "Expected CTC", availableToJoin: "Available to join",
  willingToRelocate: "Willing to relocate", keySkills: "Key skills", certifications: "Certifications",
  majorProjects: "Major projects", education: "Education", employmentHistory: "Employment history",
  keyStrengths: "Key strengths", areasForDevelopment: "Areas for development", careerObjective: "Career objective",
  whyJoin: `Why join ${COMPANY_INFO.name}`, educationRows: "Education", employmentRows: "Employment history",
  interviewerName: "Interviewer", recommendation: "Recommendation", recommendedPosition: "Recommended position",
  recommendedCtc: "Recommended CTC", expectedJoiningDate: "Expected joining date", strengths: "Strengths observed",
  concerns: "Concerns / gaps", comments: "Additional comments",
};

const titleCase = (k: string) =>
  k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();

function HrReviewBlock({ submission }: { submission: SubmissionDetail }) {
  const seed = (submission.hrReview ?? {}) as Record<string, string | boolean>;
  const [r, setR] = useState<Record<string, string | boolean>>(seed);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string | boolean) => setR((p) => ({ ...p, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      const res = await recruitmentApi.saveHrReview(submission.id, r);
      if (res.success) notify.success("HR review saved.");
      else notify.error(res.error ?? "Could not save.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  const yn = (k: string, label: string) => (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      <div className="flex gap-4 text-caption pt-1">
        {["Yes", "No"].map((o) => (
          <label key={o} className="flex items-center gap-1.5">
            <input type="radio" name={k} checked={r[k] === (o === "Yes")} onChange={() => set(k, o === "Yes")} /> {o}
          </label>
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-overline text-muted-foreground">HR use only</h3>
      <div className="space-y-1">
        <Label className="text-caption">Interview status</Label>
        <Select value={String(r.interviewStatus ?? "")} onValueChange={(v) => set("interviewStatus", v)}>
          <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
          <SelectContent>{["Selected", "On hold", "Rejected"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="grid gap-3 @md:grid-cols-2">
        {yn("salaryDiscussionCompleted", "Salary discussion completed")}
        {yn("referenceCheckRequired", "Reference check needed")}
      </div>
      <div className="space-y-1">
        <Label className="text-caption">Final approval by</Label>
        <Input value={String(r.finalApprovalBy ?? "")} onChange={(e) => set("finalApprovalBy", e.target.value)} className="h-8 text-caption" />
      </div>
      <div className="space-y-1">
        <Label className="text-caption">HR remarks</Label>
        <textarea value={String(r.hrRemarks ?? "")} onChange={(e) => set("hrRemarks", e.target.value)} rows={2} className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
      </div>
      <Button size="sm" onClick={save} disabled={busy}>{busy ? "Saving." : "Save HR review"}</Button>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-1 gap-0.5 border-b border-border/60 px-3 py-2.5 last:border-0 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <span className="text-caption text-muted-foreground sm:text-caption">{label}</span>
      <span className="text-body text-foreground whitespace-pre-wrap break-words sm:text-caption">{value}</span>
    </div>
  );
}

export default function SubmissionDetailDrawer({
  submissionId, open, onClose,
}: {
  submissionId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !submissionId) return;
    let alive = true;
    recruitmentApi.getSubmission(submissionId)
      .then((r) => {
        if (!alive) return;
        if (r.success) setDetail(r.submission);
        else setErrorId(submissionId);
      })
      .catch(() => { if (alive) setErrorId(submissionId); });
    return () => { alive = false; };
  }, [open, submissionId]);

  const current = detail && detail.id === submissionId ? detail : null;
  const isError = errorId === submissionId;
  const isLoading = open && !!submissionId && !current && !isError;

  const fd = current?.formData ?? {};
  const ratings = (fd.ratings && typeof fd.ratings === "object" && !Array.isArray(fd.ratings) ? fd.ratings : null) as Record<string, string> | null;
  const isRowArray = (v: unknown): v is Record<string, unknown>[] =>
    Array.isArray(v) && v.length > 0 && v.every((r) => r && typeof r === "object");
  const tableEntries = Object.entries(fd)
    .filter(([, v]) => isRowArray(v))
    .map(([k, v]) => [LABELS[k] ?? titleCase(k), v as Record<string, unknown>[]] as const);
  const HIDDEN_KEYS = new Set(["ratings", "cvUrl", "cvFileName"]);
  const cvUrl = typeof fd.cvUrl === "string" ? fd.cvUrl : null;
  const cvFileName = typeof fd.cvFileName === "string" ? fd.cvFileName : null;
  const scalarEntries = Object.entries(fd)
    .filter(([k, v]) => !HIDDEN_KEYS.has(k) && !isRowArray(v) && v != null && typeof v !== "object" && String(v).trim() !== "")
    .map(([k, v]) => [LABELS[k] ?? titleCase(k), String(v)] as const);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent resizable resizeKey="global-erp.submissionDetail.width" defaultWidth={560} minWidth={420}>
        <DialogHeader>
          <DialogTitle>
            {current
              ? `${current.formType === "interview_application" ? "Application" : "Feedback"}${current.roundNumber ? ` - Round ${current.roundNumber}` : ""}`
              : "Submission"}
          </DialogTitle>
        </DialogHeader>

        {isLoading && <p className="text-caption text-muted-foreground">Loading.</p>}
        {isError && <p className="text-caption text-crit">We couldn't load this submission just now. Please try again in a moment.</p>}

        {current && (
          <div className="space-y-4">
            <div className="rounded-card border border-border bg-card px-4 py-3" style={{ borderLeft: "4px solid var(--primary)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-section text-foreground">{current.candidate.name}</div>
                  <div className="text-caption text-muted-foreground">{current.candidate.positionTitle}{current.candidate.department ? ` · ${current.candidate.department}` : ""}</div>
                </div>
                <div className="text-right">
                  <Badge variant={current.status === "Submitted" ? "success" : "secondary"}>{current.status}</Badge>
                  {current.submittedAt && (
                    <div className="text-caption text-muted-foreground mt-1">submitted {new Date(current.submittedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</div>
                  )}
                </div>
              </div>
            </div>

            {current.formType === "interview_feedback" && (
              <div className="text-caption text-muted-foreground">
                From {current.recipientName || current.recipientEmail}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              {current.status === "Submitted" && (
                <DownloadPdfButton
                  filename={`${current.formType}-${current.candidate.name.replace(/\s+/g, "-")}`}
                  label="Download PDF"
                  html={() => buildInterviewSubmissionDoc(current as unknown as Record<string, unknown>)}
                />
              )}
              {cvUrl && (
                <a href={cvUrl} target="_blank" rel="noreferrer" title={cvFileName ?? undefined} className="contents">
                  <Button variant="outline" size="sm" type="button">Download CV</Button>
                </a>
              )}
            </div>

            {current.status !== "Submitted" ? (
              <p className="text-caption text-muted-foreground">Not submitted yet - nothing to show.</p>
            ) : (
              <>
                {ratings && Object.keys(ratings).length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-overline text-primary">Evaluation</h3>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(ratings).map(([crit, rating]) => (
                        <span key={crit} className="rounded-full border border-border bg-card px-3 py-1 text-caption">
                          <span className="text-muted-foreground">{crit}:</span> <span className="text-foreground font-medium">{String(rating)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="rounded-card border border-border overflow-hidden">
                  {scalarEntries.length === 0 && tableEntries.length === 0 ? (
                    <p className="text-caption text-muted-foreground">No fields were filled in.</p>
                  ) : (
                    scalarEntries.map(([label, value]) => <Row key={label} label={label} value={value} />)
                  )}
                </div>
                {tableEntries.map(([label, list]) => {
                  const cols = Array.from(new Set(list.flatMap((r) => Object.keys(r).filter((k) => r[k] != null && String(r[k]).trim() !== ""))));
                  return (
                    <div key={label} className="space-y-2">
                      <h3 className="text-overline text-primary">{label}</h3>
                      <div className="rounded-card border border-border overflow-x-auto">
                        <Table className="w-full text-caption">
                          <TableHeader><TableRow className="bg-primary text-primary-foreground">{cols.map((c) => <TableHead key={c} className="px-2.5 py-1.5 text-left font-medium">{titleCase(c)}</TableHead>)}</TableRow></TableHeader>
                          <TableBody>
                            {list.map((row, i) => (
                              <TableRow key={i} className="border-t border-border/60">
                                {cols.map((c) => <TableCell key={c} className="px-2.5 py-1.5 align-top text-foreground">{row[c] == null ? "" : String(row[c])}</TableCell>)}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  );
                })}
                {current.formType === "interview_feedback" && <HrReviewBlock submission={current} />}
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
