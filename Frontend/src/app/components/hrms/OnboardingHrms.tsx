import { useEffect, useState, useMemo } from "react";
import { Plus, Copy, Check, ExternalLink, Eye, FileText } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import OnboardingFormModal, { StoredOnboardingForm, OnboardingSubmission } from "../OnboardingFormModal";
import ZstdDocumentLink from "../ZstdDocumentLink";
import { notify } from "../ui/notify";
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

// Relocated from AdminDashboard.tsx's "Onboarding Pending" tab - HR-only
// feature, no longer reachable from the Admin Dashboard. The one behavioral
// difference from the original: resolveEmpNoAsync no longer checks a local
// in-memory Master Employee cache before falling back to a backend search
// (that cache lived in AdminDashboard's "Master Emp Data" tab, which this
// component doesn't have) - it goes straight to the backend search, same
// end result, one extra round-trip in the cases that would have hit cache.

export default function OnboardingHrms() {
  const [onboarding, setOnboarding] = useState<OnboardingSubmission[]>([]);
  const [candidates, setCandidates] = useState<{ id: string; name: string; email: string; department: string; createdAt: string }[]>([]);
  const [esiForms, setEsiForms] = useState<any[]>([]);
  const [epfForms, setEpfForms] = useState<any[]>([]);
  const [nomForms, setNomForms] = useState<any[]>([]);

  const [onboardingCandidateSearch, setOnboardingCandidateSearch] = useState("");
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

  const loadOnboardingData = async () => {
    try {
      const [esiRes, epfRes, nomRes] = await Promise.all([
        getAllESISubmissions(),
        getAllEPFSubmissions(),
        getAllNominationSubmissions(),
      ]);
      await fetchOnboardingPage(onboardingPage, onboardingLimit, onboardingCandidateSearch);
      if (esiRes.success) setEsiForms(esiRes.data);
      if (epfRes.success) setEpfForms(epfRes.data);
      if (nomRes.success) setNomForms(nomRes.data);
    } catch (err) {
      console.error("Failed to load onboarding data:", err);
    }
  };

  useEffect(() => {
    loadOnboardingData();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => fetchOnboardingPage(0, onboardingLimit, onboardingCandidateSearch), 300);
    return () => clearTimeout(t);
  }, [onboardingCandidateSearch]);

  useEffect(() => {
    fetchOnboardingPage(onboardingPage, onboardingLimit, onboardingCandidateSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingPage]);

  const candidateRows = useMemo(() => {
    return candidates.map((cand) => {
      const submission = onboarding.find((s) => s.id === cand.id);

      const esiForm = esiForms.find((e) => e.candidateId === cand.id);
      const epfForm = epfForms.find((e) => e.candidateId === cand.id);
      const nomForm = nomForms.find((e) => e.candidateId === cand.id);

      const isSubmitted = submission && Object.keys(submission.form || {}).length > 5;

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
      };
    });
  }, [candidates, onboarding, esiForms, epfForms, nomForms]);

  const filteredCandidateRows = useMemo(() => candidateRows, [candidateRows]);

  const handleGenerateLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandName.trim() || !newCandEmail.trim()) return;

    const candId = "cand_" + Date.now();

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
      const approveRes = await approveOnboardingForm(activeSubmission.id, empNo, {
        systemRole: approveRole || undefined,
        loginEmail: approveLoginEmail.trim() || undefined,
      });
      if (approveRes.login) {
        setCreatedLogin(approveRes.login);
        notify.success(`Login created for ${approveRes.login.email}.`);
        setApproveRole("");
        setApproveLoginEmail("");
      }
      await loadOnboardingData();
      setReviewOpen(false);
      try {
        const html = buildEmployeeFormHtml(storedForm);
        const pdfFile = await generatePdfFromHtml(html, 'onboarding-form.pdf');
        const { downloadURL } = await uploadFileToR2(pdfFile, 'pdfs');
        const emp = await getEmployeeByEmpNo(empNo);
        const docs = (emp as any).documents || {};
        await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL } });
        await loadOnboardingData();
        notify.success('Onboarding PDF generated and saved.');
      } catch (pdfErr) {
        console.error('Auto PDF generation failed:', pdfErr);
      }
    } catch (e: any) {
      notify.error("Failed to save to master: " + e.message);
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

  return (
    <PageContainer title="Onboarding">
      <>
        <div className="bg-card border border-border rounded-card p-6 mb-6">
          <div className="flex items-center justify-between mb-4 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-bold text-primary" style={{ fontFamily: "Montserrat, sans-serif" }}>
                Candidate Onboarding Link Generator
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Generate secure form links for candidate onboarding. Candidates can submit forms one by one.
              </p>
            </div>
          </div>

          <form onSubmit={handleGenerateLinks} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Candidate Full Name</label>
              <input
                type="text"
                required
                value={newCandName}
                onChange={(e) => setNewCandName(e.target.value)}
                placeholder="Enter full name"
                className="w-full px-3 py-2 border border-border rounded-field text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Candidate Email Address</label>
              <input
                type="email"
                required
                value={newCandEmail}
                onChange={(e) => setNewCandEmail(e.target.value)}
                placeholder="Enter email address"
                className="w-full px-3 py-2 border border-border rounded-field text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Department</label>
              <select
                value={newCandDept}
                onChange={(e) => setNewCandDept(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-field text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
              >
                <option value="HR/ADMIN">HR/ADMIN</option>
                <option value="ARCHITECTURE">ARCHITECTURE</option>
                <option value="STRUCTURAL">STRUCTURAL</option>
                <option value="MECHANICAL">MECHANICAL</option>
                <option value="ELECTRICAL">ELECTRICAL</option>
                <option value="PLUMBING">PLUMBING</option>
                <option value="PROCUREMENT">PROCUREMENT</option>
                <option value="EXPORT">EXPORT</option>
              </select>
            </div>
            <div>
              <button
                type="submit"
                className="w-full px-4 py-2 bg-primary hover:opacity-90 text-primary-foreground font-semibold rounded-field text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Generate Package
              </button>
            </div>
          </form>

          {generatedLinks && (
            <div className="mt-6 bg-muted border border-border rounded-card p-5 space-y-4 animate-fade-in">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  🎉 Onboarding Package Generated!
                </h3>
                <button
                  onClick={() => setGeneratedLinks(null)}
                  className="text-xs text-muted-foreground hover:text-muted-foreground transition-colors"
                >
                  Clear Links
                </button>
              </div>

              <div className="bg-good-soft border border-good/30 rounded-card p-4 flex items-center justify-between">
                <div className="flex-1">
                  <div className="text-xs font-bold text-good">
                    ✉️ Send to Candidate Email
                  </div>
                  <p className="text-xs text-good mt-1">
                    Send all links to {newCandEmail} with a professional HTML email containing all forms
                  </p>
                </div>
                <button
                  onClick={sendCandidateLinksEmail}
                  disabled={emailSending}
                  className="px-6 py-2.5 bg-good hover:bg-good disabled:bg-good text-primary-foreground font-bold rounded-field text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {emailSending ? (
                    <>
                      <div className="animate-spin w-4 h-4 border-2 border-card border-t-transparent rounded-full"></div>
                      Sending...
                    </>
                  ) : emailSent ? (
                    <>
                      <Check className="w-4 h-4" />
                      Email Sent!
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" />
                      Send Email
                    </>
                  )}
                </button>
              </div>

              <div className="bg-primary/5 border border-primary/20 rounded-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex-1">
                  <div className="text-xs font-bold text-primary">
                    🌟 Consolidated Onboarding Portal (Recommended)
                  </div>
                  <p className="text-xs text-primary mt-1">
                    Send this single link. The candidate can access and submit all 4 forms from this portal!
                  </p>
                  <div className="font-mono text-xs bg-card border border-primary/20 px-3 py-1.5 rounded-field text-primary break-all select-all mt-2 max-w-full">
                    {generatedLinks.portal}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => copyToClipboard(generatedLinks.portal, "portal")}
                    className="px-3 py-1.5 bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold rounded-field flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {copiedLinkKey === "portal" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLinkKey === "portal" ? "Copied!" : "Copy"}
                  </button>
                  <a
                    href={generatedLinks.portal}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 border border-primary/20 text-primary hover:bg-primary/5 text-xs font-semibold rounded-field flex items-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </a>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-overline text-muted-foreground">
                  Or Send Individual Form Links:
                </div>
                {[
                  { key: "onb", label: "1. Onboarding Info Form", url: generatedLinks.onboarding },
                  { key: "esi", label: "2. ESI Form - 1", url: generatedLinks.esi },
                  { key: "epf", label: "3. EPF New Form No. 11", url: generatedLinks.epf },
                  { key: "nom", label: "4. Nomination Form (Form 2)", url: generatedLinks.nomination },
                ].map((item) => (
                  <div key={item.key} className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-2.5 bg-card border border-border rounded-field text-xs hover:border-border transition-all">
                    <span className="font-medium text-foreground shrink-0">{item.label}</span>
                    <div className="font-mono text-muted-foreground break-all select-all flex-1 md:mx-4 bg-muted/50 px-2 py-0.5 rounded border border-border max-w-full">
                      {item.url}
                    </div>
                    <div className="flex gap-1.5 shrink-0 self-end md:self-auto">
                      <button
                        onClick={() => copyToClipboard(item.url, item.key)}
                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-all cursor-pointer"
                        title="Copy link"
                      >
                        {copiedLinkKey === item.key ? <Check className="w-3.5 h-3.5 text-good" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-all"
                        title="Open link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {createdLogin && (
          <div className="bg-good-soft border border-good/30 rounded-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-good">
              <span className="font-bold">Login created</span> as {createdLogin.role}.
              Company email: <span className="font-mono font-bold select-all">{createdLogin.email}</span>.
              Temporary password: <span className="font-mono font-bold select-all">{createdLogin.tempPassword}</span>.
              {createdLogin.personalEmail
                ? ` Send these to the joiner's personal address (${createdLogin.personalEmail}) on their joining date.`
                : " Shown only once, share it securely."}
            </div>
            <button
              onClick={() => setCreatedLogin(null)}
              className="text-xs font-semibold text-good underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="p-4 border-b border-border flex flex-wrap items-end gap-4">
            <div className="w-full md:w-80">
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Search Candidate ID</label>
              <input
                type="text"
                value={onboardingCandidateSearch}
                onChange={(e) => setOnboardingCandidateSearch(e.target.value)}
                placeholder="Search by candidate ID"
                className="w-full px-3 py-2 border border-border rounded-field text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
              />
            </div>

            <div className="w-full md:w-52">
              <label className="block text-xs font-semibold text-muted-foreground mb-1">System role (login)</label>
              <select
                value={approveRole}
                onChange={(e) => setApproveRole(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-field text-sm bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">No login</option>
                <option value="JUNIOR">Junior</option>
                <option value="TEAM_LEADER">Team Leader</option>
                <option value="SENIOR_MANAGER">Senior Manager</option>
                <option value="MANAGEMENT">Management</option>
                <option value="HR">HR</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <div className="w-full md:w-64">
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Login email (optional)</label>
              <input
                type="email"
                value={approveLoginEmail}
                onChange={(e) => setApproveLoginEmail(e.target.value)}
                placeholder="Defaults to the onboarding email"
                className="w-full px-3 py-2 border border-border rounded-field text-sm bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <p className="w-full text-xs text-muted-foreground">
              Set a role here before you Review and approve a candidate to also create their login.
            </p>
          </div>
          <div className="overflow-x-auto min-w-0">
            <table className="w-full text-sm">
              <thead className="bg-primary">
                <tr>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">Candidate ID</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">Candidate</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">Department</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">Onboarding Form</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">ESI Form 1</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">EPF Form 11</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">Nomination (Form 2)</th>
                  <th className="px-4 py-3.5 text-left text-primary-foreground font-bold text-xs">Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCandidateRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-sm text-muted-foreground">
                      {candidateRows.length === 0 ? "No active onboarding workflows found. Use the generator above to start!" : "No candidates match this ID."}
                    </td>
                  </tr>
                ) : (
                  filteredCandidateRows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-4 py-3 text-xs text-foreground font-mono">{row.id}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground text-sm">{row.name}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{row.email}</div>
                      </td>

                      <td className="px-4 py-3 text-muted-foreground text-xs font-medium">
                        {row.department}
                      </td>

                      <td className="px-4 py-3">
                        {row.submission ? (
                          <div className="flex flex-col gap-1.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-caption font-bold border max-w-max ${row.submission.status === "Saved" ? "bg-good-soft text-good border-good/20" : "bg-yellow-50 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-900"}`}>
                              {row.submission.status === "Saved" ? "Saved to Master" : "Submitted"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => openReview(row.submission!)}
                                className="text-caption text-primary hover:text-primary font-semibold underline flex items-center gap-0.5 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> Review
                              </button>
                              {row.submission.status === "Saved" && (
                                <button
                                  onClick={() => handleGeneratePdf(row)}
                                  className="text-caption text-good hover:text-good font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <FileText className="w-3 h-3" /> PDF
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-medium bg-muted text-muted-foreground border border-border">
                            Pending Form
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.hasEsi ? (
                          <div className="flex flex-col gap-1.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-caption font-bold border max-w-max ${row.esiForm?.status === "Approved" ? "bg-good-soft text-good border-good/20" : "bg-yellow-50 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-900"}`}>
                              {row.esiForm?.status === "Approved" ? "Checked" : "Submitted"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/esi-form?candidateId=${row.id}&review=true`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-caption text-primary hover:text-primary font-semibold underline flex items-center gap-0.5"
                              >
                                <Eye className="w-3 h-3" /> Review &amp; PDF
                              </a>
                              {row.esiForm?.status !== "Approved" && (
                                <button
                                  onClick={async () => {
                                    try {
                                      notify.info("Generating PDF and checking form...");
                                      await updateESIStatus(row.esiForm.id, "Approved");
                                      const empNo = await resolveEmpNoAsync(row);
                                      if (!empNo) {
                                        throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                      }
                                      const html = buildESIFormHtml(row.esiForm.formData);
                                      const file = await generatePdfFromHtml(html, 'esi-form.pdf');
                                      const { downloadURL } = await uploadFileToR2(file, 'pdfs');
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
                                  className="text-caption text-good hover:text-good font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Mark Checked
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-medium bg-muted text-muted-foreground border border-border">
                            Pending Form
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.hasEpf ? (
                          <div className="flex flex-col gap-1.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-caption font-bold border max-w-max ${row.epfForm?.status === "Approved" ? "bg-good-soft text-good border-good/20" : "bg-yellow-50 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-900"}`}>
                              {row.epfForm?.status === "Approved" ? "Checked" : "Submitted"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/epf-form?candidateId=${row.id}&review=true`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-caption text-primary hover:text-primary font-semibold underline flex items-center gap-0.5"
                              >
                                <Eye className="w-3 h-3" /> Review &amp; PDF
                              </a>
                              {row.epfForm?.status !== "Approved" && (
                                <button
                                  onClick={async () => {
                                    try {
                                      notify.info("Generating PDF and checking form...");
                                      await updateEPFStatus(row.epfForm.id, "Approved");
                                      const empNo = await resolveEmpNoAsync(row);
                                      if (!empNo) {
                                        throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                      }
                                      const html = buildEPFFormHtml(row.epfForm.formData);
                                      const file = await generatePdfFromHtml(html, 'epf-form.pdf');
                                      const { downloadURL } = await uploadFileToR2(file, 'pdfs');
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
                                  className="text-caption text-good hover:text-good font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Mark Checked
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-medium bg-muted text-muted-foreground border border-border">
                            Pending Form
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.hasNomination ? (
                          <div className="flex flex-col gap-1.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-caption font-bold border max-w-max ${row.nomForm?.status === "Approved" ? "bg-good-soft text-good border-good/20" : "bg-yellow-50 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-900"}`}>
                              {row.nomForm?.status === "Approved" ? "Checked" : "Submitted"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/nomination-form?candidateId=${row.id}&review=true`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-caption text-primary hover:text-primary font-semibold underline flex items-center gap-0.5"
                              >
                                <Eye className="w-3 h-3" /> Review &amp; PDF
                              </a>
                              {row.nomForm?.status !== "Approved" && (
                                <button
                                  onClick={async () => {
                                    try {
                                      notify.info("Generating PDF and checking form...");
                                      await updateNominationStatus(row.nomForm.id, "Approved");
                                      const empNo = await resolveEmpNoAsync(row);
                                      if (!empNo) {
                                        throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                      }
                                      const html = buildNominationFormHtml(row.nomForm.formData);
                                      const file = await generatePdfFromHtml(html, 'nomination-form.pdf');
                                      const { downloadURL } = await uploadFileToR2(file, 'pdfs');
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
                                  className="text-caption text-good hover:text-good font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Mark Checked
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-medium bg-muted text-muted-foreground border border-border">
                            Pending Form
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {row.submission?.form?.documents ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-bold border max-w-max bg-good-soft text-good border-good/20">
                              Uploaded
                            </span>
                            <div className="flex flex-col gap-1 mt-1">
                              {row.submission.form.documents.aadharUrl && (
                                <ZstdDocumentLink url={row.submission.form.documents.aadharUrl} className="text-caption text-primary hover:text-primary font-semibold flex items-center gap-0.5">
                                  <ExternalLink className="w-3 h-3" /> Aadhar
                                </ZstdDocumentLink>
                              )}
                              {row.submission.form.documents.panUrl && (
                                <ZstdDocumentLink url={row.submission.form.documents.panUrl} className="text-caption text-primary hover:text-primary font-semibold flex items-center gap-0.5">
                                  <ExternalLink className="w-3 h-3" /> PAN
                                </ZstdDocumentLink>
                              )}
                              {row.submission.form.documents.cancelledCheckUrl && (
                                <ZstdDocumentLink url={row.submission.form.documents.cancelledCheckUrl} className="text-caption text-primary hover:text-primary font-semibold flex items-center gap-0.5">
                                  <ExternalLink className="w-3 h-3" /> Cancelled Check
                                </ZstdDocumentLink>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-medium bg-muted text-muted-foreground border border-border">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 flex items-center justify-between bg-card">
            <div className="text-xs text-muted-foreground">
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
                className="px-3 py-1 rounded-field border text-sm bg-card disabled:opacity-50"
              >Prev</button>
              <button
                onClick={() => setOnboardingPage(onboardingPage + 1)}
                disabled={onboardingTotal !== null && (onboardingPage + 1) * onboardingLimit >= (onboardingTotal ?? 0)}
                className="px-3 py-1 rounded-field border text-sm bg-card disabled:opacity-50"
              >Next</button>
            </div>
          </div>
        </div>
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
    </PageContainer>
  );
}
