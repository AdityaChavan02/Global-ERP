import { WriteButton } from "../ui/view-only";
import { useEffect, useState, useMemo } from "react";
import { Plus, Copy, Check, ExternalLink, Eye, FileText, CheckCircle2, Clock, FileCheck2, CircleDashed, ArrowRight } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import OnboardingFormModal, { StoredOnboardingForm, OnboardingSubmission } from "../OnboardingFormModal";
import { DEPARTMENT_NAMES } from "../../config/departments";
import ZstdDocumentLink from "../ZstdDocumentLink";
import { notify } from "../ui/notify";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { getAllAssetAssignments } from "../../services/assetApi";
import { SharedLogo } from "../SharedLogo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { useNavigate } from "react-router";
import { hiringApi, PipelineRow } from "../../services/hiringApi";
import {
  toFormState,
  buildEmployeeFormHtml,
  buildESIFormHtml,
  buildEPFFormHtml,
  buildNominationFormHtml,
} from "../../utils/hrDocumentBuilders";
import {
  getAllOnboardingSubmissions,
  getAllESISubmissions,
  getAllEPFSubmissions,
  getAllNominationSubmissions,
  submitOnboardingFormToBackend,
  updateESIStatus,
  updateEPFStatus,
  updateNominationStatus,
} from "../../services/formSubmissionApi";
import { getEmployeesPaged, approveOnboardingForm, getEmployeeByEmpNo, updateEmployee } from "../../services/adminApi";
import { generatePdfFromHtml } from "../../utils/pdfGenerator";
import { uploadFile as uploadFileToR2 } from "../../utils/supabaseStorage";
import { RowActions } from "../ui/row-actions";
import { EmployeeDocumentPreviewDrawer, PreviewDoc } from "./EmployeeDocumentPreviewDrawer";
import { EmployeeDocumentDownloadDrawer } from "./EmployeeDocumentDownloadDrawer";

// Relocated from AdminDashboard.tsx's "Onboarding Pending" tab - HR-only
// feature, no longer reachable from the Admin Dashboard. The one behavioral
// difference from the original: resolveEmpNoAsync no longer checks a local
// in-memory Master Employee cache before falling back to a backend search
// (that cache lived in AdminDashboard's "Master Emp Data" tab, which this
// component doesn't have) - it goes straight to the backend search, same
// end result, one extra round-trip in the cases that would have hit cache.

