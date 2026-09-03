import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Badge } from "../ui/badge";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildInterviewSubmissionDoc } from "../../utils/exitFormDocs";
import { recruitmentApi, SubmissionDetail } from "../../services/recruitmentApi";

// Human labels for the keys the public forms submit. Anything not listed
// still renders, with the raw key title-cased.
const LABELS: Record<string, string> = {
  fullName: "Full name", dateOfBirth: "Date of birth", mobile: "Mobile", email: "Email",
  currentLocation: "Current location", nationality: "Nationality", maritalStatus: "Marital status",
  languagesKnown: "Languages known", currentAddress: "Current address", permanentAddress: "Permanent address",
  totalExperience: "Total experience", relevantExperience: "Relevant experience", currentCompany: "Current company",
  currentDesignation: "Current designation", noticePeriod: "Notice period", reasonForChange: "Reason for change",
  currentCtc: "Current CTC", expectedCtc: "Expected CTC", availableToJoin: "Available to join",
  willingToRelocate: "Willing to relocate", keySkills: "Key skills", certifications: "Certifications",
  majorProjects: "Major projects", education: "Education", employmentHistory: "Employment history",
  keyStrengths: "Key strengths", areasForDevelopment: "Areas for development", careerObjective: "Career objective",
  whyJoin: "Why join COMPANY", educationRows: "Education", employmentRows: "Employment history",
  interviewerName: "Interviewer", recommendation: "Recommendation", recommendedPosition: "Recommended position",
  recommendedCtc: "Recommended CTC", expectedJoiningDate: "Expected joining date", strengths: "Strengths observed",
  concerns: "Concerns / gaps", comments: "Additional comments",
};

const titleCase = (k: string) =>
  k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5 border-b border-border/60 last:border-0">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className="text-caption text-foreground whitespace-pre-wrap">{value}</span>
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
  const scalarEntries = Object.entries(fd)
    .filter(([k, v]) => k !== "ratings" && !isRowArray(v) && v != null && typeof v !== "object" && String(v).trim() !== "")
    .map(([k, v]) => [LABELS[k] ?? titleCase(k), String(v)] as const);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {current
              ? `${current.formType === "interview_application" ? "Application" : "Feedback"}${current.roundNumber ? ` - Round ${current.roundNumber}` : ""}`
              : "Submission"}
          </DialogTitle>
        </DialogHeader>

        {isLoading && <p className="text-caption text-muted-foreground">Loading.</p>}
        {isError && <p className="text-caption text-crit">Could not load this submission.</p>}

        {current && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-label text-foreground">{current.candidate.name}</span>
              <span className="text-caption text-muted-foreground">{current.candidate.positionTitle}</span>
              <Badge variant={current.status === "Submitted" ? "success" : "secondary"}>{current.status}</Badge>
              {current.submittedAt && (
                <span className="text-caption text-muted-foreground">
                  submitted {new Date(current.submittedAt).toLocaleDateString()}
                </span>
              )}
            </div>

            {current.formType === "interview_feedback" && (
              <div className="text-caption text-muted-foreground">
                From {current.recipientName || current.recipientEmail}
              </div>
            )}

            {current.status === "Submitted" && (
              <DownloadPdfButton
                filename={`${current.formType}-${current.candidate.name.replace(/\s+/g, "-")}`}
                label="Download PDF"
                html={() => buildInterviewSubmissionDoc(current as unknown as Record<string, unknown>)}
              />
            )}

            {current.status !== "Submitted" ? (
              <p className="text-caption text-muted-foreground">Not submitted yet - nothing to show.</p>
            ) : (
              <>
                {ratings && Object.keys(ratings).length > 0 && (
                  <div className="space-y-1">
                    <h3 className="text-overline text-muted-foreground">Evaluation</h3>
                    {Object.entries(ratings).map(([crit, rating]) => (
                      <Row key={crit} label={crit} value={String(rating)} />
                    ))}
                  </div>
                )}
                <div className="space-y-1">
                  {scalarEntries.length === 0 && tableEntries.length === 0 ? (
                    <p className="text-caption text-muted-foreground">No fields were filled in.</p>
                  ) : (
                    scalarEntries.map(([label, value]) => <Row key={label} label={label} value={value} />)
                  )}
                </div>
                {tableEntries.map(([label, list]) => (
                  <div key={label} className="space-y-1">
                    <h3 className="text-overline text-muted-foreground">{label}</h3>
                    {list.map((row, i) => (
                      <div key={i} className="rounded-field border border-border/60 p-2 text-caption text-foreground">
                        {Object.entries(row)
                          .filter(([, v]) => v != null && String(v).trim() !== "")
                          .map(([k, v]) => `${titleCase(k)}: ${String(v)}`)
                          .join(" - ")}
                      </div>
                    ))}
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
