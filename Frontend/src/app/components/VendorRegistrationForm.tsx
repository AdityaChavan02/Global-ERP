import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router";
import { Plus, Trash2, Upload, CheckCircle2, RefreshCw, Building2 } from "lucide-react";
import { Check, Download, FileText, X } from "lucide-react";
import { calculateCompletionPercentage } from "../services/workflowCalculations";

interface VendorRegistrationFormProps {
  onClose?: () => void;
  formToken?: string;
  vendorEmail?: string;
  vendorCompany?: string;
  requestId?: string;
  ndaDownloadUrl?: string;
  includeNda?: boolean;
  includeTechnical?: boolean;
  deadline?: string; // ISO date string from the registration request
}

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]/30 focus:border-[#010073] text-sm bg-white transition-colors";
const labelCls = "block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide";

const SectionHeader = ({ letter, title }: { letter: string; title: string }) => (
  <div className="flex items-center gap-3 px-5 py-3 rounded-lg mb-5" style={{ backgroundColor: "#010073" }}>
    <span className="w-6 h-6 flex items-center justify-center rounded bg-white/20 text-white font-bold text-xs flex-shrink-0">
      {letter}
    </span>
    <span className="text-white font-semibold text-sm tracking-widest uppercase">{title}</span>
  </div>
);

export const SubHeader = ({ letter, title }: { letter: string; title: string }) => (
  <div className="flex items-center gap-2 px-4 py-2 rounded-md mb-3" style={{ backgroundColor: "#3d3d9e" }}>
    <span className="text-white font-semibold text-xs">{letter}</span>
    <span className="text-white font-medium text-xs uppercase tracking-wide">{title}</span>
  </div>
);

const complianceItems = [
  "PAN Copy",
  "GST Certificate",
  "Incorporation Certificate",
  "MSME Certificate",
  "Audited Financials",
  "Work Orders Attached",
  "ISO Certification",
  "Labour License",
  "EPF & ESIC Registration",
];

const escalationMatrixRows = [
  { srNo: "A", department: "Owners" },
  { srNo: "B", department: "Director" },
  { srNo: "C", department: "Drawings" },
  { srNo: "D", department: "Technical Submittals" },
  { srNo: "E", department: "Billing / Payments" },
  { srNo: "F", department: "Commercials / Quotations" },
];

const createEscalationMatrix = () =>
  escalationMatrixRows.map((row) => ({
    ...row,
    nameOfPerson: "",
    designation: "",
    emailId: "",
    mobileNo: "",
  }));

export default function VendorRegistrationForm({ onClose, formToken, vendorEmail, vendorCompany, requestId, ndaDownloadUrl = "#", includeNda = false, includeTechnical = false, deadline }: VendorRegistrationFormProps) {
  const navigate = useNavigate();
  const latestFormRef = useRef<any>(null);
  const submittedRef = useRef(false);
  const initialLoadCompleteRef = useRef(false);
  const [activeVendorRegistrationTab, setActiveVendorRegistrationTab] = useState<"vrf" | "nda" | "technical">("vrf");
  const [ndaFile, setNdaFile] = useState<File | null>(null);
  const [ndaFileError, setNdaFileError] = useState("");
  const [ndaSubmitWarning, setNdaSubmitWarning] = useState("");
  const [isNdaDragActive, setIsNdaDragActive] = useState(false);
  const ndaFileInputRef = useRef<HTMLInputElement | null>(null);

  // ── Deadline banner ────────────────────────────────────────────────────────
  const deadlineBanner = (() => {
    if (!deadline) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dl = new Date(deadline);
    dl.setHours(0, 0, 0, 0);
    const diffDays = Math.round((dl.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const formatted = dl.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    if (diffDays < 0) return null; // expired — page-level handles this
    if (diffDays === 0) return { type: "urgent" as const, text: `Submission deadline is TODAY (${formatted}). Submit before midnight.` };
    if (diffDays === 1) return { type: "urgent" as const, text: `Submission deadline is TOMORROW (${formatted}). Please submit today.` };
    if (diffDays <= 3) return { type: "warning" as const, text: `Deadline in ${diffDays} days — ${formatted}. Please submit soon.` };
    if (diffDays <= 7) return { type: "info" as const, text: `Submission deadline: ${formatted} (${diffDays} days remaining).` };
    return null; // plenty of time — no banner needed
  })();

  // ── Section A ──────────────────────────────────────────────────────────────
  const [companyProfile, setCompanyProfile] = useState({
    legalName: vendorCompany || "",
    tradeName: "",
    orgType: "",
    yearEstablished: "",
    registeredAddress: "",
    corporateAddress: "",
    contactPerson: "",
    designation: "",
    mobile: "",
    email: vendorEmail || "",
    website: "",
    pan: "",
    gstin: "",
    cin: "",
    udyam: "",
    epf: "",
    esic: "",
  });

  // ── Section B ──────────────────────────────────────────────────────────────
  const [bankDetails, setBankDetails] = useState({
    bankName: "",
    branch: "",
    accountName: "",
    accountNumber: "",
    ifscCode: "",
    micrCode: "",
    cancelledCheque: "",
  });

  // ── Section C ──────────────────────────────────────────────────────────────
  const [natureOfBusiness, setNatureOfBusiness] = useState({
    civilContractor: "",
    subcontractor: "",
    materialSupplier: "",
    equipment: "",
    consultant: "",
    serviceProvider: "",
    supplier: "",
  });

  // ── Section D ──────────────────────────────────────────────────────────────
  const [experience, setExperience] = useState(
    Array.from({ length: 4 }, () => ({
      projectName: "",
      clientName: "",
      location: "",
      workDescription: "",
      contractValue: "",
      year: "",
      completionStatus: "",
    }))
  );

  // ── Section E ──────────────────────────────────────────────────────────────
  const financialYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    const latestFyEndYear = currentMonth >= 3 ? currentYear + 1 : currentYear;
    return Array.from({ length: 4 }, (_, i) => {
      const endYear = latestFyEndYear - i;
      const startYear = endYear - 1;
      return `FY ${startYear}-${String(endYear).slice(2)}`;
    });
  }, []);
  const [financial, setFinancial] = useState(
    Array.from({ length: 4 }, () => ({ turnover: "", netProfit: "", caCertified: "" }))
  );

  // ── Technical ─────────────────────────────────────────────────────────────
  const [equipmentList, setEquipmentList] = useState(
    Array.from({ length: 4 }, () => ({ name: "", capacity: "", quantity: "", ownedHired: "" }))
  );
  const [personnel, setPersonnel] = useState([
    { designation: "", qualification: "", experience: "", certification: "" },
  ]);

  // ── Section F — Compliance with upload state ───────────────────────────────
  const [compliance, setCompliance] = useState<Record<string, boolean>>(
    Object.fromEntries(complianceItems.map((k) => [k, false]))
  );
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, { name: string, data: string } | null>>(
    Object.fromEntries(complianceItems.map((k) => [k, null]))
  );
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [escalationMatrix, setEscalationMatrix] = useState(createEscalationMatrix);

  // ── Live form completion percentage (must be after all state declarations) ─
  const liveCompletion = useMemo(() => calculateCompletionPercentage({
    companyProfile,
    bankDetails,
    natureOfBusiness,
    experience,
    financial,
    compliance,
    escalationMatrix,
  }), [companyProfile, bankDetails, natureOfBusiness, experience, financial, compliance, escalationMatrix]);

  const handleFileChange = (item: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64String = event.target?.result as string;
      setUploadedFiles((prev) => ({ ...prev, [item]: { name: file.name, data: base64String } }));
      setCompliance((prev) => ({ ...prev, [item]: true }));
    };
    reader.readAsDataURL(file);
  };

  const triggerFileInput = (item: string) => {
    fileInputRefs.current[item]?.click();
  };

  const handleNdaFileSelection = (file?: File | null) => {
    if (!file) return;
    const validType = /\.(pdf|jpe?g|png)$/i.test(file.name);
    const validSize = file.size <= 10 * 1024 * 1024;
    if (!validType || !validSize) {
      setNdaFile(null);
      setNdaFileError("Invalid file. Please upload a PDF, JPG, or PNG under 10MB.");
      return;
    }
    setNdaFile(file);
    setNdaFileError("");
    setNdaSubmitWarning("");

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64String = event.target?.result as string;
      setUploadedFiles((prev) => ({ ...prev, "NDA": { name: file.name, data: base64String } }));
    };
    reader.readAsDataURL(file);
  };

  const handleNdaInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleNdaFileSelection(e.target.files?.[0]);
  };

  const handleNdaDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsNdaDragActive(false);
    handleNdaFileSelection(e.dataTransfer.files?.[0]);
  };

  const clearNdaFile = () => {
    setNdaFile(null);
    setNdaFileError("");
    setUploadedFiles((prev) => { const next = { ...prev }; delete next["NDA"]; return next; });
    if (ndaFileInputRef.current) {
      ndaFileInputRef.current.value = "";
    }
  };

  const handleSaveAndContinueToNda = async () => {
    const draftPayload = buildDraftPayload();
    latestFormRef.current = draftPayload;
    if (requestId) {
      try {
        await fetch(`/api/registration-data/${requestId}/draft`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            formData: draftPayload,
            formToken,
            lastUpdatedAt: new Date().toISOString(),
          }),
        });
      } catch (error) {
        console.error("Draft save before NDA failed:", error);
        return;
      }
    }
    setActiveVendorRegistrationTab("nda");
  };

  const handleReviewSubmitAll = () => {
    if (!ndaFile) {
      setNdaSubmitWarning("Please upload your signed NDA before submitting.");
      return;
    }
    setNdaSubmitWarning("");
    const vendorRegistrationForm = document.getElementById("vendor-registration-form") as HTMLFormElement | null;
    vendorRegistrationForm?.requestSubmit();
  };

  const setCP = (k: string, v: string) => setCompanyProfile((p) => ({ ...p, [k]: v }));
  const setBank = (k: string, v: string) => setBankDetails((p) => ({ ...p, [k]: v }));
  const setNOB = (k: string, v: string) => setNatureOfBusiness((p) => ({ ...p, [k]: v }));
  const setEscalation = (index: number, key: string, value: string) => {
    setEscalationMatrix((prev) =>
      prev.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row))
    );
  };

  const handleClose = () => {
    if (onClose) {
      onClose();
      return;
    }
    navigate(-1);
  };

  const fetchExistingRegistration = useCallback(async () => {
    if (!requestId) return;
    try {
      const resp = await fetch(`/api/registration-data/${requestId}?token=${formToken || ""}`);
      if (!resp.ok) return;
      const result = await resp.json();
      const request = result?.data?.request;
      const registrationData = result?.data?.registrationData;
      const form = registrationData?.formData;

      if (request) {
        setCompanyProfile((prev) => ({
          ...prev,
          ...form?.companyProfile,
          legalName: request.vendorCompany || vendorCompany || form?.companyProfile?.legalName || prev.legalName,
          email: request.vendorEmail || vendorEmail || form?.companyProfile?.email || prev.email,
        }));
      }

      if (!form) {
        initialLoadCompleteRef.current = true;
        return;
      }

      setBankDetails((prev) => ({ ...prev, ...form.bankDetails }));
      setNatureOfBusiness((prev) => ({ ...prev, ...form.natureOfBusiness }));
      if (Array.isArray(form.experience) && form.experience.length > 0) {
        setExperience(form.experience);
      }
      if (Array.isArray(form.financial) && form.financial.length > 0) {
        setFinancial(form.financial);
      }
      if (Array.isArray(form.equipmentList) && form.equipmentList.length > 0) {
        setEquipmentList(form.equipmentList);
      }
      if (Array.isArray(form.personnel) && form.personnel.length > 0) {
        setPersonnel(form.personnel);
      }
      if (form.compliance && typeof form.compliance === "object") {
        setCompliance((prev) => ({ ...prev, ...form.compliance }));
      }
      if (form.uploadedFiles && typeof form.uploadedFiles === "object") {
        setUploadedFiles((prev) => ({ ...prev, ...form.uploadedFiles }));
        if (form.uploadedFiles["NDA"]) {
          setNdaFile(new File([], form.uploadedFiles["NDA"].name || "Signed_NDA.pdf"));
        }
      }
      if (Array.isArray(form.escalationMatrix) && form.escalationMatrix.length > 0) {
        setEscalationMatrix(
          escalationMatrixRows.map((baseRow, index) => ({
            ...baseRow,
            ...(form.escalationMatrix[index] || {}),
            srNo: form.escalationMatrix[index]?.srNo || baseRow.srNo,
            department: form.escalationMatrix[index]?.department || baseRow.department,
          }))
        );
      }
    } catch (error) {
      console.error("Failed to load existing vendor registration:", error);
    } finally {
      initialLoadCompleteRef.current = true;
    }
  }, [requestId, vendorCompany, vendorEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const vendorRegistration = {
      submittedAt: new Date().toISOString(),
      status: "Submitted",
      rejectionReason: null,
      companyProfile,
      bankDetails,
      natureOfBusiness,
      experience,
      financial,
      equipmentList,
      personnel,
      compliance,
      uploadedFiles,
      escalationMatrix,
    };
    const resolvedVendorEmail = vendorEmail || companyProfile.email;
    if (!resolvedVendorEmail) {
      alert("Vendor email is required to submit this registration.");
      return;
    }
    const resolvedFormToken = formToken || crypto.randomUUID();
    try {
      console.log("🚀 Submitting vendor registration:", {
        requestId,
        vendorEmail: resolvedVendorEmail,
        formToken: resolvedFormToken,
        formDataKeys: Object.keys(vendorRegistration),
      });
      const resp = await fetch(`/api/registration-data/${requestId}/submit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          formToken: resolvedFormToken,
          vendorEmail: resolvedVendorEmail,
          formData: vendorRegistration,
        }),
      });
      if (resp.status === 410) {
        alert("This registration link has expired. Please contact the Procurement Department.");
        return;
      }
      if (!resp.ok) throw new Error("Network response was not ok");
      const result = await resp.json();
      console.log("✅ Submitted registration", result);
      // Navigate to success page, passing the new registration ID if provided
      navigate("/vendor-registration-success", { state: { registrationId: requestId, formToken: resolvedFormToken } });
      submittedRef.current = true;
      return;
    } catch (err) {
      console.error("❌ Submit error:", err);
      // fallback to local storage
      const existing = localStorage.getItem("vendorRegistrations");
      const registrations = existing ? JSON.parse(existing) : [];
      registrations.push(vendorRegistration);
      localStorage.setItem("vendorRegistrations", JSON.stringify(registrations));
      alert("Saved locally (offline). Will sync later.");
    }
    onClose?.();
  };

  const buildDraftPayload = () => ({
    submittedAt: new Date().toISOString(),
    status: "Draft",
    rejectionReason: null,
    companyProfile,
    bankDetails,
    natureOfBusiness,
    experience,
    financial,
    equipmentList,
    personnel,
    compliance,
    uploadedFiles,
    escalationMatrix,
  });

  useEffect(() => {
    latestFormRef.current = buildDraftPayload();
  }, [companyProfile, bankDetails, natureOfBusiness, experience, financial, equipmentList, personnel, compliance, uploadedFiles, escalationMatrix]);

  useEffect(() => {
    fetchExistingRegistration();
  }, [fetchExistingRegistration]);

  useEffect(() => {
    if (!requestId || !initialLoadCompleteRef.current) return;
    const saveDraft = async () => {
      if (submittedRef.current || !latestFormRef.current) return;
      try {
        const resp = await fetch(`/api/registration-data/${requestId}/draft`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            formData: latestFormRef.current,
            formToken,
            lastUpdatedAt: new Date().toISOString(),
          }),
        });
        if (resp.status === 410) {
          // Deadline passed while vendor had the form open — stop auto-saving silently
          console.warn("⏰ Auto-save stopped: registration link has expired.");
        }
      } catch (error) {
        console.error("Auto-save failed:", error);
      }
    };

    saveDraft();
    const interval = setInterval(saveDraft, 60000);
    return () => clearInterval(interval);
  }, [requestId, companyProfile, bankDetails, natureOfBusiness, experience, financial, equipmentList, personnel, compliance, escalationMatrix]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* ── Top Navigation Bar ── */}
      <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "#010073" }}>
        <div className="max-w-[1400px] mx-auto px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-white/15 flex items-center justify-center">
              <Building2 className="w-4.5 h-4.5 text-white" />
            </div>
            <div>
              <p className="text-[10px] text-blue-300 font-medium tracking-widest uppercase">
                [Company Name]
              </p>
              <h1 className="text-sm font-bold text-white tracking-wide">Vendor Onboarding Portal</h1>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 text-xs text-blue-200">
            <span className="px-2 py-1 rounded bg-white/10 font-medium">Vendor Registration Form</span>
            <span className="text-blue-400">·</span>
            <span>Procurement Module</span>
          </div>
        </div>
        {/* Section progress strip */}
        <div className="border-t border-white/10 bg-[#010060]">
          <div className="max-w-[1400px] mx-auto px-6 py-2 flex gap-1 overflow-x-auto scrollbar-none">
            {[
              "A · Company Profile",
              "B · Bank Details",
              "C · Nature of Business",
              "D · Experience",
              "E · Financials",
              "Technical",
              "F · Compliance",
              "G - Escalation Matrix",
            ].map((s) => (
              <span
                key={s}
                className="flex-shrink-0 px-3 py-1 text-[10px] font-semibold text-blue-300 border border-blue-800 rounded-full tracking-wide"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      </header>

      {/* ── Form Body ── */}
      <main className="flex-1 w-full">
        <div className="max-w-[1200px] mx-auto px-6 pt-8">
          {/* ── Deadline warning banner ── */}
          {deadlineBanner && (
            <div className={`mb-4 flex items-start gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
              deadlineBanner.type === "urgent"
                ? "bg-red-50 border border-red-200 text-red-800"
                : deadlineBanner.type === "warning"
                ? "bg-amber-50 border border-amber-200 text-amber-800"
                : "bg-blue-50 border border-blue-200 text-blue-800"
            }`}>
              <span className="text-lg leading-none flex-shrink-0">
                {deadlineBanner.type === "urgent" ? "🚨" : deadlineBanner.type === "warning" ? "⚠️" : "ℹ️"}
              </span>
              <span>{deadlineBanner.text}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveVendorRegistrationTab("vrf")}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${activeVendorRegistrationTab === "vrf" ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-200 hover:border-[#010073]"}`}
            >
              VRF form
            </button>
            {includeNda && (
              <button
                type="button"
                onClick={() => setActiveVendorRegistrationTab("nda")}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${activeVendorRegistrationTab === "nda" ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-200 hover:border-[#010073]"}`}
              >
                NDA document
              </button>
            )}
            {includeTechnical && (
              <button
                type="button"
                onClick={() => setActiveVendorRegistrationTab("technical")}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${activeVendorRegistrationTab === "technical" ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-200 hover:border-[#010073]"}`}
              >
                Technical Capability
              </button>
            )}
          </div>
        </div>
        <form id="vendor-registration-form" onSubmit={handleSubmit} className={`max-w-[1200px] mx-auto px-6 py-8 space-y-10 ${activeVendorRegistrationTab === "vrf" ? "" : "hidden"}`}>
          {/* ══════ A — COMPANY PROFILE ══════ */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-0">
              <SectionHeader letter="A" title="Company Profile" />
            </div>
            <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {[
                { label: "Legal Name (as per PAN)", key: "legalName", type: "text" },
                { label: "Trade Name", key: "tradeName", type: "text" },
                { label: "Type of Organization", key: "orgType", type: "text" },
                { label: "Year of Establishment", key: "yearEstablished", type: "text" },
                { label: "Contact Person", key: "contactPerson", type: "text" },
                { label: "Designation", key: "designation", type: "text" },
                { label: "Mobile Number", key: "mobile", type: "tel" },
                { label: "Email ID", key: "email", type: "email" },
                { label: "Website", key: "website", type: "text" },
                { label: "PAN Number", key: "pan", type: "text" },
                { label: "GSTIN", key: "gstin", type: "text" },
                { label: "CIN (if applicable)", key: "cin", type: "text" },
                { label: "Udyam (MSME) No", key: "udyam", type: "text" },
                { label: "EPF Registration No", key: "epf", type: "text" },
                { label: "ESIC Registration No", key: "esic", type: "text" },
              ].map(({ label, key, type }) => (
                <div key={key}>
                  <label className={labelCls}>{label}</label>
                  <input
                    type={type}
                    value={(companyProfile as any)[key]}
                    onChange={(e) => setCP(key, e.target.value)}
                    className={inputCls}
                    placeholder={`Enter ${label.toLowerCase()}`}
                  />
                </div>
              ))}
              <div className="md:col-span-2 xl:col-span-3">
                <label className={labelCls}>Registered Address</label>
                <textarea
                  rows={2}
                  value={companyProfile.registeredAddress}
                  onChange={(e) => setCP("registeredAddress", e.target.value)}
                  className={`${inputCls} resize-none`}
                  placeholder="Enter registered address"
                />
              </div>
              <div className="md:col-span-2 xl:col-span-3">
                <label className={labelCls}>Corporate Address</label>
                <textarea
                  rows={2}
                  value={companyProfile.corporateAddress}
                  onChange={(e) => setCP("corporateAddress", e.target.value)}
                  className={`${inputCls} resize-none`}
                  placeholder="Enter corporate address"
                />
              </div>
            </div>
          </section>

          {/* ══════ B — BANK DETAILS ══════ */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-0">
              <SectionHeader letter="B" title="Bank Details" />
            </div>
            <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {[
                { label: "Bank Name", key: "bankName" },
                { label: "Branch", key: "branch" },
                { label: "Account Name", key: "accountName" },
                { label: "Account Number", key: "accountNumber" },
                { label: "IFSC Code", key: "ifscCode" },
                { label: "MICR Code", key: "micrCode" },
              ].map(({ label, key }) => (
                <div key={key}>
                  <label className={labelCls}>{label}</label>
                  <input
                    type="text"
                    value={(bankDetails as any)[key]}
                    onChange={(e) => setBank(key, e.target.value)}
                    className={inputCls}
                    placeholder={`Enter ${label.toLowerCase()}`}
                  />
                </div>
              ))}
              <div>
                <label className={labelCls}>Cancelled Cheque Submitted</label>
                <select
                  value={bankDetails.cancelledCheque}
                  onChange={(e) => setBank("cancelledCheque", e.target.value)}
                  className={`${inputCls} bg-white`}
                >
                  <option value="">Select...</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
            </div>
          </section>

          {/* ══════ C — NATURE OF BUSINESS ══════ */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-0">
              <SectionHeader letter="C" title="Nature of Business" />
              <p className="text-xs text-gray-500 mb-4 -mt-2">Select all applicable categories for this vendor</p>
            </div>
            <div className="px-6 pb-6 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {[
                { label: "Civil Contractor", key: "civilContractor" },
                { label: "Subcontractor", key: "subcontractor" },
                { label: "Material Supplier", key: "materialSupplier" },
                { label: "Equipment", key: "equipment" },
                { label: "Consultant", key: "consultant" },
                { label: "Service Provider", key: "serviceProvider" },
                { label: "Supplier", key: "supplier" },
              ].map(({ label, key }) => {
                const checked = (natureOfBusiness as any)[key] === "Yes";
                return (
                  <label
                    key={key}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors select-none ${
                      checked ? "border-[#010073] bg-[#010073]/5" : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setNOB(key, e.target.checked ? "Yes" : "")}
                      className="w-4 h-4 accent-[#010073] flex-shrink-0"
                    />
                    <span className={`text-xs font-semibold ${checked ? "text-[#010073]" : "text-gray-700"}`}>
                      {label}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* ══════ D — EXPERIENCE DETAILS ══════ */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-4">
              <SectionHeader letter="D" title="Experience Details" />
            </div>
            <div className="px-6 pb-6 overflow-x-auto">
              <table className="w-full text-sm border-collapse rounded-lg overflow-hidden border border-gray-200">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    <th className="px-4 py-3 text-left text-white font-semibold text-xs whitespace-nowrap" style={{ minWidth: "170px" }}>Field</th>
                    {["Client 1", "Client 2", "Client 3", "Client 4"].map((c) => (
                      <th key={c} className="px-4 py-3 text-center text-white font-semibold text-xs whitespace-nowrap" style={{ minWidth: "170px" }}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "Project Name", key: "projectName", type: "text" },
                    { label: "Client Name", key: "clientName", type: "text" },
                    { label: "Location", key: "location", type: "text" },
                    { label: "Work Description", key: "workDescription", type: "text" },
                    { label: "Contract Value (INR)", key: "contractValue", type: "number" },
                    { label: "Year", key: "year", type: "text" },
                    { label: "Completion Status", key: "completionStatus", type: "text" },
                  ].map(({ label, key, type }, rowIdx) => (
                    <tr key={key} className={rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-4 py-2.5 font-semibold text-gray-700 text-xs border border-gray-200">{label}</td>
                      {experience.map((exp, ci) => (
                        <td key={ci} className="px-2 py-2 border border-gray-200">
                          <input
                            type={type}
                            value={(exp as any)[key]}
                            onChange={(e) => {
                              const updated = [...experience];
                              updated[ci] = { ...updated[ci], [key]: e.target.value };
                              setExperience(updated);
                            }}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder="—"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* ══════ E — FINANCIAL DETAILS ══════ */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-4">
              <SectionHeader letter="E" title="Financial Details" />
            </div>
            <div className="px-6 pb-6 overflow-x-auto">
              <table className="w-full text-sm border-collapse border border-gray-200">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    <th className="px-4 py-3 text-left text-white font-semibold text-xs" style={{ minWidth: "200px" }}>Field</th>
                    {financialYears.map((fy) => (
                      <th key={fy} className="px-4 py-3 text-center text-white font-semibold whitespace-nowrap text-xs" style={{ minWidth: "150px" }}>{fy}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "Annual Turnover (INR)", key: "turnover", type: "number" },
                    { label: "Net Profit (INR)", key: "netProfit", type: "number" },
                  ].map(({ label, key, type }, rowIdx) => (
                    <tr key={key} className={rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-4 py-2.5 font-semibold text-gray-700 text-xs border border-gray-200">{label}</td>
                      {financial.map((fin, fi) => (
                        <td key={fi} className="px-2 py-2 border border-gray-200">
                          <input
                            type={type}
                            value={(fin as any)[key]}
                            onChange={(e) => {
                              const updated = [...financial];
                              updated[fi] = { ...updated[fi], [key]: e.target.value };
                              setFinancial(updated);
                            }}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder="0"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="bg-white">
                    <td className="px-4 py-2.5 font-semibold text-gray-700 text-xs border border-gray-200">CA Certified</td>
                    {financial.map((fin, fi) => (
                      <td key={fi} className="px-2 py-2 border border-gray-200">
                        <select
                          value={fin.caCertified}
                          onChange={(e) => {
                            const updated = [...financial];
                            updated[fi] = { ...updated[fi], caCertified: e.target.value };
                            setFinancial(updated);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073] bg-white"
                        >
                          <option value="">—</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ══════ F — COMPLIANCE & DECLARATION ══════ */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-4">
              <SectionHeader letter="F" title="Compliance & Declaration" />
              <p className="text-xs text-gray-500 -mt-2 mb-4">
                Upload each compliance document. The document status will automatically update upon successful upload.
              </p>
            </div>
            <div className="px-6 pb-6">
              <div className="rounded-lg border border-gray-200 overflow-hidden">
                {/* Table header */}
                <div
                  className="grid text-[10px] font-bold text-white uppercase tracking-widest px-4 py-3"
                  style={{ backgroundColor: "#010073", gridTemplateColumns: "1fr 200px 120px" }}
                >
                  <span>Compliance Item</span>
                  <span className="text-center">Attach Document</span>
                  <span className="text-center">Available</span>
                </div>

                {/* Rows */}
                {complianceItems.map((item, idx) => {
                  const uploaded = uploadedFiles[item];
                  const isAvailable = compliance[item];
                  return (
                    <div
                      key={item}
                      className={`grid items-center px-4 py-3.5 border-t border-gray-100 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50"}`}
                      style={{ gridTemplateColumns: "1fr 200px 120px" }}
                    >
                      {/* Item name */}
                      <span className="text-sm font-medium text-gray-800">{item}</span>

                      {/* Attach / Replace / Uploaded button */}
                      <div className="flex justify-center">
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="hidden"
                          ref={(el) => {
                            fileInputRefs.current[item] = el;
                          }}
                          onChange={(e) => handleFileChange(item, e)}
                        />
                        {uploaded ? (
                          <div className="flex flex-col items-center gap-1">
                            <button
                              type="button"
                              onClick={() => triggerFileInput(item)}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded border border-gray-300 text-gray-600 bg-white hover:border-gray-400 transition-colors"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Replace File
                            </button>
                            <span className="text-[10px] text-gray-400 truncate max-w-[160px]" title={uploaded.name}>
                              {uploaded.name}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => triggerFileInput(item)}
                            className="flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-semibold rounded border border-[#010073] text-[#010073] bg-white hover:bg-[#010073] hover:text-white transition-colors"
                          >
                            <Upload className="w-3 h-3" />
                            Attach
                          </button>
                        )}
                      </div>

                      {/* Available status */}
                      <div className="flex justify-center">
                        {isAvailable ? (
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-[#0dc74b]" />
                            <span className="text-xs font-bold text-[#0dc74b]">Yes</span>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-gray-400">No</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Business Escalation Matrix */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-4">
              <SectionHeader letter="G" title="Business Escalation Matrix" />
              <p className="text-xs text-gray-500 -mt-2 mb-4">
                Provide escalation contacts for each business function so Procurement has a clear communication path.
              </p>
            </div>
            <div className="px-6 pb-6 overflow-x-auto">
              <table className="w-full text-sm border-collapse rounded-lg overflow-hidden border border-gray-200">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    {["Sr. No.", "Department", "Name of Person", "Designation", "Email ID", "Mobile No"].map((heading) => (
                      <th
                        key={heading}
                        className="px-4 py-3 text-left text-white font-semibold text-xs whitespace-nowrap"
                        style={{ minWidth: heading === "Department" ? "210px" : "150px" }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {escalationMatrix.map((row, index) => (
                    <tr key={row.srNo} className={index % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-4 py-2.5 border border-gray-200 font-bold text-[#010073]">{row.srNo}</td>
                      <td className="px-4 py-2.5 border border-gray-200 font-semibold text-gray-700">
                        {row.department}
                      </td>
                      {[
                        { key: "nameOfPerson", placeholder: "Owner / SPOC name", type: "text" },
                        { key: "designation", placeholder: "Designation", type: "text" },
                        { key: "emailId", placeholder: "name@company.com", type: "email" },
                        { key: "mobileNo", placeholder: "+91 ...", type: "tel" },
                      ].map(({ key, placeholder, type }) => (
                        <td key={key} className="px-2 py-2 border border-gray-200">
                          <input
                            type={type}
                            value={(row as any)[key]}
                            onChange={(e) => setEscalation(index, key, e.target.value)}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder={placeholder}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[11px] text-gray-400 mt-3">
                Note: please include owner name and responsible contact details wherever applicable.
              </p>
            </div>
          </section>

          {/* Spacer for sticky footer */}
          <div className="h-4" />
        </form>
        <div className={`max-w-[1200px] mx-auto px-6 py-8 ${activeVendorRegistrationTab === "nda" && includeNda ? "" : "hidden"}`}>
          <div className="mb-4">
            <h2 className="text-sm font-bold text-gray-900">Non-disclosure agreement</h2>
            <p className="mt-1 text-xs text-gray-500">Follow the 3 steps below to complete your NDA.</p>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3.5 rounded-xl border border-[#0dc74b]/30 bg-[#0dc74b]/10 px-4 py-3.5" style={{ borderWidth: 0.5 }}>
              <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-[#0dc74b]">
                <Check className="h-4 w-4 text-white" />
              </div>
              <div className="flex-1">
                <p className="text-[13px] font-bold text-[#078b35]">Step 1 — Download the NDA</p>
                <p className="mt-1 text-xs text-[#2f8f55]">Click below to download the pre-filled NDA PDF</p>
                <a
                  // TODO: Replace with backend NDA template URL if available.
                  href="/NDA.docx"
                  download="NDA.docx"
                  className="mt-2 inline-flex items-center gap-1.5 rounded border border-gray-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-gray-600 transition-colors hover:border-gray-400"
                >
                  <Download className="h-3 w-3" />
                  Download NDA.docx
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5" style={{ borderWidth: 0.5 }}>
              <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-amber-500 text-[13px] font-medium text-white">
                2
              </div>
              <div className="flex-1">
                <p className="text-[13px] font-bold text-amber-800">Step 2 — Print, sign & scan</p>
                <p className="mt-1 text-xs text-amber-700">
                  Print the PDF · Sign on the signature page · Scan the signed document back to PDF or image
                </p>
              </div>
            </div>

            <div className="flex flex-col rounded-xl border border-gray-200 bg-white px-4 py-3.5" style={{ borderWidth: 0.5 }}>
              <div className="flex items-start gap-3.5">
                <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-gray-300 bg-gray-100 text-[13px] font-medium text-gray-700" style={{ borderWidth: 0.5 }}>
                  3
                </div>
                <div className="flex-1">
                  <p className="text-[13px] font-bold text-gray-900">Step 3 — Upload signed NDA</p>
                  <p className="mt-1 text-xs text-gray-500">Accepted: PDF, JPG, PNG · Max size: 10MB</p>
                </div>
              </div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => ndaFileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") ndaFileInputRef.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsNdaDragActive(true);
                }}
                onDragLeave={() => setIsNdaDragActive(false)}
                onDrop={handleNdaDrop}
                className={`mt-2.5 w-full cursor-pointer rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${isNdaDragActive ? "border-[#010073] bg-[#010073]/5" : "border-gray-300 bg-gray-50"}`}
              >
                {ndaFile ? (
                  <div className="flex items-center justify-center gap-2">
                    <FileText className="h-4 w-4 flex-shrink-0 text-gray-500" />
                    <span className="max-w-[70%] truncate text-[13px] font-medium text-gray-800" title={ndaFile.name}>
                      {ndaFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearNdaFile();
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-500 transition-colors hover:border-red-300 hover:text-red-500"
                      aria-label="Remove selected NDA file"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Upload className="h-6 w-6 text-gray-400" />
                    <p className="mt-2 text-[13px] text-gray-600">Drag & drop your signed NDA here</p>
                    <p className="mt-1 text-[11px] text-gray-400">or click to browse files</p>
                  </div>
                )}
              </div>
              <input
                ref={ndaFileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={handleNdaInputChange}
              />
              {ndaFileError && <p className="mt-2 text-xs font-medium text-red-600">{ndaFileError}</p>}
            </div>
          </div>

          {ndaSubmitWarning && <p className="mt-4 text-xs font-semibold text-amber-700">{ndaSubmitWarning}</p>}
          <div className="mt-5 flex justify-between">
            <button
              type="button"
              onClick={() => setActiveVendorRegistrationTab("vrf")}
              className="px-6 py-2.5 border-2 border-gray-300 rounded-lg text-sm font-semibold text-gray-600 hover:border-[#010073] hover:text-[#010073] transition-colors"
            >
              ← Back to VRF
            </button>
            <button
              type="button"
              onClick={handleReviewSubmitAll}
              className="px-8 py-2.5 rounded-lg text-sm font-bold text-white hover:opacity-90 transition-colors shadow-sm"
              style={{ backgroundColor: "#010073" }}
            >
              Review & submit all ↗
            </button>
          </div>
        </div>

        {/* ══════ TECHNICAL CAPABILITY TAB ══════ */}
        <div className={`max-w-[1200px] mx-auto px-6 py-8 space-y-8 ${activeVendorRegistrationTab === "technical" && includeTechnical ? "" : "hidden"}`}>
          <div className="mb-2">
            <h2 className="text-sm font-bold text-gray-900">Technical Capability — Builder Section</h2>
            <p className="mt-1 text-xs text-gray-500">Provide details about your equipment and key personnel for construction / builder projects.</p>
          </div>

          {/* Equipment List */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-4">
              <SectionHeader letter="T1" title="Equipment / Machinery List" />
              <p className="text-xs text-gray-500 -mt-2 mb-4">List the major equipment and machinery available for project deployment.</p>
            </div>
            <div className="px-6 pb-6 overflow-x-auto">
              <table className="w-full text-sm border-collapse rounded-lg overflow-hidden border border-gray-200">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    {["Sr.", "Equipment / Machinery Name", "Capacity / Specification", "Quantity", "Owned / Hired"].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-white font-semibold text-xs whitespace-nowrap" style={{ minWidth: h === "Sr." ? "50px" : "160px" }}>{h}</th>
                    ))}
                    <th className="px-3 py-3 text-white font-semibold text-xs w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {equipmentList.map((row, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-4 py-2.5 border border-gray-200 text-xs font-bold text-[#010073]">{idx + 1}</td>
                      {[
                        { key: "name", placeholder: "e.g. Tower Crane" },
                        { key: "capacity", placeholder: "e.g. 10T / 30m" },
                        { key: "quantity", placeholder: "e.g. 2" },
                        { key: "ownedHired", placeholder: "Owned / Hired" },
                      ].map(({ key, placeholder }) => (
                        <td key={key} className="px-2 py-2 border border-gray-200">
                          <input
                            type="text"
                            value={(row as any)[key]}
                            onChange={(e) => {
                              const updated = [...equipmentList];
                              updated[idx] = { ...updated[idx], [key]: e.target.value };
                              setEquipmentList(updated);
                            }}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder={placeholder}
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2 border border-gray-200 text-center">
                        <button
                          type="button"
                          onClick={() => setEquipmentList((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-gray-400 hover:text-red-500 transition-colors"
                          aria-label="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                type="button"
                onClick={() => setEquipmentList((prev) => [...prev, { name: "", capacity: "", quantity: "", ownedHired: "" }])}
                className="mt-3 flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#010073] border border-[#010073] rounded-lg hover:bg-[#010073] hover:text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </div>
          </section>

          {/* Key Personnel */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-4">
              <SectionHeader letter="T2" title="Key Personnel" />
              <p className="text-xs text-gray-500 -mt-2 mb-4">List the key technical personnel who will be deployed on projects.</p>
            </div>
            <div className="px-6 pb-6 overflow-x-auto">
              <table className="w-full text-sm border-collapse rounded-lg overflow-hidden border border-gray-200">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    {["Sr.", "Designation", "Qualification", "Experience (Yrs)", "Certification / License"].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-white font-semibold text-xs whitespace-nowrap" style={{ minWidth: h === "Sr." ? "50px" : "160px" }}>{h}</th>
                    ))}
                    <th className="px-3 py-3 text-white font-semibold text-xs w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {personnel.map((row, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-4 py-2.5 border border-gray-200 text-xs font-bold text-[#010073]">{idx + 1}</td>
                      {[
                        { key: "designation", placeholder: "e.g. Site Engineer" },
                        { key: "qualification", placeholder: "e.g. B.E. Civil" },
                        { key: "experience", placeholder: "e.g. 8" },
                        { key: "certification", placeholder: "e.g. PMP, ISO Lead Auditor" },
                      ].map(({ key, placeholder }) => (
                        <td key={key} className="px-2 py-2 border border-gray-200">
                          <input
                            type="text"
                            value={(row as any)[key]}
                            onChange={(e) => {
                              const updated = [...personnel];
                              updated[idx] = { ...updated[idx], [key]: e.target.value };
                              setPersonnel(updated);
                            }}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder={placeholder}
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2 border border-gray-200 text-center">
                        <button
                          type="button"
                          onClick={() => setPersonnel((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-gray-400 hover:text-red-500 transition-colors"
                          aria-label="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                type="button"
                onClick={() => setPersonnel((prev) => [...prev, { designation: "", qualification: "", experience: "", certification: "" }])}
                className="mt-3 flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#010073] border border-[#010073] rounded-lg hover:bg-[#010073] hover:text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </div>
          </section>

          <div className="mt-2 flex justify-between">
            <button
              type="button"
              onClick={() => setActiveVendorRegistrationTab("vrf")}
              className="px-6 py-2.5 border-2 border-gray-300 rounded-lg text-sm font-semibold text-gray-600 hover:border-[#010073] hover:text-[#010073] transition-colors"
            >
              ← Back to VRF
            </button>
            <button
              type="button"
              form="vendor-registration-form"
              onClick={() => {
                const vendorRegistrationForm = document.getElementById("vendor-registration-form") as HTMLFormElement | null;
                vendorRegistrationForm?.requestSubmit();
              }}
              className="px-8 py-2.5 rounded-lg text-sm font-bold text-white hover:opacity-90 transition-colors shadow-sm"
              style={{ backgroundColor: "#010073" }}
            >
              Submit Registration ↗
            </button>
          </div>
        </div>
      </main>

      {/* ── Sticky Bottom Action Bar ── */}
      <footer className={`sticky bottom-0 z-40 border-t border-gray-200 bg-white shadow-[0_-2px_12px_rgba(0,0,0,0.08)] ${activeVendorRegistrationTab === "vrf" ? "" : "hidden"}`}>
        {/* Live progress bar strip */}
        <div className="h-1 w-full bg-gray-100 overflow-hidden">
          <div
            className="h-full transition-all duration-500"
            style={{
              width: `${liveCompletion}%`,
              backgroundColor: liveCompletion >= 75 ? "#0dc74b" : liveCompletion >= 40 ? "#60a5fa" : "#010073",
            }}
          />
        </div>
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <p className="text-xs text-gray-500 hidden md:block">
              All fields marked <span className="text-red-500 font-semibold">*</span> are mandatory. Uploaded documents must be in PDF, JPG, or PNG format.
            </p>
            <span
              className="text-xs font-bold hidden md:block"
              style={{ color: liveCompletion >= 75 ? "#0dc74b" : "#010073" }}
            >
              {liveCompletion}% complete
            </span>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              className="px-6 py-2.5 border-2 border-gray-300 rounded-lg text-sm font-semibold text-gray-600 hover:border-[#010073] hover:text-[#010073] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={includeNda ? handleSaveAndContinueToNda : includeTechnical ? () => setActiveVendorRegistrationTab("technical") : undefined}
              {...(!includeNda && !includeTechnical ? { form: "vendor-registration-form", type: "submit" } : {})}
              className="px-8 py-2.5 rounded-lg text-sm font-bold text-white hover:opacity-90 transition-colors shadow-sm"
              style={{ backgroundColor: "#010073" }}
            >
              {includeNda ? "Save & continue to NDA →" : includeTechnical ? "Save & continue to Builder →" : "Submit Registration"}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
