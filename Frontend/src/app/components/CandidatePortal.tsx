import { useEffect, useState, useCallback } from "react";
import { useSearchParams, Link } from "react-router";
import { CheckCircle2, Circle, ArrowRight, FileText, Landmark, Shield, User } from "lucide-react";
import OnboardingFormModal, { StoredOnboardingForm } from "./OnboardingFormModal";
import CandidateDocumentsModal from "./CandidateDocumentsModal";
import { notify } from "./ui/notify";
import { getCandidateAllSubmissions, submitOnboardingFormToBackend, submitCandidateDocuments } from "../services/formSubmissionApi";
import logo from "../../imports/image-1.png";

interface Candidate {
  id: string;
  name: string;
  email: string;
  department: string;
  createdAt: string;
}

export default function CandidatePortal() {
  const [searchParams] = useSearchParams();
  const candidateId = searchParams.get("candidateId") || "demo";
  const [candidate, setCandidate] = useState<Candidate | null>(null);

  // Form submission statuses
  const [onboardingSubmitted, setOnboardingSubmitted] = useState(false);
  const [esiSubmitted, setEsiSubmitted] = useState(false);
  const [epfSubmitted, setEpfSubmitted] = useState(false);
  const [nominationSubmitted, setNominationSubmitted] = useState(false);
  const [documentsSubmitted, setDocumentsSubmitted] = useState(false);

  const [onboardingStatus, setOnboardingStatus] = useState("Pending");
  const [esiStatus, setEsiStatus] = useState("Pending");
  const [epfStatus, setEpfStatus] = useState("Pending");
  const [nominationStatus, setNominationStatus] = useState("Pending");

  // Onboarding Modal state
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);

  const [onboardingData, setOnboardingData] = useState<any>(null);

  const loadStatus = useCallback(async () => {
    try {
      const allSubs = await getCandidateAllSubmissions(candidateId);
      if (allSubs.success) {
        const data = allSubs.data;

        if (data.onboarding) {
          setCandidate({
            id: candidateId,
            name: data.onboarding.name,
            email: data.onboarding.email,
            department: data.onboarding.department || "Engineering",
            createdAt: data.onboarding.submittedAt,
          });
          setOnboardingData(data.onboarding.formData);
          setOnboardingSubmitted(Object.keys(data.onboarding.formData || {}).length > 5);
          setOnboardingStatus(data.onboarding.status || "Pending");
          setDocumentsSubmitted(!!data.onboarding.formData?.documents);
        } else if (candidateId === "demo") {
          setCandidate({
            id: "demo",
            name: "John Doe",
            email: "john.doe@example.com",
            department: "Engineering",
            createdAt: new Date().toISOString(),
          });
        } else {
          setCandidate(null);
        }

        setEsiSubmitted(!!data.esi);
        setEpfSubmitted(!!data.epf);
        setNominationSubmitted(!!data.nomination);

        setEsiStatus(data.esi?.status || "Pending");
        setEpfStatus(data.epf?.status || "Pending");
        setNominationStatus(data.nomination?.status || "Pending");
      }
    } catch (err) {
      console.error("Failed to load status:", err);
    }
  }, [candidateId]);

  useEffect(() => {
    loadStatus();

    window.addEventListener("focus", loadStatus);
    return () => {
      window.removeEventListener("focus", loadStatus);
    };
  }, [loadStatus]);

  const handleOnboardingSubmit = async (storedForm: StoredOnboardingForm) => {
    try {
      await submitOnboardingFormToBackend(candidateId, storedForm);
      setOnboardingSubmitted(true);
      setOnboardingOpen(false);
      await loadStatus();
    } catch (err: any) {
      notify.error("Failed to submit onboarding form: " + err.message);
    }
  };

  const handleDocumentsSubmit = async (documents: { aadharUrl: string; panUrl: string; cancelledCheckUrl: string }) => {
    try {
      await submitCandidateDocuments(candidateId, documents);
      setDocumentsSubmitted(true);
      setDocumentsOpen(false);
      await loadStatus();
    } catch (err: any) {
      notify.error("Failed to submit documents: " + err.message);
      throw err; // Re-throw to handle in modal if needed
    }
  };

  if (!candidate) {
    return (
      <div className="min-h-screen bg-muted flex flex-col items-center justify-center p-4">
        <div className="bg-card border border-border rounded-card shadow-raised p-8 max-w-md w-full text-center">
          <p className="text-crit font-semibold mb-2">Invalid Access Link</p>
          <p className="text-muted-foreground text-caption">Please make sure the link you followed is correct or contact your HR department.</p>
        </div>
      </div>
    );
  }

  const forms = [
    {
      id: "onboarding",
      title: "Employee Information Form",
      description: "Submit your comprehensive profile, education details, and employment history.",
      submitted: onboardingSubmitted,
      icon: <User className="w-6 h-6 text-primary" />,
      action: () => {
        if (onboardingStatus === "Approved") return;
        setOnboardingOpen(true);
      },
      isModal: true,
      isDisabled: onboardingStatus === "Approved",
    },
    {
      id: "esi",
      title: "ESI Form - 1",
      description: "Declaration form under the Employees' State Insurance Act for health benefits.",
      submitted: esiSubmitted,
      icon: <Shield className="w-6 h-6 text-primary" />,
      link: `/esi-form?candidateId=${candidateId}`,
      isModal: false,
      isDisabled: esiStatus === "Approved",
    },
    {
      id: "epf",
      title: "EPF New Form No. 11",
      description: "Declaration form for Employees' Provident Fund and Pension Scheme.",
      submitted: epfSubmitted,
      icon: <Landmark className="w-6 h-6 text-primary" />,
      link: `/epf-form?candidateId=${candidateId}`,
      isModal: false,
      isDisabled: epfStatus === "Approved",
    },
    {
      id: "nomination",
      title: "Nomination and Declaration",
      description: "Revised Form No. 2 for declaring EPF and Pension nominees.",
      submitted: nominationSubmitted,
      icon: <FileText className="w-6 h-6 text-primary" />,
      link: `/nomination-form?candidateId=${candidateId}`,
      isModal: false,
      isDisabled: nominationStatus === "Approved",
    },
    {
      id: "documents",
      title: "Upload Documents",
      description: "Upload your Aadhar, PAN, and Cancelled Check documents.",
      submitted: documentsSubmitted,
      icon: <FileText className="w-6 h-6 text-primary" />,
      action: () => {
        setDocumentsOpen(true);
      },
      isModal: true,
      isDisabled: onboardingStatus === "Approved" && documentsSubmitted,
    },
  ];

  const completedCount = forms.filter(f => f.submitted).length;
  const progressPercent = Math.round((completedCount / forms.length) * 100);

  return (
    <div className="min-h-screen bg-muted py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="bg-card rounded-card shadow-flat border border-border p-6 mb-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full border-2 border-border flex items-center justify-center shrink-0 bg-primary/5">
              <img src={logo} alt="{{ORGANIZATION_NAME}} Logo" className="max-w-full max-h-full object-contain p-2" />
            </div>
            <div>
              <h1 className="text-section font-semibold text-primary">{"{{ORGANIZATION_NAME}}"}</h1>
              <p className="text-caption text-muted-foreground mt-0.5">Candidate Onboarding Portal</p>
            </div>
          </div>
          <div className="text-center md:text-right">
            <div className="text-caption text-muted-foreground/70">Welcome,</div>
            <div className="font-semibold text-foreground text-section">{candidate.name}</div>
            <div className="text-caption text-muted-foreground">{candidate.email} &bull; {candidate.department}</div>
          </div>
        </div>

        {/* Progress Card */}
        <div className="bg-card rounded-card shadow-flat border border-border p-6 mb-8">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="text-body font-semibold text-foreground">Your Onboarding Checklist</h2>
              <p className="text-caption text-muted-foreground mt-0.5">Please fill and submit all the 5 forms below to complete your onboarding process.</p>
            </div>
            <span className="text-page-title font-semibold text-primary">{progressPercent}%</span>
          </div>

          <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary to-brand-2 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="flex justify-between text-caption text-muted-foreground/70 mt-2">
            <span>{completedCount} of 5 Forms Completed</span>

          </div>
        </div>

        {/* Form List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {forms.map((form) => (
            <div
              key={form.id}
              className={`bg-card rounded-card shadow-flat border p-6 flex flex-col justify-between transition-all hover:shadow-raised ${form.submitted ? "border-good/25 bg-good-soft/30" : "border-border"}`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-muted rounded-card">
                    {form.icon}
                  </div>
                  {form.submitted ? (
                    <span className="flex items-center gap-1 text-caption font-semibold text-good bg-good-soft px-2.5 py-1 rounded-pill">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Submitted
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-caption font-medium text-muted-foreground/70 bg-muted px-2.5 py-1 rounded-pill">
                      <Circle className="w-3.5 h-3.5" />
                      Pending
                    </span>
                  )}
                </div>

                <h3 className="font-semibold text-foreground text-caption mb-1">{form.title}</h3>
                <p className="text-caption text-muted-foreground leading-relaxed mb-6">{form.description}</p>
              </div>

              {form.isDisabled ? (
                <button
                  disabled
                  className="w-full py-2.5 px-4 rounded-button text-caption font-semibold flex items-center justify-center gap-1.5 transition-colors bg-muted text-muted-foreground cursor-not-allowed border border-border"
                >
                  Approved (Locked)
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : form.isModal ? (
                <button
                  onClick={form.action}
                  className={`w-full py-2.5 px-4 rounded-button text-caption font-semibold flex items-center justify-center gap-1.5 transition-colors ${form.submitted
                    ? "bg-good-soft hover:bg-good-soft text-good border border-good/25"
                    : "bg-primary hover:bg-primary/90 text-primary-foreground"
                    }`}
                >
                  {form.submitted ? "Edit Submission" : "Start Form"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <Link
                  to={form.link!}
                  target="_blank"
                  className={`w-full py-2.5 px-4 rounded-button text-caption font-semibold flex items-center justify-center gap-1.5 transition-colors text-center ${form.submitted ? "bg-good-soft hover:bg-good-soft text-good border border-good/25" : "bg-primary hover:bg-primary/90 text-primary-foreground"}`}
                >
                  {form.submitted ? "Edit Submission" : "Start Form"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>

      {onboardingOpen && (
        <OnboardingFormModal
          open={onboardingOpen}
          onClose={() => setOnboardingOpen(false)}
          onSubmit={handleOnboardingSubmit}
          initialData={
            onboardingData ? {
              ...onboardingData,
              photo: null,
              photoDataUrl: onboardingData.photoDataUrl ?? null,
            } : undefined
          }
        />
      )}

      {documentsOpen && (
        <CandidateDocumentsModal
          open={documentsOpen}
          onClose={() => setDocumentsOpen(false)}
          candidateId={candidateId}
          department={candidate.department}
          onSubmit={handleDocumentsSubmit}
          existingDocuments={onboardingData?.documents}
        />
      )}
    </div>
  );
}