function StatusDot({ state, label }: { state: "done" | "pending" | "none" | "doc", label: string }) {
  if (state === "done") {
    return (
      <div className="flex items-center" title={label} aria-label={label}>
        <CheckCircle2 className="w-4 h-4 text-good" />
        <span className="sr-only">{label}</span>
      </div>
    );
  }
  if (state === "pending") {
    return (
      <div className="flex items-center" title={label} aria-label={label}>
        <Clock className="w-4 h-4 text-warn" />
        <span className="sr-only">{label}</span>
      </div>
    );
  }
  if (state === "doc") {
    return (
      <div className="flex items-center" title={label} aria-label={label}>
        <FileCheck2 className="w-4 h-4 text-good" />
        <span className="sr-only">{label}</span>
      </div>
    );
  }
  return (
    <div className="flex items-center" title={label} aria-label={label}>
      <CircleDashed className="w-4 h-4 text-muted-foreground/50" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default function OnboardingHrms() {
  const [onboarding, setOnboarding] = useState<OnboardingSubmission[]>([]);
  const [candidates, setCandidates] = useState<{ id: string; name: string; email: string; department: string; createdAt: string }[]>([]);
  const [esiForms, setEsiForms] = useState<any[]>([]);
  const [epfForms, setEpfForms] = useState<any[]>([]);
  const [nomForms, setNomForms] = useState<any[]>([]);

  const [onboardingPage, setOnboardingPage] = useState(0);
  const [onboardingLimit] = useState(20);
  const [onboardingTotal, setOnboardingTotal] = useState<number | null>(null);
  const [onboardingLoading, setOnboardingLoading] = useState(false);

  const [newCandName, setNewCandName] = useState("");
  const [newCandEmail, setNewCandEmail] = useState("");
  const [newCandDept, setNewCandDept] = useState("");
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [generatedLinks, setGeneratedLinks] = useState<{
    portal: string;
    onboarding: string;
    esi: string;
    epf: string;
    nomination: string;
  } | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [activeSubmission, setActiveSubmission] = useState<OnboardingSubmission | null>(null);

  const [candidateSearch, setCandidateSearch] = useState("");
  const [obTab, setObTab] = useState<"generate" | "candidates">("candidates");
  const [formsDrawer, setFormsDrawer] = useState<{ name: string; mode: "preview" | "download" } | null>(null);
  const [formsDocs, setFormsDocs] = useState<PreviewDoc[]>([]);
  const [formsLoading, setFormsLoading] = useState(false);
  const [loginPromptData, setLoginPromptData] = useState<{ id: string; empNo: string } | null>(null);

  // System Role: set before approving to also create the employee's login.
  const [approveRole, setApproveRole] = useState("");
  const [approveLoginEmail, setApproveLoginEmail] = useState("");
  const [createdLogin, setCreatedLogin] = useState<{ email: string; personalEmail: string | null; role: string; tempPassword: string } | null>(null);

  const fetchOnboardingPage = async (page: number, limit: number, search?: string) => {
    setOnboardingLoading(true);
    try {
      const offset = page * limit;
      const res = await getAllOnboardingSubmissions({ search: search?.trim() || undefined, limit, offset });
      if (res && res.success) {
        setOnboarding(res.data.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          status: s.status === "Approved" ? "Saved" : "Pending",
          submittedAt: s.submittedAt,
          form: s.formData || {},
        })));

        setCandidates(res.data.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          createdAt: s.submittedAt,
        })));

        setOnboardingTotal(typeof res.total === "number" ? res.total : null);
      }
    } catch (e) {
      console.error("Failed to fetch onboarding page:", e);
    } finally {
      setOnboardingLoading(false);
    }
  };

  const [assetAssignments, setAssetAssignments] = useState<any[]>([]);

  const loadOnboardingData = async () => {
    try {
      const [esiRes, epfRes, nomRes, assetRes] = await Promise.all([
        getAllESISubmissions(),
        getAllEPFSubmissions(),
        getAllNominationSubmissions(),
        getAllAssetAssignments(),
      ]);
      await fetchOnboardingPage(onboardingPage, onboardingLimit);
      if (esiRes.success) setEsiForms(esiRes.data);
      if (epfRes.success) setEpfForms(epfRes.data);
      if (nomRes.success) setNomForms(nomRes.data);
      if (assetRes.success) setAssetAssignments(assetRes.data);
    } catch (err) {
      console.error("Failed to load onboarding data:", err);
    }
  };

  useEffect(() => {
    loadOnboardingData();
  }, []);

  useEffect(() => {
    fetchOnboardingPage(onboardingPage, onboardingLimit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingPage]);

  const candidateRows = useMemo(() => {
    return candidates.map((cand) => {
      const submission = onboarding.find((s) => s.id === cand.id);

      const esiForm = esiForms.find((e) => e.candidateId === cand.id);
      const epfForm = epfForms.find((e) => e.candidateId === cand.id);
      const nomForm = nomForms.find((e) => e.candidateId === cand.id);

      const isSubmitted = submission && Object.keys(submission.form || {}).length > 5;
      
      // employeeNumber might be null if not approved yet, but let's check assetAssignments via employeeId
      // Sometimes assetAssignment uses candId if employee record is not made? No, it uses employeeId.
      const empNo = submission?.form?.employeeNumber;
      const hasAssets = !!empNo && assetAssignments.some(a => a.employeeId === empNo && a.assets?.length > 0);

      const isFullyOnboarded = submission?.status === "Saved" && hasAssets;

      return {
        id: cand.id,
        name: cand.name,
        email: cand.email,
        department: cand.department,
        createdAt: cand.createdAt,
        submission: isSubmitted ? submission : undefined,
        esiForm,
        epfForm,
        nomForm,
        hasEsi: !!esiForm,
        hasEpf: !!epfForm,
        hasNomination: !!nomForm,
        hasAssets,
        isFullyOnboarded,
      };
    });
  }, [candidates, onboarding, esiForms, epfForms, nomForms, assetAssignments]);

  const { inProgressRows, completedRows } = useMemo(() => {
    let rows = candidateRows;
    if (candidateSearch) {
      const lower = candidateSearch.toLowerCase();
      rows = candidateRows.filter(r => 
        r.name.toLowerCase().includes(lower) || 
        (r.email && r.email.toLowerCase().includes(lower)) || 
        (r.department && r.department.toLowerCase().includes(lower))
      );
    }
    
    return {
      inProgressRows: rows.filter(r => !r.isFullyOnboarded),
      completedRows: rows.filter(r => r.isFullyOnboarded),
    };
  }, [candidateRows, candidateSearch]);

  const handleGenerateLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandName.trim() || !newCandEmail.trim()) return;

    // The id is the candidate's key to their own forms, so it must not be guessable.
    const candId = "cand_" + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

    try {
      await submitOnboardingFormToBackend(candId, {
        name: newCandName,
        presentEmail: newCandEmail,
        department: newCandDept || "HR/ADMIN"
      });
      await loadOnboardingData();
    } catch (err) {
      notify.error("Failed to create candidate in backend.");
      return;
    }

    const origin = window.location.origin;
    setGeneratedLinks({
      portal: `${origin}/candidate-portal?candidateId=${candId}`,
      onboarding: `${origin}/candidate-portal?candidateId=${candId}`,
      esi: `${origin}/esi-form?candidateId=${candId}`,
      epf: `${origin}/epf-form?candidateId=${candId}`,
      nomination: `${origin}/nomination-form?candidateId=${candId}`,
    });
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLinkKey(key);
    setTimeout(() => setCopiedLinkKey(null), 2000);
  };

  const sendCandidateLinksEmail = async () => {
    if (!generatedLinks || !newCandEmail || !newCandName) {
      notify.error("Please generate links first and ensure candidate email is filled");
      return;
    }

    setEmailSending(true);
    try {
      const response = await fetch("/api/mail/admin/send-candidate-links", { method: "POST",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({
          email: newCandEmail,
          candidateName: newCandName,
          department: newCandDept || "HR/ADMIN",
          links: generatedLinks,
        }),
      });

      if (response.ok) {
        setEmailSent(true);
        setTimeout(() => {
          setEmailSent(false);
          setGeneratedLinks(null);
          setNewCandName("");
          setNewCandEmail("");
          setNewCandDept("");
        }, 3000);
      } else {
        const error = await response.json();
        notify.error(`Failed to send email: ${error.message}`);
      }
    } catch (error) {
      console.error("Error sending email:", error);
      notify.error("Error sending email. Please check your backend connection.");
    } finally {
      setEmailSending(false);
    }
  };

  const openReview = (submission: OnboardingSubmission) => {
    setActiveSubmission(submission);
    setReviewOpen(true);
  };

  const saveSubmission = async (storedForm: StoredOnboardingForm) => {
    if (!activeSubmission) return;
    try {
      const empNo = storedForm.employeeNumber || `EMP-${Date.now()}`;
      await submitOnboardingFormToBackend(activeSubmission.id, storedForm);
      
      try {
        const html = buildEmployeeFormHtml(storedForm);
        const pdfFile = await generatePdfFromHtml(html, 'onboarding-form.pdf');
        const { downloadURL } = await uploadFileToR2(pdfFile, 'pdfs');
        const emp = await getEmployeeByEmpNo(empNo);
        const docs = (emp as any).documents || {};
        await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL } });
        notify.success('Onboarding PDF generated and saved.');
      } catch (pdfErr) {
        console.error('Auto PDF generation failed:', pdfErr);
      }
      
      await loadOnboardingData();
      const subId = activeSubmission.id;
      setReviewOpen(false);
      setLoginPromptData({ id: subId, empNo });
    } catch (e: any) {
      notify.error("Failed to save to master: " + e.message);
    }
  };

  const handleLoginCreation = async () => {
    if (!loginPromptData) return;
    try {
      const approveRes = await approveOnboardingForm(loginPromptData.id, loginPromptData.empNo, {
        systemRole: approveRole || undefined,
        loginEmail: approveLoginEmail.trim() || undefined,
      });
      if (approveRes.login) {
        setCreatedLogin(approveRes.login);
        notify.success(`Login created for ${approveRes.login.email}.`);
      }
      setApproveRole("");
      setApproveLoginEmail("");
      setLoginPromptData(null);
      await loadOnboardingData();
    } catch (e: any) {
      notify.error("Failed to create login: " + e.message);
    }
  };
  
  const skipLoginCreation = async () => {
    if (!loginPromptData) return;
    try {
      await approveOnboardingForm(loginPromptData.id, loginPromptData.empNo, {});
      setLoginPromptData(null);
      await loadOnboardingData();
    } catch (e: any) {
      notify.error("Failed to approve candidate: " + e.message);
    }
  };

  const resolveEmpNoAsync = async (row: any) => {
    if (row.submission?.form?.employeeNumber) return row.submission.form.employeeNumber;

    const candId = row.id;
    const emailKey = (row.email || row.submission?.form?.presentEmail || row.submission?.form?.permanentEmail || (row.submission?.form as any)?.email || "").trim().toLowerCase();

    try {
      if (candId) {
        const res: any = await getEmployeesPaged({ search: candId, limit: 10 });
        if (res && res.success && res.data.length > 0) {
          const exactMatch = res.data.find((e: any) => e.candidateId === candId);
          if (exactMatch) return exactMatch.EMPNO;
          return res.data[0].EMPNO;
        }
      }

      if (emailKey) {
        const res: any = await getEmployeesPaged({ search: emailKey, limit: 10 });
        if (res && res.success && res.data.length > 0) {
          return res.data[0].EMPNO;
        }
      }

      const searchName = row.name || row.candName;
      if (searchName) {
        const res: any = await getEmployeesPaged({ search: searchName, limit: 10 });
        if (res && res.success && res.data.length > 0) {
          return res.data[0].EMPNO;
        }
      }
    } catch (e) {
      console.error('[resolveEmpNoAsync] Failed to resolve employee number via search:', e);
    }
    return null;
  };

  const handleGeneratePdf = async (row: any) => {
    const form = row.submission!.form;
    notify.info("Generating and saving Onboarding PDF...");
    try {
      const empNo = await resolveEmpNoAsync(row);
      if (!empNo) {
        notify.error("Cannot generate PDF: employee not yet approved.");
        return false;
      }
      const html = buildEmployeeFormHtml(form);
      const file = await generatePdfFromHtml(html, 'onboarding-form.pdf');
      const { downloadURL } = await uploadFileToR2(file, 'pdfs');
      const emp = await getEmployeeByEmpNo(empNo);
      const docs = (emp as any).documents || {};
      await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL } });
      await loadOnboardingData();
      notify.success("Onboarding PDF saved successfully.");
    } catch (e: any) {
      notify.error("Failed to generate and save PDF.");
      console.error('[handleGeneratePdf]', e);
    }
    return true;
  };

  const openFormsDrawer = (row: (typeof candidateRows)[number], mode: "preview" | "download") => {
    formsDocs.forEach((d) => URL.revokeObjectURL(d.url));
    setFormsDocs([]);
    setFormsDrawer({ name: row.name, mode });
    setFormsLoading(true);
    void (async () => {
      const docs: PreviewDoc[] = [];
      const add = async (label: string, html: string) => {
        try {
          const file = await generatePdfFromHtml(html, `${label}.pdf`);
          docs.push({ label, url: URL.createObjectURL(file) });
        } catch { /* skip a form that fails to render */ }
      };
      if (row.submission?.form) await add("Onboarding Form", buildEmployeeFormHtml(row.submission.form));
      if (row.esiForm?.formData) await add("ESI Form 1", buildESIFormHtml(row.esiForm.formData));
      if (row.epfForm?.formData) await add("EPF Form 11", buildEPFFormHtml(row.epfForm.formData));
      if (row.nomForm?.formData) await add("Nomination Form", buildNominationFormHtml(row.nomForm.formData));
      setFormsDocs(docs);
      setFormsLoading(false);
    })();
  };

  const closeFormsDrawer = () => {
    formsDocs.forEach((d) => URL.revokeObjectURL(d.url));
    setFormsDocs([]);
    setFormsDrawer(null);
  };

  return (
    <PageContainer title="Onboarding">
      <>
        <HiringPipelineStrip
          onChanged={loadOnboardingData}
          onViewForms={(row) => {
            setObTab("generate");
            const match = candidateRows.find((c) => c.id === row.id);
            if (match) openFormsDrawer(match, "preview");
          }}
        />

        <div className="mb-5 flex items-center gap-4 border-b border-border">
          {([
            { id: "candidates", label: "Candidates" },
            { id: "generate", label: "Generate & send" },
          ] as const).map((t) => (
            <button
              key={t.id}
              onClick={() => setObTab(t.id)}
              className={`-mb-px px-1 py-2.5 text-label border-b-2 transition-colors ${
                obTab === t.id
                  ? "border-foreground text-foreground"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {obTab === "generate" && (
        <div className="mb-6 space-y-6">
        <div className="bg-card border border-border rounded-card p-5">
          <div className="mb-4 border-b border-border pb-3">
            <h2 className="text-section text-foreground">Candidate onboarding link generator</h2>
            <p className="text-caption text-muted-foreground mt-1">
              Generate secure form links for candidate onboarding. Candidates can submit forms one by one.
            </p>
          </div>

          <form onSubmit={handleGenerateLinks} className="grid grid-cols-1 @lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <Label className="text-caption">Candidate full name</Label>
              <Input type="text" required value={newCandName} onChange={(e) => setNewCandName(e.target.value)} placeholder="Enter full name" />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Candidate email address</Label>
              <Input type="email" required value={newCandEmail} onChange={(e) => setNewCandEmail(e.target.value)} placeholder="Enter email address" />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Department</Label>
              <Combobox
                value={newCandDept || "HR/ADMIN"}
                onChange={setNewCandDept}
                allowCreate
                options={DEPARTMENT_NAMES}
                placeholder="Select or type"
                searchPlaceholder="Search or type..."
              />
            </div>
            <Button write type="submit" className="w-full">
              <Plus className="w-4 h-4" /> Generate package
            </Button>
          </form>

          {generatedLinks && (
            <div className="mt-5 bg-muted/50 border border-border rounded-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h3 className="text-label text-foreground">Onboarding package generated</h3>
                <button
                  onClick={() => setGeneratedLinks(null)}
                  className="text-caption text-muted-foreground hover:text-foreground transition-colors"
                >
                  Clear links
                </button>
              </div>

              <div className="bg-good-soft border border-good/30 rounded-field p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[220px]">
                  <div className="text-label text-good">Send to candidate email</div>
                  <p className="text-caption text-good/90 mt-0.5">
                    Send every form link to {newCandEmail} in one formatted email.
                  </p>
                </div>
                <Button write onClick={sendCandidateLinksEmail} disabled={emailSending} size="sm" className="bg-good hover:bg-good/90 whitespace-nowrap">
                  {emailSending ? "Sending." : emailSent ? <><Check className="w-3.5 h-3.5" /> Email sent</> : <><FileText className="w-3.5 h-3.5" /> Send email</>}
                </Button>
              </div>

              <div className="bg-primary/5 border border-primary/20 rounded-field p-3 flex flex-col @lg:flex-row items-start @lg:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-label text-primary">Consolidated onboarding portal (recommended)</div>
                  <p className="text-caption text-primary/90 mt-0.5">
                    Send this single link. The candidate submits all four forms from one portal.
                  </p>
                  <div className="font-mono text-caption bg-card border border-primary/20 px-2.5 py-1 rounded-field text-primary break-all select-all mt-1.5">
                    {generatedLinks.portal}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button onClick={() => copyToClipboard(generatedLinks.portal, "portal")} size="sm" variant="secondary">
                    {copiedLinkKey === "portal" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLinkKey === "portal" ? "Copied" : "Copy"}
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <a href={generatedLinks.portal} target="_blank" rel="noreferrer"><ExternalLink className="w-3.5 h-3.5" /> Open</a>
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-overline text-muted-foreground">Or send individual form links</div>
                {[
                  { key: "onb", label: "1. Onboarding info form", url: generatedLinks.onboarding },
                  { key: "esi", label: "2. ESI form 1", url: generatedLinks.esi },
                  { key: "epf", label: "3. EPF new form no. 11", url: generatedLinks.epf },
                  { key: "nom", label: "4. Nomination form (form 2)", url: generatedLinks.nomination },
                ].map((item) => (
                  <div key={item.key} className="flex flex-col @lg:flex-row @lg:items-center justify-between gap-2 p-2 bg-card border border-border rounded-field">
                    <span className="text-caption text-foreground shrink-0">{item.label}</span>
                    <div className="font-mono text-caption text-muted-foreground break-all select-all flex-1 md:mx-3 bg-muted/50 px-2 py-0.5 rounded-field border border-border">
                      {item.url}
                    </div>
                    <div className="flex gap-1 shrink-0 self-end md:self-auto">
                      <button onClick={() => copyToClipboard(item.url, item.key)} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-field transition-colors" title="Copy link">
                        {copiedLinkKey === item.key ? <Check className="w-3.5 h-3.5 text-good" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <a href={item.url} target="_blank" rel="noreferrer" className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-field transition-colors" title="Open link">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h3 className="text-label font-semibold text-foreground">Generated packages</h3>
            <p className="text-caption text-muted-foreground mt-0.5">Every candidate a package was generated for. Open the eye to review their submitted forms as PDFs, or download them.</p>
          </div>
          <div className="overflow-x-auto min-w-0">
            <table className="w-full text-caption">
              <thead className="bg-muted">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Candidate</th>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Department</th>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Forms submitted</th>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Generated</th>
                  <th className="px-4 py-2.5 w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {candidateRows.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">No packages generated yet.</td></tr>
                ) : (
                  candidateRows.map((row) => {
                    const submitted = (row.submission ? 1 : 0) + (row.hasEsi ? 1 : 0) + (row.hasEpf ? 1 : 0) + (row.hasNomination ? 1 : 0);
                    return (
                      <tr key={row.id} className="hover:bg-muted/40">
                        <td className="px-4 py-3">
                          <div className="text-label text-foreground">{row.name}</div>
                          <div className="text-caption text-muted-foreground">{row.email}</div>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{row.department || "-"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{submitted} / 4</td>
                        <td className="px-4 py-3 text-muted-foreground">{new Date(row.createdAt).toLocaleDateString("en-GB")}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => openFormsDrawer(row, "preview")}
                              disabled={submitted === 0}
                              title="Review submitted forms"
                              aria-label="Review submitted forms"
                              className="rounded-field p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <RowActions
                              moreActions={[
                                { kind: "download", label: "Download forms", disabled: submitted === 0, onClick: () => openFormsDrawer(row, "download") },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        </div>
        )}

        {createdLogin && (
          <div className="bg-good-soft border border-good/30 rounded-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-caption text-good">
              <span className="font-bold">Login created</span> as {createdLogin.role}.
              Company email: <span className="font-mono font-bold select-all">{createdLogin.email}</span>.
              Temporary password: <span className="font-mono font-bold select-all">{createdLogin.tempPassword}</span>.
              {createdLogin.personalEmail
                ? ` Send these to the joiner's personal address (${createdLogin.personalEmail}) on their joining date.`
                : " Shown only once, share it securely."}
            </div>
            <button
              onClick={() => setCreatedLogin(null)}
              className="text-caption font-medium text-good cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {obTab === "candidates" && (
        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="p-4 border-b border-border">
            <Input
              placeholder="Search candidates by name, email or department"
              value={candidateSearch} 
              onChange={(e) => setCandidateSearch(e.target.value)} 
            />
            <div className="text-caption text-muted-foreground mt-2">{inProgressRows.length} in progress, {completedRows.length} completed</div>
          </div>
          <div className="overflow-x-auto min-w-0">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  {["Candidate", "Department", "Onboarding form", "ESI form 1", "EPF form 11", "Nomination (form 2)", "Documents"].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-caption font-bold text-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {inProgressRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-caption text-muted-foreground">
                      No active onboarding workflows. Use the Generate &amp; send tab to start.
                    </td>
                  </tr>
                ) : (
                  inProgressRows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="text-label text-foreground">{row.name}</div>
                        <div className="text-caption text-muted-foreground mt-0.5">{row.email}</div>
                      </td>

                      <td className="px-4 py-3 text-caption text-muted-foreground">
                        {row.department}
                      </td>

                      <td className="px-4 py-3">
                        {row.submission ? (
                          <div className="flex flex-col gap-1.5">
                            <StatusDot state={row.submission.status === "Saved" ? "done" : "pending"} label={row.submission.status === "Saved" ? "Saved to Master" : "Submitted"} />
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => openReview(row.submission!)}
                                className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> Review
                              </button>
                              {row.submission.status === "Saved" && (
                                <WriteButton
                                  onClick={() => handleGeneratePdf(row)}
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5 cursor-pointer"
                                >
                                  <FileText className="w-3 h-3" /> PDF
                                </WriteButton>
                              )}
                            </div>
                          </div>
                        ) : (
                          <StatusDot state="none" label="Pending Form" />
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.hasEsi ? (
                          <div className="flex flex-col gap-1.5">
                            <StatusDot state={row.esiForm?.status === "Approved" ? "done" : "pending"} label={row.esiForm?.status === "Approved" ? "Checked" : "Submitted"} />
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/esi-form?candidateId=${row.id}&review=true`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5"
                              >
                                <Eye className="w-3 h-3" /> Review
                              </a>
                              {row.esiForm?.pdfUrl && (
                                <a
                                  href={row.esiForm.pdfUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5"
                                >
                                  <FileText className="w-3 h-3" /> PDF
                                </a>
                              )}
                              {row.esiForm?.status !== "Approved" && (
                                <WriteButton
                                  onClick={async () => {
                                    try {
                                      notify.info("Generating PDF and checking form...");
                                      await updateESIStatus(row.esiForm.id, "Approved");
                                      const empNo = await resolveEmpNoAsync(row);
                                      if (!empNo) {
                                        throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                      }
                                      let downloadURL: string = row.esiForm.pdfUrl || "";
                                      if (!downloadURL) {
                                        const html = buildESIFormHtml(row.esiForm.formData);
                                        const file = await generatePdfFromHtml(html, 'esi-form.pdf');
                                        ({ downloadURL } = await uploadFileToR2(file, 'pdfs'));
                                      }
                                      const emp = await getEmployeeByEmpNo(empNo);
                                      const docs = emp.documents || {};
                                      await updateEmployee(empNo, { documents: { ...docs, esiPdfUrl: downloadURL } });
                                      await loadOnboardingData();
                                      notify.success("ESI Form checked and PDF saved.");
                                    } catch (e: any) {
                                      notify.error("Failed to check form: " + e.message);
                                      console.error(e);
                                    }
                                  }}
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Mark Checked
                                </WriteButton>
                              )}
                            </div>
                          </div>
                        ) : (
                          <StatusDot state="none" label="Pending Form" />
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.hasEpf ? (
                          <div className="flex flex-col gap-1.5">
                            <StatusDot state={row.epfForm?.status === "Approved" ? "done" : "pending"} label={row.epfForm?.status === "Approved" ? "Checked" : "Submitted"} />
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/epf-form?candidateId=${row.id}&review=true`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5"
                              >
                                <Eye className="w-3 h-3" /> Review
                              </a>
                              {row.epfForm?.pdfUrl && (
                                <a
                                  href={row.epfForm.pdfUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5"
                                >
                                  <FileText className="w-3 h-3" /> PDF
                                </a>
                              )}
                              {row.epfForm?.status !== "Approved" && (
                                <WriteButton
                                  onClick={async () => {
                                    try {
                                      notify.info("Generating PDF and checking form...");
                                      await updateEPFStatus(row.epfForm.id, "Approved");
                                      const empNo = await resolveEmpNoAsync(row);
                                      if (!empNo) {
                                        throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                      }
                                      let downloadURL: string = row.epfForm.pdfUrl || "";
                                      if (!downloadURL) {
                                        const html = buildEPFFormHtml(row.epfForm.formData);
                                        const file = await generatePdfFromHtml(html, 'epf-form.pdf');
                                        ({ downloadURL } = await uploadFileToR2(file, 'pdfs'));
                                      }
                                      const emp = await getEmployeeByEmpNo(empNo);
                                      const docs = emp.documents || {};
                                      await updateEmployee(empNo, { documents: { ...docs, epfPdfUrl: downloadURL } });
                                      await loadOnboardingData();
                                      notify.success("EPF Form checked and PDF saved.");
                                    } catch (e: any) {
                                      notify.error("Failed to check form: " + e.message);
                                      console.error(e);
                                    }
                                  }}
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Mark Checked
                                </WriteButton>
                              )}
                            </div>
                          </div>
                        ) : (
                          <StatusDot state="none" label="Pending Form" />
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.hasNomination ? (
                          <div className="flex flex-col gap-1.5">
                            <StatusDot state={row.nomForm?.status === "Approved" ? "done" : "pending"} label={row.nomForm?.status === "Approved" ? "Checked" : "Submitted"} />
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/nomination-form?candidateId=${row.id}&review=true`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5"
                              >
                                <Eye className="w-3 h-3" /> Review
                              </a>
                              {row.nomForm?.pdfUrl && (
                                <a
                                  href={row.nomForm.pdfUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5"
                                >
                                  <FileText className="w-3 h-3" /> PDF
                                </a>
                              )}
                              {row.nomForm?.status !== "Approved" && (
                                <WriteButton
                                  onClick={async () => {
                                    try {
                                      notify.info("Generating PDF and checking form...");
                                      await updateNominationStatus(row.nomForm.id, "Approved");
                                      const empNo = await resolveEmpNoAsync(row);
                                      if (!empNo) {
                                        throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                      }
                                      let downloadURL: string = row.nomForm.pdfUrl || "";
                                      if (!downloadURL) {
                                        const html = buildNominationFormHtml(row.nomForm.formData);
                                        const file = await generatePdfFromHtml(html, 'nomination-form.pdf');
                                        ({ downloadURL } = await uploadFileToR2(file, 'pdfs'));
                                      }
                                      const emp = await getEmployeeByEmpNo(empNo);
                                      const docs = emp.documents || {};
                                      await updateEmployee(empNo, { documents: { ...docs, nominationPdfUrl: downloadURL } });
                                      await loadOnboardingData();
                                      notify.success("Nomination Form checked and PDF saved.");
                                    } catch (e: any) {
                                      notify.error("Failed to check form: " + e.message);
                                      console.error(e);
                                    }
                                  }}
                                  className="text-caption text-good hover:text-good font-medium flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Mark Checked
                                </WriteButton>
                              )}
                            </div>
                          </div>
                        ) : (
                          <StatusDot state="none" label="Pending Form" />
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.submission?.form?.documents ? (
                          <div className="flex flex-col gap-1.5">
                            <StatusDot state="doc" label="Uploaded" />
                            <div className="flex flex-col gap-1 mt-1">
                              {row.submission.form.documents.aadharUrl && (
                                <ZstdDocumentLink url={row.submission.form.documents.aadharUrl} className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5">
                                  <ExternalLink className="w-3 h-3" /> Aadhar
                                </ZstdDocumentLink>
                              )}
                              {row.submission.form.documents.panUrl && (
                                <ZstdDocumentLink url={row.submission.form.documents.panUrl} className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5">
                                  <ExternalLink className="w-3 h-3" /> PAN
                                </ZstdDocumentLink>
                              )}
                              {row.submission.form.documents.cancelledCheckUrl && (
                                <ZstdDocumentLink url={row.submission.form.documents.cancelledCheckUrl} className="text-caption text-primary hover:text-primary font-medium flex items-center gap-0.5">
                                  <ExternalLink className="w-3 h-3" /> Cancelled Check
                                </ZstdDocumentLink>
                              )}
                            </div>
                          </div>
                        ) : (
                          <StatusDot state="none" label="Pending" />
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {completedRows.length > 0 && (
            <div className="mt-8 border-t border-border pt-4 px-4">
              <h3 className="text-section font-semibold text-good mb-4 flex items-center gap-2">
                <Check className="w-5 h-5" /> Successfully Onboarded
              </h3>
              <div className="overflow-x-auto min-w-0 border border-border rounded-md">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="px-4 py-2.5 text-left text-caption font-bold text-foreground">Candidate</th>
                      <th className="px-4 py-2.5 text-left text-caption font-bold text-foreground">Department</th>
                      <th className="px-4 py-2.5 text-left text-caption font-bold text-foreground">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {completedRows.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="text-label text-foreground">{row.name}</div>
                          <div className="text-caption text-muted-foreground mt-0.5">{row.email}</div>
                        </td>
                        <td className="px-4 py-3 text-caption text-muted-foreground">
                          {row.department}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="success">Fully Onboarded & Assets Issued</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="px-4 py-3 flex items-center justify-between bg-card">
            <div className="text-caption text-muted-foreground">
              {onboardingLoading ? (
                "Loading..."
              ) : (
                <>
                  Showing {(onboardingPage * onboardingLimit) + 1} - {Math.min((onboardingPage + 1) * onboardingLimit, onboardingTotal ?? 0)} of {onboardingTotal ?? "-"}
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setOnboardingPage(Math.max(0, onboardingPage - 1))}
                disabled={onboardingPage === 0}
                className="px-3 py-1 rounded-field border text-body bg-card disabled:opacity-50"
              >Prev</button>
              <button
                onClick={() => setOnboardingPage(onboardingPage + 1)}
                disabled={onboardingTotal !== null && (onboardingPage + 1) * onboardingLimit >= (onboardingTotal ?? 0)}
                className="px-3 py-1 rounded-field border text-body bg-card disabled:opacity-50"
              >Next</button>
            </div>
          </div>
        </div>
        )}
      </>

      {reviewOpen && activeSubmission && (
        <OnboardingFormModal
          open={reviewOpen}
          onClose={() => {
            setReviewOpen(false);
            setActiveSubmission(null);
            loadOnboardingData();
          }}
          initialData={toFormState(activeSubmission.form)}
          onSubmit={saveSubmission}
          submitLabel="Save to Master"
          successTitle="Saved to Master Data"
          successDescription="Employee details have been updated and stored in Master Employee Data."
          showEmployeeNumber={true}
        />
      )}
      <Dialog open={!!loginPromptData} onOpenChange={(open) => !open && skipLoginCreation()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a login for this person?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1">
              <Label className="text-caption">System role (login)</Label>
              <Select value={approveRole || "none"} onValueChange={(v) => setApproveRole(v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No login</SelectItem>
                  <SelectItem value="JUNIOR">Junior</SelectItem>
                  <SelectItem value="TEAM_LEADER">Manager</SelectItem>
                  <SelectItem value="SENIOR_MANAGER">Senior</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Login email (optional)</Label>
              <Input type="email" value={approveLoginEmail} onChange={(e) => setApproveLoginEmail(e.target.value)} placeholder="Defaults to the onboarding email" />
            </div>
          </div>
          <DialogFooter>
            <Button write variant="outline" onClick={skipLoginCreation}>Skip</Button>
            <Button write onClick={handleLoginCreation}>Create login</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EmployeeDocumentPreviewDrawer
        open={formsDrawer?.mode === "preview"}
        onClose={closeFormsDrawer}
        title={formsDrawer ? `${formsDrawer.name} - Submitted forms` : "Submitted forms"}
        docs={formsDocs}
        loading={formsLoading}
      />
      <EmployeeDocumentDownloadDrawer
        open={formsDrawer?.mode === "download"}
        onClose={closeFormsDrawer}
        employeeName={formsDrawer?.name ?? ""}
        docs={formsDocs}
        loading={formsLoading}
      />
    </PageContainer>
  );
}

/* ── hiring pipeline strip ───────────────────────────────────────────────── */

const STAGE_META: Record<string, { label: string; variant: "secondary" | "warning" | "default" | "success" }> = {
  OfferAccepted: { label: "Offer accepted", variant: "warning" },
  Submitted: { label: "Forms submitted", variant: "default" },
  HrApproved: { label: "With the CEO", variant: "default" },
  CeoSigned: { label: "Awaiting candidate", variant: "default" },
  CandidateSigned: { label: "Signed by both", variant: "success" },
  Completed: { label: "Registered", variant: "success" },
  Registered: { label: "Registered", variant: "success" },
  Draft: { label: "Draft", variant: "secondary" },
};

function HiringPipelineStrip({ onChanged, onViewForms }: { onChanged: () => void; onViewForms: (row: PipelineRow) => void }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<PipelineRow[] | null>(null);
  const [routeFor, setRouteFor] = useState<PipelineRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [startedIds, setStartedIds] = useState<Set<string>>(new Set());

  const load = () => {
    hiringApi.pipeline().then((r) => { if (r.success) setRows(r.data); }).catch(() => setRows((p) => p ?? []));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const active = (rows ?? []).filter((r) => !["Registered", "Completed", "Draft"].includes(r.stage));
  if (rows === null || active.length === 0) return null;

  const startOnboarding = async (row: PipelineRow) => {
    setBusyId(row.id);
    try {
      const r = await hiringApi.startOnboarding(row.id);
      if (r.success) {
        notify.success(r.emailed ? "Onboarding package sent." : "Package ready; email could not be sent.");
        setStartedIds((prev) => new Set(prev).add(row.id));
        load();
        onChanged();
      }
      else notify.error(r.message || "Could not start onboarding.");
    } catch { notify.error("Could not reach the server."); } finally { setBusyId(null); }
  };

  return (
    <div className="bg-card border border-border rounded-card p-5 mb-6">
      <div className="mb-3 border-b border-border pb-3 flex items-center justify-between">
        <div>
          <h2 className="text-section text-foreground">Hiring pipeline</h2>
          <p className="text-caption text-muted-foreground mt-1">Candidates who accepted an offer, through to registration.</p>
        </div>
        <Button variant="ghost" size="xs" onClick={() => navigate("/hrms/recruitment-logs?tab=appointments")}>Open Appointment Letters</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-caption">
          <thead>
            <tr className="text-overline text-muted-foreground">
              <th className="text-left font-medium py-1.5">Candidate</th>
              <th className="text-left font-medium py-1.5">Department</th>
              <th className="text-left font-medium py-1.5">Stage</th>
              <th className="text-right font-medium py-1.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {active.map((row) => {
              const m = STAGE_META[row.stage] ?? { label: row.stage, variant: "secondary" as const };
              return (
                <tr key={row.id} className="border-t border-border">
                  <td className="py-2">
                    <div className="text-label text-foreground">{row.name}</div>
                    <div className="text-caption text-muted-foreground">{row.email}</div>
                  </td>
                  <td className="py-2 text-muted-foreground">{row.department || "-"}</td>
                  <td className="py-2"><Badge variant={m.variant}>{m.label}</Badge></td>
                  <td className="py-2 text-right">
                    {row.stage === "OfferAccepted" && !(row.onboardingStarted || startedIds.has(row.id)) && (
                      <WriteButton
                        type="button"
                        onClick={() => startOnboarding(row)}
                        disabled={busyId === row.id}
                        className="group inline-flex items-center gap-1.5 text-label font-medium text-primary transition-colors hover:text-primary/80 disabled:opacity-50"
                      >
                        {busyId === row.id ? "Sending..." : "Start onboarding"}
                        <ArrowRight className="h-3.5 w-3.5 motion-safe:group-hover:animate-[bob-x_0.7s_ease-in-out_infinite]" />
                      </WriteButton>
                    )}
                    {row.stage === "OfferAccepted" && (row.onboardingStarted || startedIds.has(row.id)) && (
                      <button
                        type="button"
                        onClick={() => onViewForms(row)}
                        className="group inline-flex items-center gap-1.5 text-label font-medium text-primary transition-colors hover:text-primary/80"
                      >
                        View forms
                        <ArrowRight className="h-3.5 w-3.5 motion-safe:group-hover:animate-[bob-x_0.7s_ease-in-out_infinite]" />
                      </button>
                    )}
                    {row.stage === "Submitted" && (
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onViewForms(row)}
                          className="group inline-flex items-center gap-1.5 text-label font-medium text-primary transition-colors hover:text-primary/80"
                        >
                          View forms
                          <ArrowRight className="h-3.5 w-3.5 motion-safe:group-hover:animate-[bob-x_0.7s_ease-in-out_infinite]" />
                        </button>
                        <Button write size="xs" variant="secondary" onClick={() => setRouteFor(row)}>Approve and route to CEO</Button>
                      </div>
                    )}
                    {["HrApproved", "CeoSigned", "CandidateSigned"].includes(row.stage) && (
                      <Button size="xs" variant="ghost" onClick={() => navigate("/hrms/recruitment-logs?tab=appointments")}>View appointment letter</Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {routeFor && (
        <RouteToCeoDialog
          row={routeFor}
          onClose={() => setRouteFor(null)}
          onDone={() => { setRouteFor(null); load(); onChanged(); }}
        />
      )}
    </div>
  );
}

function RouteToCeoDialog({ row, onClose, onDone }: { row: PipelineRow; onClose: () => void; onDone: () => void }) {
  const [empNo, setEmpNo] = useState("");
  const [role, setRole] = useState("JUNIOR");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!empNo.trim()) { notify.error("Enter an employee number."); return; }
    setBusy(true);
    try {
      const r = await hiringApi.createAgreement({
        onboardingId: row.id, empNo: empNo.trim(), systemRole: role, loginEmail: row.email, department: row.department ?? undefined,
      });
      if (r.success) { notify.success("Agreement created and routed to the CEO."); onDone(); }
      else notify.error(r.message || "Could not create the agreement.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader><DialogTitle>Route {row.name}'s agreement to the CEO</DialogTitle></DialogHeader>
        <p className="text-caption text-muted-foreground">
          You have reviewed the onboarding forms. Set the employee number and role now; the master record and
          login are created once the CEO and the candidate have both signed.
        </p>
        <div className="space-y-3 mt-3">
          <div className="space-y-1">
            <Label className="text-caption">Employee number</Label>
            <Input value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder="e.g. EMP_ELEC_07" autoFocus />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">System role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{[["JUNIOR", "Junior"], ["TEAM_LEADER", "Manager"], ["SENIOR_MANAGER", "Senior"]].map(([r, label]) => <SelectItem key={r} value={r}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Routing." : "Route to CEO"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
