import { useRef, useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import {
  Plus, Trash2, Upload, CheckCircle2, RefreshCw,
  Building2, Download, FileText, X, Check,
} from "lucide-react";
import { uploadFile as uploadFileToR2 } from "../utils/supabaseStorage";
import { buildNdaHtml } from "../utils/ndaPdfGenerator";
import { generatePdfFromHtml } from "../utils/pdfGenerator";

// ─── Types ────────────────────────────────────────────────────────────────────

interface VendorRegistrationFormProps {
  onClose?: () => void;
  formToken?: string;
  vendorEmail?: string;
  vendorCompany?: string;
  requestId?: string;
  ndaDownloadUrl?: string;
  includeNda?: boolean;
  includeTechnical?: boolean;
  deadline?: string;
}

type UploadedVendorFile = {
  name: string;
  downloadURL: string;
  storagePath: string;
  size: number;
  type: string;
  uploadedAt: string;
};

// ─── Constants ────────────────────────────────────────────────────────────────

// Brand accents, referenced from the design-system tokens so this public
// form tracks the same palette as the rest of the product.
const NAV = "var(--primary)";
const ACCENT = "var(--brand-2)";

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
  "Other Documents",
];

const escalationMatrixRows = [
  { srNo: "A", department: "Owners" },
  { srNo: "B", department: "Director" },
  { srNo: "C", department: "Drawings" },
  { srNo: "D", department: "Technical Submittals" },
  { srNo: "E", department: "Billing / Payments" },
  { srNo: "F", department: "Commercials / Quotations" },
];

// Generate last 4 fiscal years dynamically based on current date
const generateFinancialYears = (): string[] => {
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth(); // 0-11 (Jan=0, Dec=11)
  const currentYear = currentDate.getFullYear();
  
  // Indian FY runs April-March (April = month 3)
  // If current month is April or later (3-11), we're in FY starting this year
  // If current month is Jan-Mar (0-2), we're in FY that started last year
  const currentFYStartYear = currentMonth >= 3 ? currentYear : currentYear - 1;
  
  const years: string[] = [];
  for (let i = 0; i < 4; i++) {
    const startYear = currentFYStartYear - i;
    const endYear = startYear + 1;
    years.push(`FY ${startYear}-${String(endYear).slice(-2)}`);
  }
  
  return years;
};

const financialYears = generateFinancialYears();

const CORE_STEPS = [
  { id: "company",    letter: "A", title: "Company profile",       sub: "Legal & contact info" },
  { id: "bank",       letter: "B", title: "Bank details",          sub: "Payment information" },
  { id: "business",   letter: "C", title: "Nature of business",    sub: "Business categories" },
  { id: "experience", letter: "D", title: "Experience",            sub: "Past projects" },
  { id: "financial",  letter: "E", title: "Financials",            sub: "Turnover & profit" },
  { id: "compliance", letter: "F", title: "Compliance",            sub: "Document uploads" },
  { id: "escalation", letter: "G", title: "Escalation matrix",     sub: "Contact hierarchy" },
];

const TECHNICAL_STEP = {
  id: "technical",
  letter: "T",
  title: "Technical capability",
  sub: "Equipment & people",
};

const NDA_STEP = {
  id: "nda", letter: "✓", title: "NDA", sub: "Non-disclosure agreement",
};

// ─── Small shared UI ──────────────────────────────────────────────────────────

const inputCls =
  "w-full px-3 py-2 border border-border rounded-field focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/90 text-sm bg-card transition-colors placeholder:text-muted-foreground/70";

const labelCls = "block text-caption font-semibold text-muted-foreground mb-1.5 uppercase tracking-wider";

function FieldGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {children}
    </div>
  );
}

function SectionHead({
  letter,
  title,
  desc,
  accent = NAV,
}: {
  letter: string;
  title: string;
  desc?: string;
  accent?: string;
}) {
  return (
    <div className="mb-7">
      <div className="flex items-center gap-3">
        <span
          className="w-7 h-7 rounded-md flex items-center justify-center text-primary-foreground text-caption font-semibold flex-shrink-0"
          style={{ background: accent }}
        >
          {letter}
        </span>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      </div>
      {desc && <p className="mt-1.5 text-caption text-muted-foreground leading-relaxed ml-10">{desc}</p>}
    </div>
  );
}

