import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { CheckCircle2, AlertCircle, Save, Printer } from "lucide-react";
import {
  submitESIFormToBackend,
  submitEPFFormToBackend,
  submitNominationFormToBackend,
  getESISubmission,
  getEPFSubmission,
  getNominationSubmission
} from "../services/formSubmissionApi";
import { notify } from "./ui/notify";
import { downloadFormPdf, storeFormPdf } from "../lib/formPdf";

interface FormSubmitHeaderProps {
  formTitle: string;
  storageKeyPrefix?: string; // e.g. "esi_submission_"
  formType?: "esi" | "epf" | "nomination" | "onboarding"; // Form type for backend
  candidateName?: string;
  candidateEmail?: string;
  /** CSS selector for the rendered A4 page div(s), e.g. ".esic-page" (F9). */
  pdfPageSelector?: string;
  getCurrentData: () => any;
  onSubmitted?: () => void;
}

export const FormSubmitHeader: React.FC<FormSubmitHeaderProps> = ({
  formTitle,
  formType,
  candidateName = "",
  candidateEmail = "",
  pdfPageSelector,
  getCurrentData,
  onSubmitted,
}) => {
  const [searchParams] = useSearchParams();
  const candidateId = searchParams.get("candidateId");
  const isReview = searchParams.get("review") === "true";
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const canStorePdf =
    formType === "esi" || formType === "epf" || formType === "nomination";

  const handleDownloadPdf = async () => {
    if (!pdfPageSelector) {
      window.print();
      return;
    }
    setDownloadingPdf(true);
    try {
      const safeName = (candidateName || "candidate").replace(/[^A-Za-z0-9_-]+/g, "_");
      await downloadFormPdf(pdfPageSelector, `${formType || "form"}-${safeName}.pdf`);
    } catch (err) {
      console.error(err);
      notify.error("We couldn't generate the PDF. Please try again just now. Please try again.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  useEffect(() => {
    if (!candidateId || !formType) return;

    const checkStatus = async () => {
      try {
        if (formType === "esi") {
          const res = await getESISubmission(candidateId);
          if (res.success && res.data) setSubmitted(true);
        } else if (formType === "epf") {
          const res = await getEPFSubmission(candidateId);
          if (res.success && res.data) setSubmitted(true);
        } else if (formType === "nomination") {
          const res = await getNominationSubmission(candidateId);
          if (res.success && res.data) setSubmitted(true);
        }
      } catch (e) {
        // ignore
      }
    };

    checkStatus();
  }, [candidateId, formType]);

  if (!candidateId) return null;

  const handleSave = async () => {
    setSubmitting(true);
    try {
      const data = getCurrentData();
      if (!formType || !candidateId) throw new Error("Missing candidate info or formType");

      const email = candidateEmail || "no-email@provided.com";
      if (formType === "esi") await submitESIFormToBackend(candidateId, candidateName, email, data);
      else if (formType === "epf") await submitEPFFormToBackend(candidateId, candidateName, email, data);
      else if (formType === "nomination") await submitNominationFormToBackend(candidateId, candidateName, email, data);

      setSubmitted(true);
      if (onSubmitted) onSubmitted();
      notify.success(`${formTitle} submitted successfully! Your data has been saved.`);

      // Capture the rendered company-format form and file it against the
      // submission (F9). Best-effort - a failure here must not block submit.
      if (canStorePdf && pdfPageSelector) {
        try {
          await storeFormPdf(formType as "esi" | "epf" | "nomination", candidateId, pdfPageSelector, `${formType}-${candidateId}.pdf`);
        } catch (pdfErr) {
          console.error("Could not store form PDF:", pdfErr);
        }
      }
    } catch (err) {
      console.error(err);
      notify.error("Problem submitting form. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full bg-card border-b border-border py-3 px-6 flex items-center justify-between no-print sticky top-0 z-50 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="text-caption font-semibold text-foreground">{formTitle}</div>
        <div className="h-4 w-px bg-secondary" />
        <div className="text-caption text-muted-foreground">
          Candidate ID: <span className="font-mono text-foreground">{candidateId}</span>
        </div>
        {isReview ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill text-caption font-semibold bg-primary/10 text-primary border border-primary/20">
            HR Review Mode
          </span>
        ) : submitted ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill text-caption font-semibold bg-good-soft text-good border border-good/20">
            <CheckCircle2 className="w-3 h-3" /> Submitted
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill text-caption font-semibold bg-warn-soft text-warn border border-warn/25 animate-pulse">
            <AlertCircle className="w-3 h-3" /> Draft (Not Submitted)
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={handleDownloadPdf}
          disabled={downloadingPdf}
          className="flex items-center gap-1.5 px-4 py-2 border border-border rounded-button text-caption font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
        >
          <Printer className="w-3.5 h-3.5" /> {downloadingPdf ? "Preparing..." : "Download PDF"}
        </button>

        {!isReview && (
          <button
            onClick={handleSave}
            disabled={submitting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-button text-caption font-medium text-primary-foreground bg-brand-2 hover:bg-brand-2/90 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {submitting ? "Submitting..." : "Submit"}
          </button>
        )}
      </div>
    </div>
  );
};
