import { useRef, useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Plus, Trash2, Upload, CheckCircle2, RefreshCw, AlertCircle } from "lucide-react";
import { notify } from "./ui/notify";
import { vendorRegistrationApi } from "../services/apiClient";
import { uploadFile as uploadFileToR2 } from "../utils/supabaseStorage";
import { useFormNavigation } from "../hooks/useFormNavigation";
import { PaymentTermSelect } from "./PaymentTermSelect";

interface VendorRegistrationFormProps {
    onClose?: () => void;
    formToken?: string;
    vendorEmail?: string;
    vendorCompany?: string;
    requestId?: string;
}

const inputCls =
    "w-full rounded-field border border-border bg-card px-3.5 py-2.5 text-body text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/15";
const labelCls = "block text-caption font-bold text-muted-foreground mb-1.5 uppercase tracking-wide";
const sectionCls = "overflow-hidden rounded-card border border-border/80 bg-card shadow-[0_18px_45px_rgba(15,23,42,0.06)]";
const tableInputCls = "w-full rounded-md border border-border bg-card px-2.5 py-1.5 text-caption text-foreground shadow-sm focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/25";

const SectionHeader = ({ letter, title }: { letter: string; title: string }) => (
    <div className="mb-5 flex items-center justify-between gap-4 rounded-card border border-border bg-muted px-5 py-4">
        <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-field bg-primary text-caption font-bold text-primary-foreground shadow-sm">
                {letter}
            </span>
            <span className="text-body font-bold uppercase tracking-widest text-foreground">{title}</span>
        </div>
        <span className="hidden h-px flex-1 bg-secondary @md:block" />
    </div>
);

const complianceItems = [
    "PAN Copy",
    "GST Certificate",
    "Cancelled Cheque",
    "Incorporation Certificate",
    "MSME Certificate",
    "Audited Financials",
    "Work Orders Attached",
    "ISO Certification",
    "Labour License",
    "EPF & ESIC Registration",
    "Other Documents",
];

const logisticsModes = ["Air", "Sea", "Rail", "Road"];

