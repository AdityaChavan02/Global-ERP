import { useRef, useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Plus, Trash2, Upload, CheckCircle2, RefreshCw, Building2 } from "lucide-react";
import { notify } from "./ui/notify";
import { vendorRegistrationApi } from "../services/apiClient";
import { uploadFileToFirebase } from "../utils/firebaseStorage";
import { useFormNavigation } from "../hooks/useFormNavigation";

interface VendorRegistrationFormProps {
    onClose?: () => void;
    formToken?: string;
    vendorEmail?: string;
    vendorCompany?: string;
    requestId?: string;
}

const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/15";
const labelCls = "block text-[11px] font-bold text-slate-500 mb-1.5 uppercase tracking-wide";
const sectionCls = "overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.06)]";
const tableInputCls = "w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 shadow-sm focus:border-[#010073] focus:outline-none focus:ring-1 focus:ring-[#010073]/25";

const SectionHeader = ({ letter, title }: { letter: string; title: string }) => (
    <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
        <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-[#010073] text-xs font-bold text-white shadow-sm">
                {letter}
            </span>
            <span className="text-sm font-bold uppercase tracking-widest text-slate-800">{title}</span>
        </div>
        <span className="hidden h-px flex-1 bg-slate-200 sm:block" />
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

const logisticsModes = ["Air", "Sea", "Rail", "Road"];

export default function VendorRegistrationForm({ onClose, vendorEmail, vendorCompany, requestId }: VendorRegistrationFormProps) {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const urlInquiryId = searchParams.get("inquiryId") || requestId;
    const formStorageKey = `submitted_registration_${urlInquiryId || vendorEmail || "default"}`;

    const latestFormRef = useRef<any>(null);
    const submittedRef = useRef(false);
    const [submitted, setSubmitted] = useState(() => {
        if (urlInquiryId || vendorEmail) {
            return localStorage.getItem(formStorageKey) === "true";
        }
        return false;
    });
    const [submitting, setSubmitting] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    useFormNavigation(containerRef);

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
    const [serviceCapabilities, setServiceCapabilities] = useState({
        servicesOffered: "",
        logisticsModes: [] as string[],
        geographicCoverage: "",
        warehouseCapacity: "",
        fleetDetails: "",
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
    const financialYears = ["FY 2025-26", "FY 2024-25", "FY 2023-24", "FY 2022-23"];
    const [financial, setFinancial] = useState(
        Array.from({ length: 4 }, () => ({ turnover: "", netProfit: "", caCertified: "" }))
    );

    // ── Personnel ─────────────────────────────────────────────────────────────
    const [personnel, setPersonnel] = useState([
        { designation: "", qualification: "", experience: "", certification: "" },
    ]);

    // ── Section G — Compliance with upload state ───────────────────────────────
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
            const response = await uploadFileToFirebase(file, 'export_vendor_docs');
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

    const setCP = (k: string, v: string) => setCompanyProfile((p) => ({ ...p, [k]: v }));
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
        } catch (err) {
            console.error("❌ Submit error:", err);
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

    if (submitted) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10">
                <div className="w-full max-w-2xl rounded-2xl border border-emerald-100 bg-white p-8 shadow-[0_20px_60px_rgba(15,23,42,0.10)]">
                    <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h2 className="text-xl font-semibold text-gray-900">A response is already submitted</h2>
                            <p className="mt-1 text-sm text-gray-600">Thank you. Your export vendor onboarding details have been saved successfully.</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div ref={containerRef} className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
            {/* ── Top Navigation Bar ── */}
            <header className="sticky top-0 z-40 border-b border-white/10 bg-[#010073] shadow-[0_10px_35px_rgba(1,0,115,0.18)]">
                <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-inner">
                            <Building2 className="w-4.5 h-4.5 text-white" />
                        </div>
                        <div>
                            <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-200">
                                [Company Name]
                            </p>
                            <h1 className="text-base font-bold tracking-wide text-white">Vendor Onboarding Portal</h1>
                        </div>
                    </div>
                    <div className="hidden md:flex items-center gap-2 text-xs text-blue-200">
                        <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 font-semibold">Vendor Registration Form</span>
                        <span className="text-blue-400">·</span>
                        <span>Export Module</span>
                    </div>
                </div>
                {/* Section progress strip */}
                <div className="border-t border-white/10 bg-[#010060]">
                    <div className="max-w-[1400px] mx-auto px-6 py-2 flex gap-1 overflow-x-auto scrollbar-none">
                        {[
                            "A · Company Profile",
                            "B · Bank Details",
                            "C · Service Capabilities",
                            "D · Experience",
                            "E · Financials",
                            "F · Key Personnel",
                            "G · Compliance",
                        ].map((s) => (
                            <span
                                key={s}
                                className="flex-shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-semibold tracking-wide text-blue-200"
                            >
                                {s}
                            </span>
                        ))}
                    </div>
                </div>
            </header>

            {/* ── Form Body ── */}
            <main className="flex-1 w-full">
                <form id="vendor-registration-form" onSubmit={handleSubmit} className="mx-auto max-w-[1120px] space-y-8 px-6 py-8">
                    {/* ══════ A — COMPANY PROFILE ══════ */}
                    <section className={sectionCls}>
                        <div className="p-6 pb-0">
                            <SectionHeader letter="A" title="Company Profile" />
                        </div>
                        <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 gap-5">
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
                            <div className="md:col-span-2">
                                <label className={labelCls}>Registered Address</label>
                                <textarea
                                    rows={2}
                                    value={companyProfile.registeredAddress}
                                    onChange={(e) => setCP("registeredAddress", e.target.value)}
                                    className={`${inputCls} resize-none`}
                                    placeholder="Enter registered address"
                                />
                            </div>
                            <div className="md:col-span-2">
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
                    <section className={sectionCls}>
                        <div className="p-6 pb-0">
                            <SectionHeader letter="B" title="Bank Details" />
                        </div>
                        <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 gap-5">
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

                    {/* ══════ C — SERVICE CAPABILITIES ══════ */}
                    <section className={sectionCls}>
                        <div className="p-6 pb-0">
                            <SectionHeader letter="C" title="Service Capabilities" />
                        </div>
                        <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div className="md:col-span-2">
                                <label className={labelCls}>Mode of Export / Logistics</label>
                                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                                    {logisticsModes.map((mode) => (
                                        <label key={mode} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-[#010073]/30 hover:bg-white">
                                            <input
                                                type="checkbox"
                                                checked={serviceCapabilities.logisticsModes.includes(mode)}
                                                onChange={() => toggleLogisticsMode(mode)}
                                                className="h-4 w-4 accent-[#010073]"
                                            />
                                            {mode}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            {[
                                { label: "Services Offered", key: "servicesOffered" },
                                { label: "Geographic Coverage (Ports/Cities)", key: "geographicCoverage" },
                                { label: "Warehouse Capacity (sq.ft.)", key: "warehouseCapacity" },
                                { label: "Fleet / Equipment Details", key: "fleetDetails" },
                                { label: "Payment Terms Offered", key: "paymentTerms" },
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
                        </div>
                    </section>

                    {/* ══════ D — EXPERIENCE DETAILS ══════ */}
                    <section className={sectionCls}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="D" title="Experience Details" />
                        </div>
                        <div className="px-6 pb-6 overflow-x-auto">
                            <table className="w-full overflow-hidden rounded-xl border border-slate-200 text-sm">
                                <thead>
                                    <tr className="bg-[#010073]">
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
                                        <tr key={key} className={rowIdx % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                                            <td className="border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700">{label}</td>
                                            {experience.map((exp, ci) => (
                                                <td key={ci} className="border border-slate-200 px-2 py-2">
                                                    <input
                                                        type={type}
                                                        value={(exp as any)[key]}
                                                        onChange={(e) => {
                                                            const updated = [...experience];
                                                            updated[ci] = { ...updated[ci], [key]: e.target.value };
                                                            setExperience(updated);
                                                        }}
                                                        className={tableInputCls}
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
                    <section className={sectionCls}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="E" title="Financial Details" />
                        </div>
                        <div className="px-6 pb-6 overflow-x-auto">
                            <table className="w-full overflow-hidden rounded-xl border border-slate-200 text-sm">
                                <thead>
                                    <tr className="bg-[#010073]">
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
                                        <tr key={key} className={rowIdx % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                                            <td className="border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700">{label}</td>
                                            {financial.map((fin, fi) => (
                                                <td key={fi} className="border border-slate-200 px-2 py-2">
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
                                    <tr className="bg-white">
                                        <td className="border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700">CA Certified</td>
                                        {financial.map((fin, fi) => (
                                            <td key={fi} className="border border-slate-200 px-2 py-2">
                                                <select
                                                    value={fin.caCertified}
                                                    onChange={(e) => {
                                                        const updated = [...financial];
                                                        updated[fi] = { ...updated[fi], caCertified: e.target.value };
                                                        setFinancial(updated);
                                                    }}
                                                    className={tableInputCls}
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

                    {/* ══════ F — KEY PERSONNEL ══════ */}
                    <section className={sectionCls}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="F" title="Key Personnel" />
                        </div>
                        <div className="px-6 pb-6">
                            <div className="space-y-3">
                                {personnel.map((p, idx) => (
                                    <div
                                        key={idx}
                                        className="relative grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm md:grid-cols-4"
                                    >
                                        {personnel.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => setPersonnel(personnel.filter((_, i) => i !== idx))}
                                                className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-50"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {[
                                            { label: "Designation", key: "designation" },
                                            { label: "Qualification", key: "qualification" },
                                            { label: "Years of Experience", key: "experience" },
                                            { label: "Certification", key: "certification" },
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
                                            { designation: "", qualification: "", experience: "", certification: "" },
                                        ])
                                    }
                                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Add Personnel
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* ══════ G — COMPLIANCE & DECLARATION ══════ */}
                    <section className={sectionCls}>
                        <div className="p-6 pb-4">
                            <SectionHeader letter="G" title="Compliance & Declaration" />
                            <p className="text-xs text-gray-500 -mt-2 mb-4">
                                Upload each compliance document. The document status will automatically update upon successful upload.
                            </p>
                        </div>
                        <div className="px-6 pb-6">
                            <div className="overflow-hidden rounded-xl border border-slate-200 shadow-sm">
                                {/* Table header */}
                                <div
                                    className="grid bg-[#010073] px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-white"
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
                                            className={`grid items-center border-t border-slate-100 px-4 py-3.5 ${idx % 2 === 0 ? "bg-white" : "bg-slate-50"}`}
                                            style={{ gridTemplateColumns: "1fr 200px 120px" }}
                                        >
                                            {/* Item name */}
                                            <span className="text-sm font-semibold text-slate-800">{item}</span>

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
                                                            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 transition-colors hover:border-slate-400 disabled:opacity-50"
                                                        >
                                                            {uploadingFiles[item] ? (
                                                                <RefreshCw className="w-3 h-3 animate-spin" />
                                                            ) : (
                                                                <RefreshCw className="w-3 h-3" />
                                                            )}
                                                            {uploadingFiles[item] ? "Uploading..." : "Replace File"}
                                                        </button>
                                                        <span className="text-[10px] text-gray-400 truncate max-w-[160px]" title={uploaded}>
                                                            {uploaded}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => triggerFileInput(item)}
                                                        disabled={uploadingFiles[item]}
                                                        className="flex items-center gap-1.5 rounded-lg border border-[#010073] bg-white px-4 py-1.5 text-[11px] font-bold text-[#010073] transition-colors hover:bg-[#010073] hover:text-white disabled:opacity-50"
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

                    {/* Spacer for sticky footer */}
                    <div className="h-4" />
                </form>
            </main>

            {/* ── Sticky Bottom Action Bar ── */}
            <footer className="sticky bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-12px_35px_rgba(15,23,42,0.10)] backdrop-blur">
                <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-6 py-4">
                    <p className="hidden text-xs font-medium text-slate-500 md:block">
                        All fields marked <span className="text-red-500 font-semibold">*</span> are mandatory. Uploaded documents must be in PDF, JPG, or PNG format.
                    </p>
                    <div className="flex items-center gap-3 ml-auto">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="rounded-lg border border-slate-300 px-6 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:border-[#010073] hover:text-[#010073]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="vendor-registration-form"
                            disabled={submitting || Object.values(uploadingFiles).some(Boolean)}
                            className="rounded-lg bg-[#010073] px-8 py-2.5 text-sm font-bold text-white shadow-[0_10px_25px_rgba(1,0,115,0.20)] transition-colors hover:bg-[#000055] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {submitting ? "Submitting..." : "Submit Registration"}
                        </button>
                    </div>
                </div>
            </footer>
        </div>
    );
}