function SubHead({ title }: { title: string }) {
  return (
    <div className="text-caption font-semibold text-muted-foreground/70 uppercase tracking-wider pb-2 border-b border-border mb-4">
      {title}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function VendorRegistrationForm({
  onClose,
  formToken,
  vendorEmail,
  vendorCompany,
  requestId,
  ndaDownloadUrl = "#",
  includeNda = false,
  includeTechnical = false,
  deadline,
}: VendorRegistrationFormProps) {
  const navigate = useNavigate();
  const latestFormRef = useRef<any>(null);
  const submittedRef = useRef(false);
  const initialLoadCompleteRef = useRef(false);

  // Build step list dynamically based on procurement flags
  const steps = [
    ...CORE_STEPS.slice(0, 5),
    ...(includeTechnical ? [TECHNICAL_STEP] : []),
    ...CORE_STEPS.slice(5),
    ...(includeNda ? [NDA_STEP] : []),
  ];
  const [currentStep, setCurrentStep] = useState(0);

  const deadlineBanner = (() => {
    if (!deadline) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dl = new Date(deadline);
    dl.setHours(0, 0, 0, 0);
    const diffDays = Math.round((dl.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const formatted = dl.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    if (diffDays < 0) return null;
    if (diffDays === 0) return { type: "urgent" as const, text: `Submission deadline is TODAY (${formatted}). Submit before midnight.` };
    if (diffDays === 1) return { type: "urgent" as const, text: `Submission deadline is TOMORROW (${formatted}). Please submit today.` };
    if (diffDays <= 3) return { type: "warning" as const, text: `Deadline in ${diffDays} days - ${formatted}. Please submit soon.` };
    if (diffDays <= 7) return { type: "info" as const, text: `Submission deadline: ${formatted} (${diffDays} days remaining).` };
    return null;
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
    gstDetails: [{ gstin: "", location: "" }] as { gstin: string; location: string }[],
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
    micrCode: ""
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
    labourContractor: "",
    otherCategories: [] as string[],
  });

  // ── Section D ──────────────────────────────────────────────────────────────
  const [experience, setExperience] = useState(
    Array.from({ length: 4 }, () => ({
      projectName: "", clientName: "", location: "",
      workDescription: "", contractValue: "", year: "", completionStatus: "",
    }))
  );

  // ── Section E ──────────────────────────────────────────────────────────────
  const [financial, setFinancial] = useState(
    Array.from({ length: 4 }, (_, i) => ({ year: financialYears[i], turnover: "", netProfit: "", caCertified: "" }))
  );

  // ── Technical ─────────────────────────────────────────────────────────────
  const [equipmentList, setEquipmentList] = useState(
    Array.from({ length: 4 }, () => ({ name: "", capacity: "", quantity: "", ownedHired: "" }))
  );
  const [personnel, setPersonnel] = useState([
    { designation: "", qualification: "", experience: "", certification: "" },
  ]);

  // ── Section F ─────────────────────────────────────────────────────────────
  const [customComplianceItems, setCustomComplianceItems] = useState<string[]>([]);
  const [newDocumentName, setNewDocumentName] = useState("");

  const allComplianceItems = [...complianceItems, ...customComplianceItems];

  const [compliance, setCompliance] = useState<Record<string, boolean>>(
    Object.fromEntries(complianceItems.map((k) => [k, false]))
  );
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, UploadedVendorFile | string | null>>(
    Object.fromEntries(complianceItems.map((k) => [k, null]))
  );
  const [uploadingFiles, setUploadingFiles] = useState<Record<string, boolean>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // ── Section G ─────────────────────────────────────────────────────────────
  const [escalationMatrix, setEscalationMatrix] = useState(
    escalationMatrixRows.map((r) => ({ ...r, nameOfPerson: "", designation: "", emailId: "", mobileNo: "" }))
  );

  // ── NDA ───────────────────────────────────────────────────────────────────
  const [ndaFile, setNdaFile] = useState<File | null>(null);
  const [ndaFileError, setNdaFileError] = useState("");
  const [isNdaDragActive, setIsNdaDragActive] = useState(false);
  const ndaFileInputRef = useRef<HTMLInputElement | null>(null);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const setCP = (k: string, v: string) => setCompanyProfile((p) => ({ ...p, [k]: v }));
  const setBank = (k: string, v: string) => setBankDetails((p) => ({ ...p, [k]: v }));
  const setNOB = (k: string, v: string) => setNatureOfBusiness((p) => ({ ...p, [k]: v }));
  const setEscalation = (i: number, k: string, v: string) =>
    setEscalationMatrix((prev) => prev.map((row, idx) => (idx === i ? { ...row, [k]: v } : row)));
  const normalizeUploadedFiles = (files: any) =>
    Object.fromEntries(
      Object.entries(files || {}).map(([key, value]) => [
        key,
        typeof value === "string"
          ? value
          : value && typeof value === "object"
          ? value
          : null,
      ])
    ) as Record<string, UploadedVendorFile | string | null>;
  const getUploadedFileName = (file: UploadedVendorFile | string | null | undefined) =>
    typeof file === "string" ? file : file?.name || null;
  const getStorageFolder = (item: string) => {
    const ownerId = requestId || formToken || "draft";
    const documentSlug = item.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `Procurement/Vendor Documents/${ownerId}/${documentSlug}`;
  };

  const handleFileChange = async (item: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validType = /\.(pdf|jpe?g|png)$/i.test(file.name);
    const validSize = file.size <= 10 * 1024 * 1024;
    if (!validType || !validSize) {
      alert("Invalid file. Please upload a PDF, JPG, or PNG under 10 MB.");
      e.target.value = "";
      return;
    }

    setUploadingFiles((p) => ({ ...p, [item]: true }));
    try {
      const result = await uploadFileToR2(file, getStorageFolder(item));
      setUploadedFiles((p) => ({ ...p, [item]: result.metadata as UploadedVendorFile }));
      setCompliance((p) => ({ ...p, [item]: true }));
    } catch (error) {
      console.error("Vendor document upload failed:", error);
      alert("Could not upload the document. Please try again.");
      setCompliance((p) => ({ ...p, [item]: false }));
    } finally {
      setUploadingFiles((p) => ({ ...p, [item]: false }));
      e.target.value = "";
    }
  };

  const handleNdaFileSelection = async (file?: File | null) => {
    if (!file) return;
    const validType = /\.(pdf|jpe?g|png)$/i.test(file.name);
    const validSize = file.size <= 10 * 1024 * 1024;
    if (!validType || !validSize) {
      setNdaFile(null);
      setNdaFileError("Invalid file. Please upload a PDF, JPG, or PNG under 10 MB.");
      setUploadedFiles((p) => {
        const next = { ...p };
        delete next.NDA;
        return next;
      });
      return;
    }
    setNdaFile(file);
    setNdaFileError("");
    setUploadingFiles((p) => ({ ...p, NDA: true }));
    try {
      const result = await uploadFileToR2(file, getStorageFolder("NDA"));
      setUploadedFiles((p) => ({ ...p, NDA: result.metadata as UploadedVendorFile }));
    } catch (error) {
      console.error("NDA upload failed:", error);
      setNdaFile(null);
      setNdaFileError("Could not upload the NDA. Please try again.");
      setUploadedFiles((p) => {
        const next = { ...p };
        delete next.NDA;
        return next;
      });
    } finally {
      setUploadingFiles((p) => ({ ...p, NDA: false }));
    }
  };

  const buildDraftPayload = () => ({
    submittedAt: new Date().toISOString(),
    status: "Draft",
    rejectionReason: null,
    companyProfile, bankDetails, natureOfBusiness,
    experience, financial, equipmentList, personnel,
    compliance, escalationMatrix, uploadedFiles,
  });

  const handleClose = () => { onClose ? onClose() : navigate(-1); };

  const isLastStep = currentStep === steps.length - 1;
  const isNdaStep = steps[currentStep]?.id === "nda";

  const handleNext = async () => {
    if (isLastStep) {
      if (Object.values(uploadingFiles).some(Boolean)) {
        alert("Please wait for document uploads to finish before submitting.");
        return;
      }
      if (isNdaStep && !ndaFile) {
        setNdaFileError("Please upload your signed NDA before submitting.");
        return;
      }
      await handleSubmit();
      return;
    }
    // Save draft when leaving a step
    if (requestId && initialLoadCompleteRef.current) {
      try {
        await fetch(`/api/registration-data/${requestId}/draft`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            formData: latestFormRef.current,
            formToken,
            lastUpdatedAt: new Date().toISOString(),
          }),
        });
      } catch (e) {
        console.error("Draft save failed:", e);
      }
    }
    setCurrentStep((s) => s + 1);
  };

  const handleSubmit = async () => {
    if (!uploadedFiles["CancelledCheque"]) {
      alert("A cancelled cheque must be uploaded to submit the registration.");
      return;
    }

    const vendorRegistration = {
      submittedAt: new Date().toISOString(),
      status: "Submitted",
      rejectionReason: null,
      companyProfile, bankDetails, natureOfBusiness,
      experience, financial, equipmentList, personnel,
      compliance, escalationMatrix, uploadedFiles,
    };
    const resolvedVendorEmail = vendorEmail || companyProfile.email;
    if (!resolvedVendorEmail) {
      alert("Vendor email is required to submit this registration.");
      return;
    }
    const resolvedFormToken = formToken || crypto.randomUUID();
    try {
      const resp = await fetch(`/api/registration-data/${requestId}/submit`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId, formToken: resolvedFormToken,
          vendorEmail: resolvedVendorEmail, formData: vendorRegistration,
        }),
      });
      if (resp.status === 410) {
        const body = await resp.json().catch(() => null);
        submittedRef.current = true;
        alert(body?.message || "This registration link has expired. Please contact procurement.");
        navigate(`/vendor-registration?requestId=${encodeURIComponent(requestId)}&token=${encodeURIComponent(resolvedFormToken)}`);
        return;
      }
      if (!resp.ok) throw new Error("Network response was not ok");
      const result = await resp.json();
      navigate("/vendor-registration-success", {
        state: { registrationId: requestId, formToken: resolvedFormToken },
      });
      submittedRef.current = true;
    } catch (err) {
      console.error("Submit error:", err);
      // Save offline draft for this specific request
      if (requestId) {
        localStorage.setItem(`draft_${requestId}`, JSON.stringify(vendorRegistration));
      }
      alert("Network error: Failed to submit to the server. Your data has been saved as an offline draft on this device. Please check your connection and click Submit again later.");
    }
  };

  const fetchExistingRegistration = useCallback(async () => {
    if (!requestId) return;
    try {
      const resp = await fetch(`/api/registration-data/${requestId}?token=${encodeURIComponent(formToken || "")}`);
      if (!resp.ok) return;
      const result = await resp.json();
      const request = result?.data?.request;
      const form = result?.data?.registrationData?.formData;

      if (request || form) {
        setCompanyProfile((prev) => {
          let newCp = { ...prev, ...form?.companyProfile };
          if (form?.companyProfile?.gstin && (!form?.companyProfile?.gstDetails || form.companyProfile.gstDetails.length === 0)) {
            newCp.gstDetails = [{ gstin: form.companyProfile.gstin, location: "" }];
          }
          if (!newCp.gstDetails || newCp.gstDetails.length === 0) {
            newCp.gstDetails = [{ gstin: "", location: "" }];
          }
          newCp.legalName = request?.vendorCompany || vendorCompany || form?.companyProfile?.legalName || prev.legalName;
          newCp.email = request?.vendorEmail || vendorEmail || form?.companyProfile?.email || prev.email;
          return newCp;
        });
      }
      if (!form) { initialLoadCompleteRef.current = true; return; }
      setBankDetails((p) => ({ ...p, ...form.bankDetails }));
      setNatureOfBusiness((p) => ({ ...p, ...form.natureOfBusiness }));
      if (Array.isArray(form.experience) && form.experience.length) setExperience(form.experience);
      if (Array.isArray(form.financial) && form.financial.length) setFinancial(form.financial);
      if (Array.isArray(form.equipmentList) && form.equipmentList.length) setEquipmentList(form.equipmentList);
      if (Array.isArray(form.personnel) && form.personnel.length) setPersonnel(form.personnel);
      if (form.compliance) {
        setCompliance((p) => ({ ...p, ...form.compliance }));
        const customKeys = Object.keys(form.compliance).filter(k => !complianceItems.includes(k) && k !== 'NDA');
        if (customKeys.length > 0) {
          setCustomComplianceItems(prev => [...new Set([...prev, ...customKeys])]);
        }
      }
      if (form.uploadedFiles && typeof form.uploadedFiles === "object") {
        const normalized = normalizeUploadedFiles(form.uploadedFiles);
        setUploadedFiles((p) => ({ ...p, ...normalized }));
        const ndaName = getUploadedFileName(normalized.NDA);
        if (ndaName) setNdaFile(new File([], ndaName));
      }
      if (Array.isArray(form.escalationMatrix) && form.escalationMatrix.length) {
        setEscalationMatrix(
          escalationMatrixRows.map((base, i) => ({
            ...base, nameOfPerson: "", designation: "", emailId: "", mobileNo: "",
            ...(form.escalationMatrix[i] || {}),
            srNo: base.srNo, department: base.department,
          }))
        );
      }
    } catch (e) {
      console.error("Failed to load existing vendor registration:", e);
    } finally {
      initialLoadCompleteRef.current = true;
    }
  }, [requestId, formToken, vendorCompany, vendorEmail]);

  useEffect(() => { latestFormRef.current = buildDraftPayload(); },
    [companyProfile, bankDetails, natureOfBusiness, experience, financial, equipmentList, personnel, compliance, uploadedFiles, escalationMatrix]);

  useEffect(() => { fetchExistingRegistration(); }, [fetchExistingRegistration]);

  useEffect(() => {
    if (!requestId || !initialLoadCompleteRef.current) return;
    const saveDraft = async () => {
      if (submittedRef.current || !latestFormRef.current) return;
      try {
        await fetch(`/api/registration-data/${requestId}/draft`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ formData: latestFormRef.current, formToken, lastUpdatedAt: new Date().toISOString() }),
        });
      } catch (e) { console.error("Auto-save failed:", e); }
    };
    saveDraft();
    const interval = setInterval(saveDraft, 60000);
    return () => clearInterval(interval);
  }, [requestId, formToken, companyProfile, bankDetails, natureOfBusiness, experience, financial, equipmentList, personnel, compliance, uploadedFiles, escalationMatrix]);

  const progressPct = Math.round(((currentStep + 1) / steps.length) * 100);

  // ─────────────────────────────────────────────────────────────────────────
  // Section renderers
  // ─────────────────────────────────────────────────────────────────────────

  const renderCompanyProfile = () => (
    <>
      <SectionHead letter="A" title="Company profile" desc="Legal entity details and primary contact. Must match your PAN / ROC filing exactly." />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {([
          ["Legal name (as per PAN)", "legalName", "text"],
          ["Trade name", "tradeName", "text"],
          ["Type of organisation", "orgType", "text"],
          ["Year of establishment", "yearEstablished", "text"],
          ["Contact person", "contactPerson", "text"],
          ["Designation", "designation", "text"],
          ["Mobile number", "mobile", "tel"],
          ["Email ID", "email", "email"],
          ["Website", "website", "text"],
          ["PAN number", "pan", "text"],
          ["CIN (if applicable)", "cin", "text"],
          ["Udyam / MSME no.", "udyam", "text"],
          ["EPF registration no.", "epf", "text"],
          ["ESIC registration no.", "esic", "text"],
        ] as [string, string, string][]).map(([label, key, type]) => (
          <FieldGroup key={key} label={label}>
            <input type={type} value={(companyProfile as any)[key]}
              onChange={(e) => setCP(key, e.target.value)}
              className={inputCls} placeholder={`Enter ${label.toLowerCase()}`} />
          </FieldGroup>
        ))}
        {companyProfile.gstDetails.map((gst, idx) => (
          <div key={idx} className="md:col-span-2 xl:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-5 relative border p-4 rounded-card bg-muted/50 border-border">
            {idx > 0 && (
              <button type="button" onClick={() => setCompanyProfile(prev => ({ ...prev, gstDetails: prev.gstDetails.filter((_, i) => i !== idx) }))}
                className="absolute -top-3 -right-3 w-7 h-7 bg-card rounded-full border shadow flex items-center justify-center text-crit hover:bg-crit-soft">
                &times;
              </button>
            )}
            <FieldGroup label={`GSTIN ${idx > 0 ? idx + 1 : '(Primary)'}`}>
              <input type="text" value={gst.gstin}
                onChange={(e) => setCompanyProfile(prev => ({ ...prev, gstDetails: prev.gstDetails.map((g, i) => i === idx ? { ...g, gstin: e.target.value } : g) }))}
                className={inputCls} placeholder="Enter GSTIN" />
            </FieldGroup>
            <FieldGroup label={`Location for GSTIN ${idx > 0 ? idx + 1 : ''}`}>
              <input type="text" value={gst.location}
                onChange={(e) => setCompanyProfile(prev => ({ ...prev, gstDetails: prev.gstDetails.map((g, i) => i === idx ? { ...g, location: e.target.value } : g) }))}
                className={inputCls} placeholder="e.g. Maharashtra, Delhi" />
            </FieldGroup>
          </div>
        ))}
        <div className="md:col-span-2 xl:col-span-3 flex justify-start -mt-2">
           <button type="button" onClick={() => setCompanyProfile(prev => ({ ...prev, gstDetails: [...prev.gstDetails, { gstin: "", location: "" }] }))}
              className="text-xs font-semibold px-3 py-1.5 rounded-field border flex items-center gap-1.5 bg-card transition-colors hover:bg-muted"
              style={{ borderColor: ACCENT, color: ACCENT }}>
              <Plus className="w-3 h-3" /> Add another GSTIN
           </button>
        </div>
        <div className="md:col-span-2 xl:col-span-3">
          <FieldGroup label="Registered address">
            <textarea rows={2} value={companyProfile.registeredAddress}
              onChange={(e) => setCP("registeredAddress", e.target.value)}
              className={`${inputCls} resize-none`} placeholder="Street, city, state, PIN" />
          </FieldGroup>
        </div>
        <div className="md:col-span-2 xl:col-span-3">
          <FieldGroup label="Corporate address">
            <textarea rows={2} value={companyProfile.corporateAddress}
              onChange={(e) => setCP("corporateAddress", e.target.value)}
              className={`${inputCls} resize-none`} placeholder="If different from registered address" />
          </FieldGroup>
        </div>
      </div>
    </>
  );

  const renderBankDetails = () => (
    <>
      <SectionHead letter="B" title="Bank details" desc="Used for payment processing. Ensure the account name matches your registration exactly." />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {([
          ["Bank name", "bankName"],
          ["Branch", "branch"],
          ["Account name", "accountName"],
          ["Account number", "accountNumber"],
          ["IFSC code", "ifscCode"],
          ["MICR code", "micrCode"],
        ] as [string, string][]).map(([label, key]) => (
          <FieldGroup key={key} label={label}>
            <input type="text" value={(bankDetails as any)[key]}
              onChange={(e) => setBank(key, e.target.value)}
              className={inputCls} placeholder={`Enter ${label.toLowerCase()}`} />
          </FieldGroup>
        ))}
        <FieldGroup label="Cancelled Cheque Copy">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between p-2.5 border border-border rounded-field bg-muted/50">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-semibold text-foreground">Cheque Copy <span className="text-crit">*</span></span>
              </div>
              <div className="flex items-center gap-3">
                {uploadedFiles["CancelledCheque"] && (
                  <span className="text-caption text-muted-foreground truncate max-w-[120px]" title={getUploadedFileName(uploadedFiles["CancelledCheque"]) || ""}>
                    {getUploadedFileName(uploadedFiles["CancelledCheque"])}
                  </span>
                )}
                <button type="button" onClick={() => fileInputRefs.current["CancelledCheque"]?.click()}
                  disabled={uploadingFiles["CancelledCheque"]}
                  className="flex items-center gap-1.5 px-3 py-1 text-caption font-semibold rounded border bg-card hover:bg-muted transition-colors"
                  style={{ borderColor: NAV, color: NAV }}>
                  {uploadedFiles["CancelledCheque"] ? <RefreshCw className="w-3 h-3" /> : <Upload className="w-3 h-3" />}
                  {uploadingFiles["CancelledCheque"] ? "..." : (uploadedFiles["CancelledCheque"] ? "Replace" : "Upload")}
                </button>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden"
                  ref={(el) => { fileInputRefs.current["CancelledCheque"] = el; }}
                  onChange={(e) => handleFileChange("CancelledCheque", e)} />
              </div>
            </div>
          </div>
        </FieldGroup>
      </div>
    </>
  );

  const renderNatureOfBusiness = () => {
    const items: [string, string][] = [
      ["Civil Contractor", "civilContractor"],
      ["Subcontractor", "subcontractor"],
      ["Material Supplier", "materialSupplier"],
      ["Equipment", "equipment"],
      ["Consultant", "consultant"],
      ["Service Provider", "serviceProvider"],
      ["Supplier", "supplier"],
      ["Labour Contractor", "labourContractor"],
    ];
    return (
      <>
        <SectionHead letter="C" title="Nature of business" desc="Select all categories that apply. Multiple selections are fine." />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {items.map(([label, key]) => {
            const checked = (natureOfBusiness as any)[key] === "Yes";
            return (
              <label key={key}
                className={`flex items-center gap-3 p-3.5 rounded-card border cursor-pointer transition-all select-none ${
                  checked
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-border hover:border-border bg-card"
                }`}>
                <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border transition-colors ${
                  checked ? "bg-primary border-primary" : "border-border"
                }`}>
                  {checked && <Check className="w-2.5 h-2.5 text-primary-foreground" strokeWidth={3} />}
                </div>
                <input type="checkbox" checked={checked}
                  onChange={(e) => setNOB(key, e.target.checked ? "Yes" : "")}
                  className="hidden" />
                <span className={`text-xs font-semibold ${checked ? "text-primary" : "text-foreground"}`}>
                  {label}
                </span>
              </label>
            );
          })}
        </div>
        <div className="mt-4">
          <label className="text-xs font-semibold text-foreground mb-2 block">Other Categories</label>
          <div className="space-y-3">
            {natureOfBusiness.otherCategories.map((cat, idx) => (
              <div key={idx} className="flex items-center gap-3 w-full max-w-md">
                <input type="text" value={cat}
                  onChange={(e) => setNatureOfBusiness(prev => ({ ...prev, otherCategories: prev.otherCategories.map((c, i) => i === idx ? e.target.value : c) }))}
                  className={inputCls} placeholder="Specify other nature of business" />
                <button type="button" onClick={() => setNatureOfBusiness(prev => ({ ...prev, otherCategories: prev.otherCategories.filter((_, i) => i !== idx) }))}
                  className="w-8 h-8 rounded border border-crit/30 text-crit hover:bg-crit-soft flex items-center justify-center flex-shrink-0 transition-colors">
                  &times;
                </button>
              </div>
            ))}
            <button type="button" onClick={() => setNatureOfBusiness(prev => ({ ...prev, otherCategories: [...prev.otherCategories, ""] }))}
              className="text-xs font-semibold px-3 py-1.5 rounded-field border flex items-center gap-1.5 bg-card transition-colors hover:bg-muted"
              style={{ borderColor: ACCENT, color: ACCENT }}>
              <Plus className="w-3 h-3" /> Add Other Category
            </button>
          </div>
        </div>
      </>
    );
  };

  const renderExperience = () => (
    <>
      <SectionHead letter="D" title="Experience details" desc="Up to four representative projects. Contract value in INR." />
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr style={{ background: NAV }}>
              <th className="px-4 py-3 text-left text-primary-foreground font-medium text-xs whitespace-nowrap" style={{ minWidth: 160 }}>Field</th>
              {["Client 1", "Client 2", "Client 3", "Client 4"].map((c) => (
                <th key={c} className="px-4 py-3 text-center text-primary-foreground font-medium text-xs whitespace-nowrap" style={{ minWidth: 170 }}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {([
              ["Project name", "projectName", "text"],
              ["Client name", "clientName", "text"],
              ["Location", "location", "text"],
              ["Work description", "workDescription", "text"],
              ["Contract value (INR)", "contractValue", "number"],
              ["Year", "year", "text"],
              ["Completion status", "completionStatus", "text"],
            ] as [string, string, string][]).map(([label, key, type], ri) => (
              <tr key={key} className={ri % 2 === 0 ? "bg-card" : "bg-muted/60"}>
                <td className="px-4 py-2.5 font-semibold text-muted-foreground text-xs border-r border-border whitespace-nowrap">{label}</td>
                {experience.map((exp, ci) => (
                  <td key={ci} className="px-2 py-2 border-l border-border">
                    <input type={type} value={(exp as any)[key]}
                      onChange={(e) => {
                        const updated = [...experience];
                        updated[ci] = { ...updated[ci], [key]: e.target.value };
                        setExperience(updated);
                      }}
                      className="w-full px-2.5 py-1.5 border border-border rounded-field text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/90 bg-card placeholder:text-muted-foreground/70"
                      placeholder="-" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );

  const renderFinancial = () => (
    <>
      <SectionHead letter="E" title="Financial details" desc="Annual turnover and net profit for the last four financial years." />
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr style={{ background: NAV }}>
              <th className="px-4 py-3 text-left text-primary-foreground font-medium text-xs" style={{ minWidth: 200 }}>Field</th>
              {financialYears.map((fy) => (
                <th key={fy} className="px-4 py-3 text-center text-primary-foreground font-medium text-xs whitespace-nowrap" style={{ minWidth: 150 }}>{fy}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {([
              ["Annual turnover (INR)", "turnover", "number"],
              ["Net profit (INR)", "netProfit", "number"],
            ] as [string, string, string][]).map(([label, key, type], ri) => (
              <tr key={key} className={ri % 2 === 0 ? "bg-card" : "bg-muted/60"}>
                <td className="px-4 py-2.5 font-semibold text-muted-foreground text-xs border-r border-border">{label}</td>
                {financial.map((fin, fi) => (
                  <td key={fi} className="px-2 py-2 border-l border-border">
                    <input type={type} value={(fin as any)[key]}
                      onChange={(e) => {
                        const updated = [...financial];
                        updated[fi] = { ...updated[fi], [key]: e.target.value };
                        setFinancial(updated);
                      }}
                      className="w-full px-2.5 py-1.5 border border-border rounded-field text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/90 bg-card placeholder:text-muted-foreground/70"
                      placeholder="0" />
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-card">
              <td className="px-4 py-2.5 font-semibold text-muted-foreground text-xs border-r border-border">CA certified</td>
              {financial.map((fin, fi) => (
                <td key={fi} className="px-2 py-2 border-l border-border">
                  <select value={fin.caCertified}
                    onChange={(e) => {
                      const updated = [...financial];
                      updated[fi] = { ...updated[fi], caCertified: e.target.value };
                      setFinancial(updated);
                    }}
                    className="w-full px-2 py-1.5 border border-border rounded-field text-xs focus:outline-none focus:ring-1 focus:ring-primary bg-card">
                    <option value="">-</option>
                    <option>Yes</option>
                    <option>No</option>
                  </select>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );

  const renderTechnical = () => (
    <>
      <SectionHead letter="T" title="Technical capability" desc="For civil vendors - list key equipment on your rolls." accent={NAV} />

      {/* Equipment */}
      <SubHead title="Equipment list" />
      <div className="overflow-x-auto rounded-card border border-border mb-8">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr style={{ background: NAV }}>
              {["Equipment name", "Capacity", "Quantity", "Owned / Hired"].map((h) => (
                <th key={h} className="px-4 py-3 text-center text-primary-foreground font-medium text-xs">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {equipmentList.map((eq, idx) => (
              <tr key={idx} className={idx % 2 === 0 ? "bg-card" : "bg-muted/60"}>
                {([
                  ["name", "e.g. Excavator", "text"],
                  ["capacity", "e.g. 1.5 m┬│", "text"],
                  ["quantity", "e.g. 2", "text"],
                  ["ownedHired", "Owned / Hired", "text"],
                ] as [string, string, string][]).map(([key, ph]) => (
                  <td key={key} className="px-2 py-2 border-t border-border">
                    <input type="text" value={(eq as any)[key]} placeholder={ph}
                      onChange={(e) => {
                        const updated = [...equipmentList];
                        updated[idx] = { ...updated[idx], [key]: e.target.value };
                        setEquipmentList(updated);
                      }}
                      className="w-full px-2.5 py-1.5 border border-border rounded-field text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/90 bg-card placeholder:text-muted-foreground/70" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </>
  );

  const renderCompliance = () => (
    <>
      <SectionHead letter="F" title="Compliance & documents" desc="Upload each document. Status updates automatically on successful upload." />
      <div className="rounded-card border border-border overflow-hidden">
        {/* Header */}
        <div className="grid px-5 py-3 text-caption font-semibold text-primary-foreground uppercase tracking-widest"
          style={{ background: NAV, gridTemplateColumns: "1fr 180px 100px" }}>
          <span>Document</span>
          <span className="text-center">Upload</span>
          <span className="text-center">Status</span>
        </div>
        {allComplianceItems.map((item, idx) => {
          const uploaded = uploadedFiles[item];
          const uploadedName = getUploadedFileName(uploaded);
          const isUploading = !!uploadingFiles[item];
          const isAvailable = compliance[item];
          return (
            <div key={item}
              className={`grid items-center px-5 py-3.5 border-t border-border transition-colors hover:bg-muted/60 ${idx % 2 === 1 ? "bg-muted/40" : "bg-card"}`}
              style={{ gridTemplateColumns: "1fr 180px 100px" }}>
              <span className="text-sm text-foreground">{item}</span>

              <div className="flex justify-center">
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden"
                  ref={(el) => { fileInputRefs.current[item] = el; }}
                  onChange={(e) => handleFileChange(item, e)} />
                {uploaded ? (
                  <div className="flex flex-col items-center gap-1">
                    <button type="button" onClick={() => fileInputRefs.current[item]?.click()}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-caption font-semibold rounded-field border border-border text-muted-foreground bg-card hover:border-border transition-colors">
                      <RefreshCw className="w-3 h-3" /> Replace
                    </button>
                    <span className="text-caption text-muted-foreground/70 truncate max-w-[160px]" title={uploadedName || ""}>{uploadedName}</span>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileInputRefs.current[item]?.click()}
                    disabled={isUploading}
                    className="flex items-center gap-1.5 px-4 py-1.5 text-caption font-semibold rounded-field border transition-colors"
                    style={{ borderColor: NAV, color: NAV }}>
                    <Upload className="w-3 h-3" /> {isUploading ? "Uploading" : "Attach"}
                  </button>
                )}
              </div>

              <div className="flex justify-center">
                {isAvailable ? (
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" style={{ color: ACCENT }} />
                    <span className="text-xs font-bold" style={{ color: ACCENT }}>Yes</span>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground/70">No</span>
                )}
              </div>
            </div>
          );
        })}
        <div className="p-4 bg-muted/50 border-t border-border flex items-center gap-3">
          <input type="text" value={newDocumentName} onChange={e => setNewDocumentName(e.target.value)}
            className="px-3 py-1.5 border border-border rounded-field text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/90 max-w-sm" placeholder="Document Name (e.g. ISO 9001)" />
          <button type="button" onClick={() => {
            const name = newDocumentName.trim();
            if (name && !allComplianceItems.includes(name)) {
              setCustomComplianceItems(prev => [...prev, name]);
              setNewDocumentName("");
            }
          }}
            className="text-xs font-semibold px-3 py-1.5 rounded-field border flex items-center gap-1.5 bg-card transition-colors hover:bg-muted"
            style={{ borderColor: ACCENT, color: ACCENT }}>
            <Plus className="w-3 h-3" /> Add Document
          </button>
        </div>
      </div>
    </>
  );

  const renderEscalation = () => (
    <>
      <SectionHead letter="G" title="Business escalation matrix" desc="One SPOC per business function so procurement always has a clear communication path." />
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr style={{ background: NAV }}>
              {["Sr.", "Department", "Name", "Designation", "Email", "Mobile"].map((h, i) => (
                <th key={h} className="px-4 py-3 text-left text-primary-foreground font-medium text-xs whitespace-nowrap"
                  style={{ minWidth: i === 1 ? 180 : 150 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {escalationMatrix.map((row, index) => (
              <tr key={row.srNo} className={index % 2 === 0 ? "bg-card" : "bg-muted/60"}>
                <td className="px-4 py-2.5 border-r border-border font-bold text-xs" style={{ color: NAV }}>{row.srNo}</td>
                <td className="px-4 py-2.5 border-r border-border font-semibold text-xs text-foreground">{row.department}</td>
                {([
                  ["nameOfPerson", "Full name", "text"],
                  ["designation", "Role / title", "text"],
                  ["emailId", "email@co.com", "email"],
                  ["mobileNo", "+91 ...", "tel"],
                ] as [string, string, string][]).map(([key, ph, type]) => (
                  <td key={key} className="px-2 py-2 border-l border-border">
                    <input type={type} value={(row as any)[key]} placeholder={ph}
                      onChange={(e) => setEscalation(index, key, e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-border rounded-field text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/90 bg-card placeholder:text-muted-foreground/70" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-caption text-muted-foreground/70 mt-3">
        Include the owner / director name for the Owners row wherever possible.
      </p>
    </>
  );

  const renderNda = () => (
    <>
      <SectionHead letter="✓" title="Non-disclosure agreement" desc="Three quick steps to complete your NDA. Required before final submission." accent={ACCENT} />

      {/* Step 1 */}
      <div className="flex items-start gap-4 p-4 rounded-card border mb-3"
        style={{ borderColor: "rgba(13,199,75,0.3)", background: "rgba(13,199,75,0.04)" }}>
        <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-primary-foreground text-sm" style={{ background: ACCENT }}>
          <Check className="w-4 h-4" />
        </div>
        <div>
          <p className="text-caption font-semibold mb-1" style={{ color: ACCENT }}>Step 1 - Download the NDA</p>
          <p className="text-xs mb-3" style={{ color: ACCENT }}>Click below to download the NDA as a PDF document.</p>
          <button
            type="button"
            onClick={async () => {
              try {
                const html = buildNdaHtml();
                const pdfFile = await generatePdfFromHtml(html, "NDA.pdf");
                const url = URL.createObjectURL(pdfFile);
                const a = document.createElement("a");
                a.href = url;
                a.download = "NDA.pdf";
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              } catch (err) {
                console.error("NDA PDF generation failed:", err);
                alert("Failed to generate NDA PDF. Please try again.");
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field border border-border bg-card text-caption font-semibold text-muted-foreground hover:border-border transition-colors cursor-pointer">
            <Download className="w-3 h-3" /> Download NDA.pdf
          </button>
        </div>
      </div>

      {/* Step 2 */}
      <div className="flex items-start gap-4 p-4 rounded-card border border-warn/30 bg-warn-soft mb-3">
        <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 bg-warn text-primary-foreground text-caption font-semibold">2</div>
        <div>
          <p className="text-caption font-semibold text-warn mb-1">Step 2 - Print, sign &amp; scan</p>
          <p className="text-xs text-warn/80">Print the PDF · Sign on the signature page · Scan back to PDF or image.</p>
        </div>
      </div>

      {/* Step 3 */}
      <div className="flex flex-col p-4 rounded-card border border-border">
        <div className="flex items-start gap-4">
          <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 border border-border bg-muted text-caption font-semibold text-muted-foreground">3</div>
          <div>
            <p className="text-caption font-semibold text-foreground mb-0.5">Step 3 - Upload signed NDA</p>
            <p className="text-xs text-muted-foreground">Accepted: PDF, JPG, PNG · Max size: 10 MB</p>
          </div>
        </div>

        {/* Drop zone */}
        <div
          role="button" tabIndex={0}
          onClick={() => ndaFileInputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") ndaFileInputRef.current?.click(); }}
          onDragOver={(e) => { e.preventDefault(); setIsNdaDragActive(true); }}
          onDragLeave={() => setIsNdaDragActive(false)}
          onDrop={(e) => { e.preventDefault(); setIsNdaDragActive(false); handleNdaFileSelection(e.dataTransfer.files?.[0]); }}
          className={`mt-3 rounded-card border-2 border-dashed px-4 py-8 text-center cursor-pointer transition-colors ${
            isNdaDragActive ? "border-primary bg-primary/5" : "border-border bg-muted hover:border-primary/90/40"
          }`}>
          {ndaFile ? (
            <div className="flex items-center justify-center gap-2">
              <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              <span className="text-caption font-medium text-foreground truncate max-w-[60%]">{ndaFile.name}</span>
              <button type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNdaFile(null);
                  setNdaFileError("");
                  setUploadedFiles((p) => {
                    const next = { ...p };
                    delete next.NDA;
                    return next;
                  });
                  if (ndaFileInputRef.current) ndaFileInputRef.current.value = "";
                }}
                className="w-6 h-6 rounded-full border border-border bg-card flex items-center justify-center text-muted-foreground hover:border-crit/30 hover:text-crit transition-colors">
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <Upload className="w-6 h-6 text-muted-foreground/70" />
              <p className="text-caption text-muted-foreground">Drag &amp; drop your signed NDA here</p>
              <p className="text-caption text-muted-foreground/70">or click to browse files</p>
            </div>
          )}
        </div>
        <input ref={ndaFileInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden"
          onChange={(e) => handleNdaFileSelection(e.target.files?.[0])} />
        {ndaFileError && <p className="mt-2 text-xs font-medium text-crit">{ndaFileError}</p>}
      </div>
    </>
  );

  // ── Step content map ───────────────────────────────────────────────────────
  const stepContent: Record<string, () => React.ReactNode> = {
    company: renderCompanyProfile,
    bank: renderBankDetails,
    business: renderNatureOfBusiness,
    experience: renderExperience,
    financial: renderFinancial,
    technical: renderTechnical,
    compliance: renderCompliance,
    escalation: renderEscalation,
    nda: renderNda,
  };

  const activeStepId = steps[currentStep]?.id;

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex bg-muted">
      {/* ── Sidebar ── */}
      <aside className="w-56 flex-shrink-0 flex flex-col sticky top-0 h-screen" style={{ background: NAV }}>
        {/* Logo */}
        <div className="px-5 py-5 border-b border-card/10">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-card/15 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <p className="text-caption text-primary-foreground/60 font-semibold tracking-widest uppercase">Your Company Name</p>
              <p className="text-xs font-semibold text-primary-foreground">Vendor Onboarding</p>
            </div>
          </div>
        </div>

        {/* Steps */}
        <nav className="flex-1 py-4 overflow-y-auto">
          {steps.map((step, i) => {
            const isActive = i === currentStep;
            const isDone = i < currentStep;
            return (
              <button key={step.id} type="button" onClick={() => setCurrentStep(i)}
                className={`w-full flex items-center gap-3 px-5 py-2.5 text-left transition-colors relative ${
                  isActive ? "bg-card/12" : "hover:bg-card/6"
                }`}>
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-brand-2" />}
                {/* Dot */}
                <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all text-caption font-semibold ${
                  isActive
                    ? "bg-brand-2 text-primary-foreground"
                    : isDone
                    ? "bg-card/20 text-primary-foreground/80"
                    : "border border-card/25 text-primary-foreground/40"
                }`}>
                  {isDone ? <Check className="w-3 h-3" /> : step.letter}
                </div>
                <div>
                  <div className={`text-caption font-medium leading-tight ${
                    isActive ? "text-primary-foreground" : isDone ? "text-primary-foreground/70" : "text-primary-foreground/40"
                  }`}>{step.title}</div>
                  <div className="text-caption text-primary-foreground/30 mt-0.5">{step.sub}</div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-card/10 text-caption text-primary-foreground/30 leading-relaxed">
          Auto-saved every 60 s
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="flex-1 flex flex-col min-h-screen">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-card border-b border-border shadow-sm">
          <div className="px-8 py-3.5 flex items-center justify-between">
            <div className="text-sm text-muted-foreground">
              <span>Registration</span>
              <span className="mx-2 text-muted-foreground/70">›</span>
              <span className="font-medium text-foreground">{steps[currentStep]?.title}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground/70">
                Step {currentStep + 1} of {steps.length}
              </span>
              <button type="button" onClick={handleClose}
                className="text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-field border border-border hover:border-border transition-colors">
                Cancel
              </button>
            </div>
          </div>
          {/* Progress bar */}
          <div className="h-0.5 bg-muted">
            <div className="h-full transition-all duration-500" style={{ width: `${progressPct}%`, background: NAV }} />
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-8 py-10">
            {deadlineBanner && (
              <div
                className={`mb-4 flex items-start gap-3 rounded-card px-4 py-3 text-sm font-medium ${
                  deadlineBanner.type === "urgent"
                    ? "bg-crit-soft border border-crit/30 text-crit"
                    : deadlineBanner.type === "warning"
                    ? "bg-warn-soft border border-warn/30 text-warn"
                    : "bg-primary/5 border border-primary/20 text-primary"
                }`}
              >
                <span className="text-lg leading-none flex-shrink-0">
                  {deadlineBanner.type === "urgent" ? "ƒÜ¿" : deadlineBanner.type === "warning" ? "⚠️" : "ℹ️"}
                </span>
                <span>{deadlineBanner.text}</span>
              </div>
            )}
            {stepContent[activeStepId]?.()}
          </div>
        </main>

        {/* Footer */}
        <footer className="sticky bottom-0 bg-card border-t border-border shadow-[0_-1px_8px_rgba(0,0,0,0.06)]">
          <div className="max-w-4xl mx-auto px-8 py-4 flex items-center justify-between">
            <p className="text-xs text-muted-foreground/70 hidden md:block">
              All uploads must be PDF, JPG, or PNG · Max 10 MB
            </p>
            <div className="flex items-center gap-3 ml-auto">
              {currentStep > 0 && (
                <button type="button" onClick={() => setCurrentStep((s) => s - 1)}
                  className="px-5 py-2.5 border border-border rounded-field text-sm font-medium text-muted-foreground hover:border-border hover:text-foreground transition-colors">
                  ← Back
                </button>
              )}
              <button type="button" onClick={handleNext}
                className="px-7 py-2.5 rounded-field text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity shadow-sm"
                style={{ background: NAV }}>
                {isLastStep ? "Submit registration" : "Continue →"}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