export default function VendorRegistrationForm({ onClose, vendorEmail, vendorCompany, requestId }: VendorRegistrationFormProps) {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const urlInquiryId = searchParams.get("inquiryId") || requestId;
    const urlEmail = searchParams.get("email") || vendorEmail || "";
    const formStorageKey = `submitted_registration_${urlInquiryId || urlEmail || "default"}`;

    const latestFormRef = useRef<any>(null);
    const submittedRef = useRef(false);
    const [submitted, setSubmitted] = useState(() => {
        if (urlInquiryId || urlEmail) {
            return localStorage.getItem(formStorageKey) === "true";
        }
        return false;
    });
    
    const [adminRemarks, setAdminRemarks] = useState<string | null>(null);
    const [highlightedSections, setHighlightedSections] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    useFormNavigation(containerRef);

    const [activeSection, setActiveSection] = useState("A");

    useEffect(() => {
        const handleScroll = () => {
            const sections = ["A", "B", "C", "D", "E", "F", "G"];
            let current = activeSection;
            for (let i = sections.length - 1; i >= 0; i--) {
                const el = document.getElementById(`section-${sections[i]}`);
                if (el) {
                    const rect = el.getBoundingClientRect();
                    if (rect.top <= window.innerHeight / 2) {
                        current = sections[i];
                        break;
                    }
                }
            }
            if (current !== activeSection) setActiveSection(current);
        };
        window.addEventListener("scroll", handleScroll, true);
        return () => window.removeEventListener("scroll", handleScroll, true);
    }, [activeSection]);
    
    const scrollToSection = (id: string) => {
        const el = document.getElementById(`section-${id}`);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    };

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
        mobileCountryCode: "+91",
        mobile: "",
        landline: "",
        email: urlEmail || "",
        website: "",
        pan: "",
        vat: "",
        gstDetails: [{ state: "", gstin: "" }],
        cin: "",
        udyam: "",
        epf: "",
        esic: "",
    });

    // Country codes for mobile dropdown
    const countryCodes = [
        { code: "+91",  flag: "🇮🇳", label: "India" },
        { code: "+1",   flag: "🇺🇸", label: "USA / Canada" },
        { code: "+44",  flag: "🇬🇧", label: "UK" },
        { code: "+971", flag: "🇦🇪", label: "UAE" },
        { code: "+966", flag: "🇸🇦", label: "Saudi Arabia" },
        { code: "+65",  flag: "🇸🇬", label: "Singapore" },
        { code: "+60",  flag: "🇲🇾", label: "Malaysia" },
        { code: "+86",  flag: "🇨🇳", label: "China" },
        { code: "+49",  flag: "🇩🇪", label: "Germany" },
        { code: "+33",  flag: "🇫🇷", label: "France" },
        { code: "+39",  flag: "🇮🇹", label: "Italy" },
        { code: "+81",  flag: "🇯🇵", label: "Japan" },
        { code: "+82",  flag: "🇰🇷", label: "South Korea" },
        { code: "+61",  flag: "🇦🇺", label: "Australia" },
        { code: "+55",  flag: "🇧🇷", label: "Brazil" },
        { code: "+27",  flag: "🇿🇦", label: "South Africa" },
        { code: "+234", flag: "🇳🇬", label: "Nigeria" },
        { code: "+254", flag: "🇰🇪", label: "Kenya" },
        { code: "+7",   flag: "🇷🇺", label: "Russia" },
        { code: "+90",  flag: "🇹🇷", label: "Turkey" },
        { code: "+92",  flag: "🇵🇰", label: "Pakistan" },
        { code: "+880", flag: "🇧🇩", label: "Bangladesh" },
        { code: "+94",  flag: "🇱🇰", label: "Sri Lanka" },
        { code: "+977", flag: "🇳🇵", label: "Nepal" },
        { code: "+98",  flag: "🇮🇷", label: "Iran" },
        { code: "+962", flag: "🇯🇴", label: "Jordan" },
        { code: "+964", flag: "🇮🇶", label: "Iraq" },
        { code: "+20",  flag: "🇪🇬", label: "Egypt" },
        { code: "+212", flag: "🇲🇦", label: "Morocco" },
        { code: "+31",  flag: "🇳🇱", label: "Netherlands" },
        { code: "+34",  flag: "🇪🇸", label: "Spain" },
    ];

    // ── Section B ──────────────────────────────────────────────────────────────
    const [bankDetails, setBankDetails] = useState({
        bankName: "",
        branch: "",
        accountName: "",
        accountNumber: "",
        ifscCode: "",
        micrCode: "",
    });

    // ── Section C ──────────────────────────────────────────────────────────────
    const [serviceCapabilities, setServiceCapabilities] = useState({
        servicesOffered: "",
        logisticsModes: [] as string[],
        geographicCoverage: "",
        warehouseCapacity: "",
        paymentTerms: "",
        creditLimit: "",
        majorClients: "",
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
        const date = new Date();
        const currentYear = date.getFullYear();
        const startYear = (date.getMonth() < 3 ? currentYear - 1 : currentYear) - 1;
        return Array.from({ length: 4 }, (_, i) => {
            const yr = startYear - i;
            return `FY ${yr}-${(yr + 1).toString().slice(-2)}`;
        });
    }, []);
    const [financial, setFinancial] = useState(
        Array.from({ length: 4 }, () => ({ turnover: "", netProfit: "", caCertified: "", caProof: "" }))
    );
    const [uploadingFinancialProof, setUploadingFinancialProof] = useState<Record<number, boolean>>({});

    // ── Personnel ─────────────────────────────────────────────────────────────
    const [personnel, setPersonnel] = useState([
        { designation: "", qualification: "", experience: "" },
    ]);

    // ── Section G - Compliance with upload state ───────────────────────────────
    const [compliance, setCompliance] = useState<Record<string, boolean>>(
        Object.fromEntries(complianceItems.map((k) => [k, false]))
    );
    const [uploadedFiles, setUploadedFiles] = useState<Record<string, string | null>>(
        Object.fromEntries(complianceItems.map((k) => [k, null]))
    );
    const [uploadingFiles, setUploadingFiles] = useState<Record<string, boolean>>({});
    const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

    const handleFileChange = async (item: string, e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        
        try {
            setUploadingFiles((prev) => ({ ...prev, [item]: true }));
            const response = await uploadFileToR2(file, 'export_vendor_docs');
            setUploadedFiles((prev) => ({ ...prev, [item]: file.name }));
            setCompliance((prev) => ({ ...prev, [item]: { url: response.downloadURL, name: file.name } as any }));
            notify.success(`${item} attached successfully.`);
        } catch (error) {
            console.error("File upload failed:", error);
            notify.error(`Failed to upload ${item}.`);
        } finally {
            setUploadingFiles((prev) => ({ ...prev, [item]: false }));
            if (e.target) e.target.value = ''; // Reset input
        }
    };

    const triggerFileInput = (item: string) => {
        fileInputRefs.current[item]?.click();
    };

    const setCP = (k: string, v: any) => setCompanyProfile((p) => ({ ...p, [k]: v }));
    const setBank = (k: string, v: string) => setBankDetails((p) => ({ ...p, [k]: v }));
    const setSC = (k: string, v: string) => setServiceCapabilities((p) => ({ ...p, [k]: v }));
    const toggleLogisticsMode = (mode: string) => {
        setServiceCapabilities((prev) => ({
            ...prev,
            logisticsModes: prev.logisticsModes.includes(mode)
                ? prev.logisticsModes.filter((item) => item !== mode)
                : [...prev.logisticsModes, mode],
        }));
    };

    const handleClose = () => {
        if (onClose) {
            onClose();
            return;
        }
        navigate(-1);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        if (Object.values(uploadingFiles).some(Boolean)) {
            notify.error("Please wait for all files to finish uploading.");
            return;
        }
        const resolvedVendorEmail = vendorEmail || companyProfile.email;
        const payload = {
            companyProfile: { ...companyProfile, email: resolvedVendorEmail },
            bankDetails,
            serviceCapabilities,
            experience,
            financial,
            personnel,
            compliance,
            sourceInquiryId: requestId || null,
        };

        if (!resolvedVendorEmail) {
            alert("Vendor email is required to submit this registration.");
            return;
        }

        setSubmitting(true);
        try {
            await vendorRegistrationApi.submitRegistration(payload);
            submittedRef.current = true;
            localStorage.setItem(formStorageKey, "true");
            notify.success("Vendor registration submitted successfully.");
            setSubmitted(true);
        } catch (err: any) {
            console.error("❌ Submit error:", err);
            
            if (err.message && err.message.includes("Maximum revision limit")) {
                notify.error(err.message);
                setSubmitting(false);
                return;
            }

            // fallback to local storage
            const vendorRegistration = {
                submittedAt: new Date().toISOString(),
                status: "Draft",
                companyProfile,
                bankDetails,
                serviceCapabilities,
                experience,
                financial,
                personnel,
                compliance,
            };
            const existing = localStorage.getItem("vendorRegistrations");
            const registrations = existing ? JSON.parse(existing) : [];
            registrations.push(vendorRegistration);
            localStorage.setItem("vendorRegistrations", JSON.stringify(registrations));
            notify.error(`Could not submit to backend. Draft saved locally. ${err instanceof Error ? err.message : ""}`);
            return;
        } finally {
            setSubmitting(false);
        }

        onClose?.();
    };

    const buildDraftPayload = () => ({
        submittedAt: new Date().toISOString(),
        status: "Draft",
        rejectionReason: null,
        companyProfile,
        bankDetails,
        serviceCapabilities,
        experience,
        financial,
        personnel,
        compliance,
    });

    useEffect(() => {
        latestFormRef.current = buildDraftPayload();
    }, [companyProfile, bankDetails, serviceCapabilities, experience, financial, personnel, compliance]);

    useEffect(() => {
        if (!requestId) return;
        const saveDraft = async () => {
            if (submittedRef.current || !latestFormRef.current) return;
            try {
                localStorage.setItem(`vendorRegistrationDraft:${requestId}`, JSON.stringify(latestFormRef.current));
            } catch (error) {
                console.error("Auto-save failed:", error);
            }
        };

        saveDraft();
        const interval = setInterval(saveDraft, 60000);
        return () => clearInterval(interval);
    }, [requestId]);

    useEffect(() => {
        const fetchExisting = async () => {
            if (!urlEmail) return;
            try {
                const res: any = await vendorRegistrationApi.getSubmissionByEmail(urlEmail);
                if (res?.success && res.data) {
                    const data = res.data;
                    setAdminRemarks(data.remarks || null);
                    setHighlightedSections(data.highlightedSections || []);
                    if (data.companyProfile) setCompanyProfile(data.companyProfile);
                    if (data.bankDetails) setBankDetails(data.bankDetails);
                    if (data.serviceCapabilities) setServiceCapabilities(data.serviceCapabilities);
                    if (data.experience && Array.isArray(data.experience)) setExperience(data.experience);
                    if (data.financial && Array.isArray(data.financial)) setFinancial(data.financial);
                    if (data.personnel && Array.isArray(data.personnel)) setPersonnel(data.personnel);
                    if (data.compliance) {
                        setCompliance(data.compliance);
                        const files: Record<string, string | null> = {};
                        for (const key of Object.keys(data.compliance)) {
                            if (data.compliance[key]?.name) files[key] = data.compliance[key].name;
                        }
                        setUploadedFiles(prev => ({...prev, ...files}));
                    }
                }
            } catch (e) {
                console.log("No existing submission found or error fetching", e);
            }
        };
        fetchExisting();
    }, [urlEmail]);

    if (submitted) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-muted px-6 py-10">
                <div className="w-full max-w-2xl rounded-card border border-good/20 bg-card p-8 shadow-[0_20px_60px_rgba(15,23,42,0.10)]">
                    <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-good-soft text-good">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h2 className="text-section font-semibold text-foreground">A response is already submitted</h2>
                            <p className="mt-1 text-body text-muted-foreground">Thank you. Your export vendor onboarding details have been saved successfully.</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div ref={containerRef} className="flex min-h-screen flex-col bg-muted text-foreground">
            {/* ── Top Navigation Bar ── */}
            <header className="sticky top-0 z-40 border-b border-card/10 bg-primary shadow-raised">
                <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4">
                    <div className="flex items-center gap-3">
                        <span style={{ fontFamily: "Squada One, sans-serif", fontSize: "1.5rem", color: "inherit" }}>global-erp</span>
                        <h1 className="text-body font-bold tracking-wide text-primary-foreground">Vendor Onboarding Portal</h1>
                    </div>
                    <div className="hidden @lg:flex items-center gap-2 text-caption text-primary-foreground/70">
                        <span className="rounded-full border border-card/15 bg-card/10 px-3 py-1.5 font-semibold">Vendor Registration Form</span>
                        <span className="text-primary-foreground/50">·</span>
                        <span>Export Module</span>
                    </div>
                </div>
                {/* Section progress strip */}
                <div className="border-t border-card/10 bg-primary">
                    <div className="max-w-[1400px] mx-auto px-6 py-2 flex gap-1 overflow-x-auto scrollbar-none">
                        {[
                            "A · Company Profile",
                            "B · Bank Details",
                            "C · Service Capabilities",
                            "D · Experience",
                            "E · Financials",
                            "F · Key Personnel",
                            "G · Compliance",
                        ].map((s) => {
                            const sectionId = s.charAt(0);
                            const isActive = activeSection === sectionId;
                            return (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => scrollToSection(sectionId)}
                                    className={`flex-shrink-0 rounded-full border px-3 py-1 text-caption font-semibold tracking-wide transition-colors ${
                                        isActive 
                                            ? "border-good bg-brand-2 text-primary-foreground shadow-sm" 
                                            : "border-card/10 bg-card/5 text-primary-foreground/70 hover:bg-card/10"
                                    }`}
                                >
                                    {s}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </header>

            {/* ── Form Body ── */}
            <main className="flex-1 w-full">
                <form id="vendor-registration-form" onSubmit={handleSubmit} className="mx-auto max-w-[1120px] space-y-8 px-6 py-8">
                    
                    {adminRemarks && (
                        <div className="rounded-card border border-warn/40 bg-warn-soft p-4 shadow-sm mb-6 flex items-start gap-3">
                            <AlertCircle className="w-6 h-6 text-warn flex-shrink-0 mt-0.5" />
                            <div>
                                <h3 className="font-bold text-warn text-body mb-1">Revision Requested</h3>
                                <p className="text-body text-warn">{adminRemarks}</p>
                            </div>
                        </div>
                    )}

                    {/* ══════ A - COMPANY PROFILE ══════ */}
                    <section id="section-A" className={`${sectionCls} ${highlightedSections.includes("A") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-0">
                            <SectionHeader letter="A" title="Company Profile" />
                        </div>
                        <div className="px-6 pb-6 grid grid-cols-1 @lg:grid-cols-2 gap-5">
                            {[
                                { label: "Legal Name (as per PAN)", key: "legalName", type: "text" },
                                { label: "Trade Name", key: "tradeName", type: "text" },
                                { label: "Type of Organization", key: "orgType", type: "text" },
                                { label: "Year of Establishment", key: "yearEstablished", type: "text" },
                                { label: "Contact Person", key: "contactPerson", type: "text" },
                                { label: "Designation", key: "designation", type: "text" },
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

                            {/* Mobile Number with Country Code dropdown */}
                            <div>
                                <label className={labelCls}>Mobile Number</label>
                                <div className="flex gap-2">
                                    <select
                                        value={companyProfile.mobileCountryCode}
                                        onChange={(e) => setCP("mobileCountryCode", e.target.value)}
                                        className="rounded-field border border-border bg-card px-2 py-2.5 text-body text-foreground shadow-sm focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/15 min-w-[110px]"
                                    >
                                        {countryCodes.map(({ code, flag, label }) => (
                                            <option key={code} value={code}>{flag} {code} ({label})</option>
                                        ))}
                                    </select>
                                    <input
                                        type="tel"
                                        value={companyProfile.mobile}
                                        onChange={(e) => setCP("mobile", e.target.value)}
                                        className={`${inputCls} flex-1`}
                                        placeholder="Enter mobile number"
                                    />
                                </div>
                            </div>

                            {/* Landline Number */}
                            <div>
                                <label className={labelCls}>Landline No</label>
                                <input
                                    type="tel"
                                    value={companyProfile.landline}
                                    onChange={(e) => setCP("landline", e.target.value)}
                                    className={inputCls}
                                    placeholder="e.g. 022-12345678"
                                />
                            </div>

                            {[
                                { label: "Email ID", key: "email", type: "email" },
                                { label: "Website", key: "website", type: "text" },
                                { label: "PAN Number", key: "pan", type: "text" },
                                { label: "VAT No (If Applicable)", key: "vat", type: "text" },
                                { label: "CIN (if applicable)", key: "cin", type: "text" },
                                { label: "Udyam (MSME) No (If Applicable)", key: "udyam", type: "text" },
                                { label: "EPF Registration No (If Applicable)", key: "epf", type: "text" },
                                { label: "ESIC Registration No (If Applicable)", key: "esic", type: "text" },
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
                            <div className="@lg:col-span-2">
                                <label className={labelCls}>Registered Address</label>
                                <textarea
                                    rows={2}
                                    value={companyProfile.registeredAddress}
                                    onChange={(e) => setCP("registeredAddress", e.target.value)}
                                    className={`${inputCls} resize-none`}
                                    placeholder="Enter registered address"
                                />
                            </div>
                            <div className="@lg:col-span-2">
                                <label className={labelCls}>Corporate Address</label>
                                <textarea
                                    rows={2}
                                    value={companyProfile.corporateAddress}
                                    onChange={(e) => setCP("corporateAddress", e.target.value)}
                                    className={`${inputCls} resize-none`}
                                    placeholder="Enter corporate address"
                                />
                            </div>
                            <div className="@lg:col-span-2 border-t border-border pt-5 mt-2">
                                <div className="flex items-center justify-between mb-3">
                                    <label className={labelCls} style={{ marginBottom: 0 }}>GST Details (State-wise)</label>
                                    <button type="button" onClick={() => setCP("gstDetails", [...(companyProfile.gstDetails || []), { state: "", gstin: "" }])} className="flex items-center gap-1.5 rounded-field bg-brand-2 px-3 py-1.5 text-caption font-bold text-primary-foreground shadow-sm transition-colors hover:bg-brand-2/90">
                                        <Plus className="w-3.5 h-3.5" /> Add GSTIN
                                    </button>
                                </div>
                                <div className="space-y-3">
                                    {(companyProfile.gstDetails || [{ state: "", gstin: "" }]).map((gst: any, idx: number) => (
                                        <div key={idx} className="relative grid grid-cols-1 @lg:grid-cols-2 gap-4 rounded-card border border-border bg-muted p-4">
                                            {(companyProfile.gstDetails?.length > 1) && (
                                                <button type="button" onClick={() => { const newGst = [...companyProfile.gstDetails]; newGst.splice(idx, 1); setCP("gstDetails", newGst); }} className="absolute right-2 top-2 text-crit hover:text-crit bg-card p-1 rounded-md shadow-sm border border-border">
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            <div>
                                                <label className={labelCls}>State</label>
                                                <input type="text" value={gst.state} onChange={(e) => { const newGst = [...companyProfile.gstDetails]; newGst[idx].state = e.target.value; setCP("gstDetails", newGst); }} className={inputCls} placeholder="e.g. Maharashtra" />
                                            </div>
                                            <div>
                                                <label className={labelCls}>GSTIN</label>
                                                <input type="text" value={gst.gstin} onChange={(e) => { const newGst = [...companyProfile.gstDetails]; newGst[idx].gstin = e.target.value; setCP("gstDetails", newGst); }} className={inputCls} placeholder="Enter GSTIN" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* ══════ B - BANK DETAILS ══════ */}
                    <section id="section-B" className={`${sectionCls} ${highlightedSections.includes("B") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-0">
                            <SectionHeader letter="B" title="Bank Details" />
                        </div>
                        <div className="px-6 pb-6 grid grid-cols-1 @lg:grid-cols-2 gap-5">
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
                        </div>
                    </section>

                    {/* ══════ C - SERVICE CAPABILITIES ══════ */}
                    <section id="section-C" className={`${sectionCls} ${highlightedSections.includes("C") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-0">
                            <SectionHeader letter="C" title="Service Capabilities" />
                        </div>
                        <div className="px-6 pb-6 grid grid-cols-1 @lg:grid-cols-2 gap-5">
                            <div className="@lg:col-span-2">
                                <label className={labelCls}>Mode of Export / Logistics</label>
                                <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4">
                                    {logisticsModes.map((mode) => (
                                        <label key={mode} className="flex items-center gap-2 rounded-field border border-border bg-muted px-3 py-2.5 text-body font-semibold text-foreground transition-colors hover:border-primary/30 hover:bg-card">
                                            <input
                                                type="checkbox"
                                                checked={serviceCapabilities.logisticsModes.includes(mode)}
                                                onChange={() => toggleLogisticsMode(mode)}
                                                className="h-4 w-4 accent-primary"
                                            />
                                            {mode}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            {[
                                { label: "Services Offered", key: "servicesOffered" },
                                { label: "Country Serve (Ports/Cities)", key: "geographicCoverage" },
                                { label: "Warehouse Capacity (sq.ft.)", key: "warehouseCapacity" },
                                { label: "Credit Limit Offered (INR)", key: "creditLimit" },
                                { label: "Major Clients / References", key: "majorClients" },
                            ].map(({ label, key }) => (
                                <div key={key}>
                                    <label className={labelCls}>{label}</label>
                                    <input
                                        type="text"
                                        value={(serviceCapabilities as any)[key]}
                                        onChange={(e) => setSC(key, e.target.value)}
                                        className={inputCls}
                                        placeholder={`Enter ${label.toLowerCase()}`}
                                    />
                                </div>
                            ))}
                            {/* Payment Terms - searchable dropdown (same as inquiry forms) */}
                            <div>
                                <label className={labelCls}>Payment Terms Offered</label>
                                <PaymentTermSelect
                                    value={serviceCapabilities.paymentTerms || ""}
                                    onChange={(v) => setSC("paymentTerms", v)}
                                />
                            </div>
                        </div>
                    </section>

                    {/* ══════ D - EXPERIENCE DETAILS ══════ */}
                    <section id="section-D" className={`${sectionCls} ${highlightedSections.includes("D") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="D" title="Experience Details (if you have any experience in project)" />
                        </div>
                        <div className="px-6 pb-6 overflow-x-auto">
                            <table className="w-full overflow-hidden rounded-card border border-border text-body">
                                <thead>
                                    <tr className="bg-primary [&_th]:bg-primary [&_th]:normal-case [&_th]:tracking-normal">
                                        <th className="px-4 py-3 text-left text-primary-foreground font-semibold text-caption whitespace-nowrap" style={{ minWidth: "170px" }}>Field</th>
                                        {["Client 1", "Client 2", "Client 3", "Client 4"].map((c) => (
                                            <th key={c} className="px-4 py-3 text-center text-primary-foreground font-semibold text-caption whitespace-nowrap" style={{ minWidth: "170px" }}>{c}</th>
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
                                        <tr key={key} className={rowIdx % 2 === 0 ? "bg-card" : "bg-muted"}>
                                            <td className="border border-border px-4 py-2.5 text-caption font-bold text-foreground">{label}</td>
                                            {experience.map((exp, ci) => (
                                                <td key={ci} className="border border-border px-2 py-2">
                                                    <input
                                                        type={type}
                                                        value={(exp as any)[key]}
                                                        onChange={(e) => {
                                                            const updated = [...experience];
                                                            updated[ci] = { ...updated[ci], [key]: e.target.value };
                                                            setExperience(updated);
                                                        }}
                                                        className={tableInputCls}
                                                        placeholder="-"
                                                    />
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* ══════ E - FINANCIAL DETAILS ══════ */}
                    <section id="section-E" className={`${sectionCls} ${highlightedSections.includes("E") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="E" title="Financial Details" />
                        </div>
                        <div className="px-6 pb-6 overflow-x-auto">
                            <table className="w-full overflow-hidden rounded-card border border-border text-body">
                                <thead>
                                    <tr className="bg-primary [&_th]:bg-primary [&_th]:normal-case [&_th]:tracking-normal">
                                        <th className="px-4 py-3 text-left text-primary-foreground font-semibold text-caption" style={{ minWidth: "200px" }}>Field</th>
                                        {financialYears.map((fy) => (
                                            <th key={fy} className="px-4 py-3 text-center text-primary-foreground font-semibold whitespace-nowrap text-caption" style={{ minWidth: "150px" }}>{fy}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {[
                                        { label: "Annual Turnover (INR)", key: "turnover", type: "number" },
                                        { label: "Net Profit (INR)", key: "netProfit", type: "number" },
                                    ].map(({ label, key, type }, rowIdx) => (
                                        <tr key={key} className={rowIdx % 2 === 0 ? "bg-card" : "bg-muted"}>
                                            <td className="border border-border px-4 py-2.5 text-caption font-bold text-foreground">{label}</td>
                                            {financial.map((fin, fi) => (
                                                <td key={fi} className="border border-border px-2 py-2">
                                                    <input
                                                        type={type}
                                                        value={(fin as any)[key]}
                                                        onChange={(e) => {
                                                            const updated = [...financial];
                                                            updated[fi] = { ...updated[fi], [key]: e.target.value };
                                                            setFinancial(updated);
                                                        }}
                                                        className={tableInputCls}
                                                        placeholder="0"
                                                    />
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                    <tr className="bg-card">
                                        <td className="border border-border px-4 py-2.5 text-caption font-bold text-foreground align-top">CA Certified</td>
                                        {financial.map((fin, fi) => (
                                            <td key={fi} className="border border-border px-2 py-2 align-top">
                                                <select
                                                    value={fin.caCertified}
                                                    onChange={(e) => {
                                                        const updated = [...financial];
                                                        updated[fi] = { ...updated[fi], caCertified: e.target.value };
                                                        setFinancial(updated);
                                                    }}
                                                    className={tableInputCls}
                                                >
                                                    <option value="">-</option>
                                                    <option value="Yes">Yes</option>
                                                    <option value="No">No</option>
                                                </select>
                                                {fin.caCertified === "Yes" && (
                                                    <div className="mt-2 text-caption">
                                                        {fin.caProof ? (
                                                            <div className="flex items-center justify-between bg-good-soft text-good px-2 py-1 rounded border border-good/20">
                                                                <span className="truncate max-w-[80px]" title={fin.caProof as string}>{fin.caProof}</span>
                                                                <button type="button" onClick={() => { const u = [...financial]; u[fi].caProof = ""; setFinancial(u); }} className="text-crit hover:text-crit"><Trash2 className="w-3 h-3" /></button>
                                                            </div>
                                                        ) : (
                                                            <div>
                                                                <label className="flex items-center justify-center gap-1 w-full bg-primary/5 text-primary px-2 py-1 rounded border border-primary/15 cursor-pointer hover:bg-primary/10 transition-colors">
                                                                    {uploadingFinancialProof[fi] ? "Uploading..." : <><Upload className="w-3 h-3"/> Upload Proof</>}
                                                                    <input 
                                                                        type="file" 
                                                                        className="hidden" 
                                                                        disabled={uploadingFinancialProof[fi]}
                                                                        onChange={async (e) => {
                                                                            const file = e.target.files?.[0];
                                                                            if (!file) return;
                                                                            setUploadingFinancialProof(prev => ({...prev, [fi]: true}));
                                                                            try {
                                                                                await uploadFileToR2(file, 'export_vendor_docs');
                                                                                const updated = [...financial];
                                                                                updated[fi] = { ...updated[fi], caProof: file.name };
                                                                                setFinancial(updated);
                                                                                notify.success(`Proof uploaded for ${financialYears[fi]}`);
                                                                            } catch(err) {
                                                                                notify.error(`Failed to upload proof`);
                                                                            } finally {
                                                                                setUploadingFinancialProof(prev => ({...prev, [fi]: false}));
                                                                            }
                                                                        }} 
                                                                    />
                                                                </label>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* ══════ F - KEY PERSONNEL ══════ */}
                    <section id="section-F" className={`${sectionCls} ${highlightedSections.includes("F") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="F" title="Key Personnel" />
                        </div>
                        <div className="px-6 pb-6">
                            <div className="space-y-3">
                                {personnel.map((p, idx) => (
                                    <div
                                        key={idx}
                                        className="relative grid grid-cols-1 gap-3 rounded-card border border-border bg-muted p-4 shadow-sm @lg:grid-cols-4"
                                    >
                                        {personnel.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => setPersonnel(personnel.filter((_, i) => i !== idx))}
                                                className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-field text-crit transition-colors hover:bg-crit-soft"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {[
                                            { label: "Designation", key: "designation" },
                                            { label: "Qualification", key: "qualification" },
                                            { label: "Years of Experience", key: "experience" },
                                        ].map(({ label, key }) => (
                                            <div key={key}>
                                                <label className={labelCls}>
                                                    {label}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={(p as any)[key]}
                                                    onChange={(e) => {
                                                        const updated = [...personnel];
                                                        updated[idx] = { ...updated[idx], [key]: e.target.value };
                                                        setPersonnel(updated);
                                                    }}
                                                    className={tableInputCls}
                                                    placeholder={label}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={() =>
                                        setPersonnel([
                                            ...personnel,
                                            { designation: "", qualification: "", experience: "" },
                                        ])
                                    }
                                    className="flex items-center gap-1.5 rounded-field bg-brand-2 px-4 py-2 text-caption font-bold text-primary-foreground shadow-sm transition-colors hover:bg-brand-2/90"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Add Personnel
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* ══════ G - COMPLIANCE & DECLARATION ══════ */}
                    <section id="section-G" className={`${sectionCls} ${highlightedSections.includes("G") ? "ring-2 ring-warn border-warn" : ""}`} style={{ scrollMarginTop: '180px' }}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="G" title="Compliance & Declaration" />
                            <p className="text-caption text-muted-foreground -mt-2 mb-4">
                                Upload each compliance document. The document status will automatically update upon successful upload.
                            </p>
                        </div>
                        <div className="px-6 pb-6">
                            <div className="overflow-hidden rounded-card border border-border shadow-sm">
                                {/* Table header */}
                                <div
                                    className="grid bg-primary px-4 py-3 text-caption font-bold uppercase tracking-widest text-primary-foreground"
                                    style={{ gridTemplateColumns: "1fr 200px 120px" }}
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
                                            className={`grid items-center border-t border-border px-4 py-3.5 ${idx % 2 === 0 ? "bg-card" : "bg-muted"}`}
                                            style={{ gridTemplateColumns: "1fr 200px 120px" }}
                                        >
                                            {/* Item name */}
                                            <span className="text-body font-semibold text-foreground">{item}</span>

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
                                                            disabled={uploadingFiles[item]}
                                                            className="flex items-center gap-1.5 rounded-field border border-border bg-card px-3 py-1.5 text-caption font-bold text-muted-foreground transition-colors hover:border-border disabled:opacity-50"
                                                        >
                                                            {uploadingFiles[item] ? (
                                                                <RefreshCw className="w-3 h-3 animate-spin" />
                                                            ) : (
                                                                <RefreshCw className="w-3 h-3" />
                                                            )}
                                                            {uploadingFiles[item] ? "Uploading..." : "Replace File"}
                                                        </button>
                                                        <span className="text-caption text-muted-foreground/70 truncate max-w-[160px]" title={uploaded}>
                                                            {uploaded}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => triggerFileInput(item)}
                                                        disabled={uploadingFiles[item]}
                                                        className="flex items-center gap-1.5 rounded-field border border-primary bg-card px-4 py-1.5 text-caption font-bold text-primary transition-colors hover:bg-primary/90 hover:text-primary-foreground disabled:opacity-50"
                                                    >
                                                        {uploadingFiles[item] ? (
                                                            <RefreshCw className="w-3 h-3 animate-spin" />
                                                        ) : (
                                                            <Upload className="w-3 h-3" />
                                                        )}
                                                        {uploadingFiles[item] ? "Uploading..." : "Attach"}
                                                    </button>
                                                )}
                                            </div>

                                            {/* Available status */}
                                            <div className="flex justify-center">
                                                {isAvailable ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <CheckCircle2 className="w-4 h-4 text-brand-2" />
                                                        <span className="text-caption font-bold text-brand-2">Yes</span>
                                                    </div>
                                                ) : (
                                                    <span className="text-caption font-medium text-muted-foreground/70">No</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>

                    {/* Spacer for sticky footer */}
                    <div className="h-4" />
                </form>
            </main>

            {/* ── Sticky Bottom Action Bar ── */}
            <footer className="sticky bottom-0 z-40 border-t border-border bg-card/95 shadow-[0_-12px_35px_rgba(15,23,42,0.10)] backdrop-blur">
                <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-6 py-4">
                    <p className="hidden text-caption font-medium text-muted-foreground @lg:block">
                        All fields marked <span className="text-crit font-semibold">*</span> are mandatory. Uploaded documents must be in PDF, JPG, or PNG format.
                    </p>
                    <div className="flex items-center gap-3 ml-auto">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="rounded-field border border-border px-6 py-2.5 text-body font-bold text-muted-foreground transition-colors hover:border-primary/90 hover:text-primary/90"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="vendor-registration-form"
                            disabled={submitting || Object.values(uploadingFiles).some(Boolean) || Object.values(uploadingFinancialProof).some(Boolean)}
                            className="rounded-field bg-primary px-8 py-2.5 text-body font-bold text-primary-foreground shadow-action transition-[background-color,box-shadow] hover:bg-primary/90 hover:shadow-action-hover disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {submitting ? "Submitting..." : "Submit Registration"}
                        </button>
                    </div>
                </div>
            </footer>
        </div>
    );
}
