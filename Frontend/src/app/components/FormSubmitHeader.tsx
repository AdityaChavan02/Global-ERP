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

interface FormSubmitHeaderProps {
  formTitle: string;
  storageKeyPrefix: string; // e.g. "esi_submission_"
  formType?: "esi" | "epf" | "nomination" | "onboarding"; // Form type for backend
  candidateName?: string;
  candidateEmail?: string;
  getCurrentData: () => any;
  onSubmitted?: () => void;
}

export const FormSubmitHeader: React.FC<FormSubmitHeaderProps> = ({
  formTitle,
  storageKeyPrefix,
  formType,
  candidateName = "",
  candidateEmail = "",
  getCurrentData,
  onSubmitted,
}) => {
  const [searchParams] = useSearchParams();
  const candidateId = searchParams.get("candidateId");
  const isReview = searchParams.get("review") === "true";
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (candidateId && formType) {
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
           // Ignored
         }
      };
      checkStatus();
    }
  }, [candidateId, formType]);

  if (!candidateId) return null;

  const handleSave = async () => {
    setSubmitting(true);
    try {
      const data = getCurrentData();

      // Save to backend
      if (formType && candidateName) {
        const email = candidateEmail || "no-email@provided.com";
        if (formType === "esi") {
          await submitESIFormToBackend(candidateId, candidateName, email, data);
        } else if (formType === "epf") {
          await submitEPFFormToBackend(candidateId, candidateName, email, data);
        } else if (formType === "nomination") {
          await submitNominationFormToBackend(candidateId, candidateName, email, data);
        }
        console.log(`${formTitle} saved to backend successfully`);
      } else {
        throw new Error("Missing candidate info or formType");
      }

      setSubmitted(true);
      if (onSubmitted) onSubmitted();

      alert(`${formTitle} submitted successfully! Your data has been saved.`);
    } catch (error) {
      console.error(error);
      alert("Error submitting form. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full bg-white border-b border-gray-200 py-3 px-6 flex items-center justify-between no-print sticky top-0 z-50 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="text-sm font-semibold text-gray-800">{formTitle}</div>
        <div className="h-4 w-px bg-gray-200" />
        <div className="text-xs text-gray-500">
          Candidate ID: <span className="font-mono text-gray-700">{candidateId}</span>
        </div>
        {isReview ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
            👁 HR Review Mode
          </span>
        ) : submitted ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-100">
            <CheckCircle2 className="w-3 h-3" /> Submitted
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-yellow-50 text-yellow-700 border border-yellow-100 animate-pulse">
            <AlertCircle className="w-3 h-3" /> Draft (Not Submitted)
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => window.print()}
          className="flex items-center gap-1.5 px-4 py-2 border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print / PDF
        </button>

        {!isReview && (
          <button
            onClick={handleSave}
            disabled={submitting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "#0dc74b" }}
          >
            <Save className="w-3.5 h-3.5" /> {submitting ? "Submitting..." : "Submit"}
          </button>
        )}
      </div>
    </div>
  );
};
