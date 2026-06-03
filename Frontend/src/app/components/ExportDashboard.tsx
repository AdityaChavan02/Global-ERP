import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowLeft,
    Ban,
    Building2,
    CheckCircle2,
    ClipboardList,
    Copy,
    Eye,
    Info,
    Link2,
    Mail,
    PackageCheck,
    Printer,
    Send,
    XCircle,
} from "lucide-react";
import { notify } from "./ui/notify";
import {
    getAllExportInquirySubmissions,
    sendExportInquiryLinks,
    sendExportVendorRegistrationLinks,
    updateExportInquiryStatus,
} from "../services/formSubmissionApi";
import { exportHeadApi } from "../services/apiClient";
import { inquiryFormOptions, inquiryFormDefinitions } from "./exportInquiryForms";
import { validatePackage, getSharedChargeEntry, computeSharedKeysForPackage, mapSharedToFormColumns } from "./sharedCharges";
import { printVendorRegistrationForm, VendorPDFData } from "./ExportVendorRegistrationPdf";

const logisticsModes = [
    "Air",
    "Sea",
    "Rail",
    "Road",
    "Packager",
    "Labeler",
    "Warehouse",
];
const seaAirServiceOptions = ["CHA", "Freight Forwarder", "CHA cum Freight-forwarder"];
const seaOnlyServiceOptions = ["CFS"];
const inputClass = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20";
const labelClass = "mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500";
const primaryButtonClass = "inline-flex items-center gap-2 rounded-lg bg-[#010073] px-4 py-2 text-sm font-semibold text-white hover:bg-[#000055] disabled:cursor-not-allowed disabled:opacity-60";
const mutedButtonClass = "inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50";

interface ExportVendor {
    id: string;
    vendorId?: string;
    vendorName: string;
    companyName?: string | null;
    contactPerson?: string | null;
    email: string;
    phone?: string | null;
    logisticsModes?: string[];
    sourceInquiryId?: string | null;
    approvedAt?: string | null;
    createdAt: string;
    registrationData?: {
        companyProfile?: Record<string, any>;
        serviceCapabilities?: {
            logisticsModes?: string[];
            servicesOffered?: string;
            geographicCoverage?: string;
            paymentTerms?: string;
            [key: string]: any;
        };
        bankDetails?: Record<string, any>;
        experience?: Array<Record<string, any>>;
        financial?: Array<Record<string, any>>;
        personnel?: Array<Record<string, any>>;
        compliance?: Record<string, any>;
        sourceInquiryId?: string | null;
    };
}

interface ExportVendorSubmission {
    id: string;
    vendorEmail: string;
    vendorName: string;
    companyName?: string | null;
    contactPerson?: string | null;
    phone?: string | null;
    sourceInquiryId?: string | null;
    companyProfile?: Record<string, any> | null;
    bankDetails?: Record<string, any> | null;
    serviceCapabilities?: Record<string, any> | null;
    experience?: Array<Record<string, any>> | null;
    financial?: Array<Record<string, any>> | null;
    personnel?: Array<Record<string, any>> | null;
    compliance?: Record<string, any> | null;
    remarks?: string | null;
    reviewedAt?: string | null;
    status?: "Pending" | "Approved" | "Rejected";
    submittedAt: string;
}

interface ExportInquirySubmission {
    id: string;
    inquiryId: string;
    vendorName: string;
    companyName?: string | null;
    contactPerson?: string | null;
    email: string;
    phone?: string | null;
    submittedAt: string;
    formData: {
        packageId?: string;
        selectedForms?: string[];
        country?: string;
        notes?: string;
        destinationCharges?: Array<{
            section?: string;
            label: string;
            currency: string;
            rate: string;
            unit: string;
            minimum: string;
        }>;
        sharedCharges?: Record<string, Record<string, string>>;
        charges?: Array<Record<string, string>>;
        inquiryForms?: Record<string, {
            fields?: Record<string, string>;
            charges?: Array<Record<string, string>>;
            sharedCharges?: Record<string, Record<string, string>>;
        }>;
    };
}

const fmt = (value?: string | null) => (value ? new Date(value).toLocaleString("en-GB") : "-");

const getVendorModes = (vendor: ExportVendor) => vendor.logisticsModes?.length ? vendor.logisticsModes : vendor.registrationData?.serviceCapabilities?.logisticsModes || [];
const getVendorServiceSearchText = (vendor: ExportVendor) => JSON.stringify(vendor.registrationData?.serviceCapabilities || {}).toLowerCase();
const matchesServiceOption = (vendor: ExportVendor, option: string) => {
    const text = getVendorServiceSearchText(vendor);
    const normalizedOption = option.toLowerCase();
    if (normalizedOption === "freight forwarder") return text.includes("freight forwarder") || text.includes("freight-forwarder") || text.includes("freight forwarding") || text.includes("freight-forwarding");
    if (normalizedOption === "cha cum freight-forwarder") return text.includes("cha cum freight") || text.includes("cha-cum-freight") || text.includes("cha & freight") || (text.includes("cha") && matchesServiceOption(vendor, "Freight Forwarder"));
    return text.includes(normalizedOption);
};
const prettifyKey = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
const displayValue = (value: any) => {
    if (Array.isArray(value)) return value.filter(Boolean).join(", ") || "-";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (value === null || value === undefined || value === "") return "-";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
};


const getShadingClass = (val: string | number, allVals: (string | number)[]) => {
    const numVals = allVals.map(v => parseFloat(String(v).replace(/[^0-9.-]/g, ""))).filter(v => !isNaN(v));
    if (numVals.length === 0) return "px-4 py-2.5";
    const min = Math.min(...numVals);
    const max = Math.max(...numVals);
    const current = parseFloat(String(val).replace(/[^0-9.-]/g, ""));
    if (isNaN(current)) return "px-4 py-2.5";
    if (current === min && min !== max) return "px-4 py-2.5 bg-green-100 text-green-900 font-semibold";
    if (current === max && min !== max) return "px-4 py-2.5 bg-red-100 text-red-900 font-semibold";
    return "px-4 py-2.5";
};

export default function ExportDashboard() {
    const [activeTab, setActiveTab] = useState<"onboarding" | "master" | "inquiries" | "rejected">("onboarding");
    const [pendingRegistrations, setPendingRegistrations] = useState<ExportVendorSubmission[]>([]);
    const [rejectedRegistrations, setRejectedRegistrations] = useState<ExportVendorSubmission[]>([]);
    const [vendors, setVendors] = useState<ExportVendor[]>([]);
    const [inquiries, setInquiries] = useState<ExportInquirySubmission[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedVendor, setSelectedVendor] = useState<ExportVendor | null>(null);
    const [selectedRegistration, setSelectedRegistration] = useState<ExportVendorSubmission | null>(null);
    const [selectedInquiry, setSelectedInquiry] = useState<ExportInquirySubmission | null>(null);
    const [reviewRemarks, setReviewRemarks] = useState("");

    const [registrationRows, setRegistrationRows] = useState([{ vendorName: "", email: "", inquiryId: `reg_${Date.now()}` }]);
    const [generatedRegistrationLink, setGeneratedRegistrationLink] = useState("");
    const [sendingRegistration, setSendingRegistration] = useState(false);

    const [modeFilter, setModeFilter] = useState("All");
    const [serviceTypeFilters, setServiceTypeFilters] = useState<string[]>([]);
    const [masterSearch, setMasterSearch] = useState("");

    const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
    const [selectedFormIds, setSelectedFormIds] = useState<string[]>(["freightCost"]);
    const [packageId, setPackageId] = useState(`pkg_${Date.now()}`);
    const [sendingPackage, setSendingPackage] = useState(false);
    const [registrationSentSuccess, setRegistrationSentSuccess] = useState(false);
    const [packageSentSuccess, setPackageSentSuccess] = useState(false);
    const visibleServiceTypeOptions = modeFilter === "Sea" ? [...seaAirServiceOptions, ...seaOnlyServiceOptions] : seaAirServiceOptions;

    const loadAll = async () => {
        setLoading(true);
        try {
            const [pendingRes, rejectedRes, vendorRes, inquiryRes]: any[] = await Promise.all([
                exportHeadApi.getPendingSubmissions({ limit: 100 }),
                exportHeadApi.getRejectedSubmissions({ limit: 100 }),
                exportHeadApi.getVendorMaster({ limit: 100, mode: modeFilter === "All" ? undefined : modeFilter }),
                getAllExportInquirySubmissions(),
            ]);
            if (pendingRes?.success) setPendingRegistrations(pendingRes.data || []);
            if (rejectedRes?.success) setRejectedRegistrations(rejectedRes.data || []);
            if (vendorRes?.success) setVendors(vendorRes.data || []);
            if (inquiryRes?.success) setInquiries(inquiryRes.data || []);
        } catch (error: any) {
            notify.error(error?.message || "Failed to load export dashboard data.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, []);

    useEffect(() => {
        loadAll();
    }, [modeFilter]);

    useEffect(() => {
        if (modeFilter !== "Sea" && modeFilter !== "Air") setServiceTypeFilters([]);
    }, [modeFilter]);

    const filteredVendors = useMemo(() => {
        const query = masterSearch.trim().toLowerCase();
        return vendors.filter((vendor) => {
            const modes = getVendorModes(vendor);
            const modeMatch = modeFilter === "All" || modes.includes(modeFilter);
            const serviceMatch = serviceTypeFilters.length === 0 || serviceTypeFilters.some((option) => matchesServiceOption(vendor, option));
            const text = [vendor.vendorId, vendor.vendorName, vendor.companyName, vendor.email, vendor.contactPerson]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return modeMatch && serviceMatch && (!query || text.includes(query));
        });
    }, [vendors, modeFilter, serviceTypeFilters, masterSearch]);

    const inquiryPackages = useMemo(() => {
        const grouped = new Map<string, ExportInquirySubmission[]>();
        inquiries.forEach((submission) => {
            const key = submission.formData?.packageId || "Direct / Single Inquiry";
            grouped.set(key, [...(grouped.get(key) || []), submission]);
        });
        return Array.from(grouped.entries()).map(([id, rows]) => ({ id, rows }));
    }, [inquiries]);

    const packageSharedInfo = useMemo(() => validatePackage(selectedFormIds), [selectedFormIds]);

    const selectedPackageRows = selectedInquiry
        ? inquiries.filter((item) => (item.formData?.packageId || item.inquiryId) === (selectedInquiry.formData?.packageId || selectedInquiry.inquiryId))
        : [];

    const comparisonFormIds = useMemo(() => {
        if (!selectedInquiry) return [] as string[];
        return Array.from(new Set(selectedPackageRows.flatMap((row) => row.formData?.selectedForms || ["freightCost"])));
    }, [selectedInquiry, selectedPackageRows]);

    const comparisonSharedKeys = useMemo(() => computeSharedKeysForPackage(comparisonFormIds), [comparisonFormIds]);

    const generateRegistrationLink = () => {
        const id = registrationRows[0]?.inquiryId || `reg_${Date.now()}`;
        setGeneratedRegistrationLink(`${window.location.origin}/export/vendor-registration?inquiryId=${encodeURIComponent(id)}`);
    };

    const sendRegistrationLinks = async () => {
        const rows = registrationRows.filter((row) => row.vendorName.trim() && row.email.trim());
        if (!rows.length) return notify.error("Add at least one vendor name and email.");
        setSendingRegistration(true);
        try {
            const vendorsWithLinks = rows.map((row) => ({
                ...row,
                link: `${window.location.origin}/export/vendor-registration?inquiryId=${encodeURIComponent(row.inquiryId)}`,
            }));
            const result = await sendExportVendorRegistrationLinks(vendorsWithLinks);
            if (result.success) {
                notify.success("Vendor onboarding links sent.");
                setRegistrationSentSuccess(true);
                setTimeout(() => setRegistrationSentSuccess(false), 2000);
            } else {
                notify.error(result.message || "Failed to send onboarding links.");
            }
        } finally {
            setSendingRegistration(false);
        }
    };

    const approveRegistration = async (id: string) => {
        try {
            await exportHeadApi.approve(id, reviewRemarks || undefined);
            notify.success("Vendor approved into ExportVendorMasterData.");
            setSelectedRegistration(null);
            setReviewRemarks("");
            await loadAll();
        } catch (error: any) {
            notify.error(error?.message || "Failed to approve vendor.");
        }
    };

    const rejectRegistration = async (id: string, presetRemarks?: string) => {
        const remarks = presetRemarks || window.prompt("Enter rejection remarks");
        if (!remarks) return;
        try {
            await exportHeadApi.reject(id, remarks);
            notify.success("Vendor onboarding rejected.");
            setSelectedRegistration(null);
            setReviewRemarks("");
            await loadAll();
        } catch (error: any) {
            notify.error(error?.message || "Failed to reject vendor.");
        }
    };

    const reviewRegistration = async (registration: ExportVendorSubmission) => {
        try {
            const response: any = await exportHeadApi.getSubmissionDetail(registration.id);
            setSelectedRegistration(response?.data || registration);
            setReviewRemarks(response?.data?.remarks || "");
        } catch (error: any) {
            notify.error(error?.message || "Failed to load vendor registration form.");
        }
    };

    const toggleVendorSelection = (vendorId: string) => {
        setSelectedVendorIds((prev) => (prev.includes(vendorId) ? prev.filter((id) => id !== vendorId) : [...prev, vendorId]));
    };

    const toggleFormSelection = (formId: string) => {
        setSelectedFormIds((prev) => (prev.includes(formId) ? prev.filter((id) => id !== formId) : [...prev, formId]));
    };

    const toggleServiceTypeFilter = (option: string) => {
        setServiceTypeFilters((prev) => (prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]));
    };

    const sendInquiryPackage = async () => {
        const selected = vendors.filter((vendor) => selectedVendorIds.includes(vendor.id));
        if (!selected.length) return notify.error("Select at least one registered vendor.");
        if (!selectedFormIds.length) return notify.error("Select at least one inquiry form.");
        const id = packageId.trim() || `pkg_${Date.now()}`;
        setSendingPackage(true);
        try {
            const payload = selected.map((vendor) => ({
                vendorId: vendor.id,
                vendorName: vendor.vendorName,
                vendorEmail: vendor.email,
                link: `${window.location.origin}/export/inquiry?packageId=${encodeURIComponent(id)}&vendorName=${encodeURIComponent(vendor.vendorName)}&email=${encodeURIComponent(vendor.email)}&companyName=${encodeURIComponent(vendor.companyName || "")}&forms=${encodeURIComponent(selectedFormIds.join(","))}`,
            }));
            await exportHeadApi.createInquiryPackage({ packageId: id, selectedForms: selectedFormIds, vendors: payload });
            const result = await sendExportInquiryLinks(payload.map((vendor) => ({ vendorName: vendor.vendorName, email: vendor.vendorEmail, link: vendor.link })));
            if (result.success) {
                notify.success("Inquiry package sent to selected vendors.");
                setPackageId(`pkg_${Date.now()}`);
                setPackageSentSuccess(true);
                setTimeout(() => setPackageSentSuccess(false), 2000);
            } else {
                notify.error(result.message || "Failed to send inquiry package.");
            }
        } finally {
            setSendingPackage(false);
        }
    };

    const updateInquiry = async (id: string, decision: "Reviewed" | "Rejected") => {
        try {
            await updateExportInquiryStatus(id, decision, reviewRemarks || undefined);
            notify.success(`Inquiry marked ${decision.toLowerCase()}.`);
            setSelectedInquiry(null);
            setReviewRemarks("");
            await loadAll();
        } catch (error: any) {
            notify.error(error?.message || "Failed to update inquiry.");
        }
    };

    const handlePrintVendor = (vendor: ExportVendor) => {
        const pdfData: VendorPDFData = {
            vendorId: vendor.vendorId,
            vendorName: vendor.vendorName,
            companyName: vendor.companyName,
            contactPerson: vendor.contactPerson,
            email: vendor.email,
            phone: vendor.phone,
            approvedAt: vendor.approvedAt || vendor.createdAt,
            registrationData: vendor.registrationData,
        };
        printVendorRegistrationForm(pdfData);
    };

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="bg-[#010073] shadow-sm">
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
                    <Link to="/chat" className="flex items-center gap-2 text-white hover:text-gray-200">
                        <ArrowLeft size={20} />
                        <span>Back to Dashboard</span>
                    </Link>
                    <div className="text-white font-semibold">Export Department Workflow</div>
                </div>
                <div className="border-t border-white/10">
                    <div className="mx-auto flex max-w-7xl gap-1 px-4 sm:px-6 lg:px-8">
                        {[
                            { key: "onboarding", label: "Vendor Onboarding", icon: ClipboardList },
                            { key: "master", label: "Vendor Master Data", icon: Building2 },
                            { key: "inquiries", label: "Inquiry Packages", icon: PackageCheck },
                            { key: "rejected", label: "Rejected Vendors", icon: Ban },
                        ].map(({ key, label, icon: Icon }) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setActiveTab(key as any)}
                                className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${activeTab === key ? "border-white text-white" : "border-transparent text-blue-300 hover:text-white"}`}
                            >
                                <Icon className="h-4 w-4" />
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">



                {activeTab === "onboarding" && (
                    <>
                        <Panel title="Generate Vendor Onboarding Link" action={<button onClick={sendRegistrationLinks} disabled={sendingRegistration} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 transition-colors ${registrationSentSuccess ? "bg-green-600 hover:bg-green-700" : "bg-[#010073] hover:bg-[#000055]"}`}><Mail className="h-4 w-4" /> {sendingRegistration ? "Sending" : registrationSentSuccess ? "Sent!" : "Email Links"}</button>}>
                            <div className="space-y-3">
                                {registrationRows.map((row, index) => (
                                    <div key={index} className="grid gap-3 md:grid-cols-[1fr_1fr_180px_40px]">
                                        <Input value={row.vendorName} placeholder="Vendor name" onChange={(value) => setRegistrationRows((prev) => prev.map((item, i) => (i === index ? { ...item, vendorName: value } : item)))} />
                                        <Input value={row.email} placeholder="vendor@example.com" onChange={(value) => setRegistrationRows((prev) => prev.map((item, i) => (i === index ? { ...item, email: value } : item)))} />
                                        <Input value={row.inquiryId} placeholder="reg_..." onChange={(value) => setRegistrationRows((prev) => prev.map((item, i) => (i === index ? { ...item, inquiryId: value } : item)))} />
                                        <button type="button" className="rounded-lg border border-red-200 text-red-600" onClick={() => setRegistrationRows((prev) => prev.filter((_, i) => i !== index))}>
                                            <XCircle className="mx-auto h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-4 flex flex-wrap gap-2">
                                <button type="button" className={mutedButtonClass} onClick={() => setRegistrationRows((prev) => [...prev, { vendorName: "", email: "", inquiryId: `reg_${Date.now()}_${prev.length}` }])}>Add Vendor</button>
                                <button type="button" className={mutedButtonClass} onClick={generateRegistrationLink}><Link2 className="h-4 w-4" /> Generate Single Link</button>
                                {generatedRegistrationLink && <button type="button" className={mutedButtonClass} onClick={() => navigator.clipboard.writeText(generatedRegistrationLink)}><Copy className="h-4 w-4" /> Copy Link</button>}
                            </div>
                            {generatedRegistrationLink && <p className="mt-3 break-all rounded-lg bg-blue-50 p-3 text-sm text-blue-950">{generatedRegistrationLink}</p>}
                        </Panel>

                        <DataTable
                            title="Vendor Onboarding Review Queue"
                            empty="No pending vendor onboarding forms"
                            loading={loading}
                            headers={["Submitted", "Vendor", "Company", "Email", "Phone", "Modes"]}
                            rows={pendingRegistrations.map((item) => [
                                fmt(item.submittedAt),
                                <button
                                    key={item.id}
                                    type="button"
                                    className="font-semibold text-[#010073] hover:underline"
                                    onClick={() => reviewRegistration(item)}
                                >
                                    {item.vendorName}
                                </button>,
                                item.companyName || "-",
                                item.vendorEmail,
                                item.phone || "-",
                                (item.serviceCapabilities?.logisticsModes || []).join(", ") || "-",
                            ])}
                        />

                    </>
                )}

                {activeTab === "rejected" && (
                    <>
                        <DataTable
                            title="Rejected Vendor List"
                            empty="No rejected vendor onboarding forms"
                            loading={loading}
                            headers={["Rejected On", "Vendor", "Email", "Reason"]}
                            rows={rejectedRegistrations.map((item) => [
                                fmt(item.reviewedAt || item.submittedAt),
                                item.vendorName,
                                item.vendorEmail,
                                item.remarks || "No rejection reason provided",
                            ])}
                        />
                    </>
                )}

                {activeTab === "master" && (
                    <>
                        <Panel title="Vendor Master Filters">
                            <div className="grid gap-3 md:grid-cols-[220px_1fr]">
                                <div>
                                    <label className={labelClass}>Mode of Export / Logistics</label>
                                    <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className={inputClass}>
                                        <option>All</option>
                                        {logisticsModes.map((mode) => <option key={mode}>{mode}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className={labelClass}>Search Vendor</label>
                                    <input value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} className={inputClass} placeholder="Vendor ID, name, company, email" />
                                </div>
                            </div>
                            {(modeFilter === "Sea" || modeFilter === "Air") && (
                                <div className="mt-4">
                                    <label className={labelClass}>{modeFilter} Service Type</label>
                                    <div className="flex flex-wrap gap-2">
                                        {visibleServiceTypeOptions.map((option) => (
                                            <label key={option} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700">
                                                <input
                                                    type="checkbox"
                                                    checked={serviceTypeFilters.includes(option)}
                                                    onChange={() => toggleServiceTypeFilter(option)}
                                                    className="h-4 w-4 accent-[#010073]"
                                                />
                                                {option}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Panel>
                        <DataTable
                            title="ExportVendorMasterData"
                            empty="No approved export vendors"
                            loading={loading}
                            headers={["Vendor ID", "Vendor", "Company", "Email", "Modes", "Coverage", "Approved"]}
                            rows={filteredVendors.map((vendor) => [
                                vendor.vendorId || "-",
                                <button key={vendor.id} type="button" className="font-semibold text-[#010073]" onClick={() => setSelectedVendor(vendor)}>{vendor.vendorName}</button>,
                                vendor.companyName || "-",
                                vendor.email,
                                getVendorModes(vendor).join(", ") || "-",
                                vendor.registrationData?.serviceCapabilities?.geographicCoverage || "-",
                                fmt(vendor.approvedAt || vendor.createdAt),
                            ])}
                        />
                    </>
                )}

                {activeTab === "inquiries" && (
                    <>
                        <Panel title="Create Inquiry Package" action={<button type="button" onClick={sendInquiryPackage} disabled={sendingPackage} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 transition-colors ${packageSentSuccess ? "bg-green-600 hover:bg-green-700" : "bg-[#010073] hover:bg-[#000055]"}`}><Send className="h-4 w-4" /> {sendingPackage ? "Sending" : packageSentSuccess ? "Sent!" : "Send Package"}</button>}>
                            <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
                                <div>
                                    <label className={labelClass}>Package ID</label>
                                    <input value={packageId} onChange={(e) => setPackageId(e.target.value)} className={inputClass} />
                                    <p className="mt-3 text-xs text-gray-500">Selected forms are packaged into one vendor portal link per vendor.</p>
                                    <div className="mt-4 space-y-2">
                                        {inquiryFormOptions.map((form) => (
                                            <label key={form.id} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm">
                                                <input type="checkbox" checked={selectedFormIds.includes(form.id)} onChange={() => toggleFormSelection(form.id)} className="h-4 w-4 accent-[#010073]" />
                                                <span className="font-medium text-gray-800">{form.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                    {packageSharedInfo.hasSharedCharges && (
                                        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3">
                                            <div className="flex items-start gap-2">
                                                <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-600" />
                                                <div>
                                                    <p className="text-sm font-medium text-blue-800">{packageSharedInfo.message}</p>
                                                    <div className="mt-2 flex flex-wrap gap-1">
                                                        {packageSharedInfo.sharedKeys.map((key) => {
                                                            const entry = getSharedChargeEntry(key);
                                                            return entry ? (
                                                                <span key={key} className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                                                                    {entry.label}
                                                                </span>
                                                            ) : null;
                                                        })}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-200">
                                    {vendors.length === 0 ? (
                                        <p className="p-4 text-sm text-gray-500">Approve vendors first, then they will appear here.</p>
                                    ) : vendors.map((vendor) => (
                                        <label key={vendor.id} className="grid grid-cols-[24px_1fr_160px] items-center gap-3 border-b border-gray-100 px-4 py-3 text-sm last:border-b-0">
                                            <input type="checkbox" checked={selectedVendorIds.includes(vendor.id)} onChange={() => toggleVendorSelection(vendor.id)} className="h-4 w-4 accent-[#010073]" />
                                            <span>
                                                <span className="font-semibold text-gray-900">{vendor.vendorName}</span>
                                                <span className="block text-xs text-gray-500">{vendor.email}</span>
                                            </span>
                                            <span className="text-xs text-gray-500">{getVendorModes(vendor).join(", ") || "No mode"}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </Panel>

                        <DataTable
                            title="Inquiry Response Packages"
                            empty="No inquiry responses yet"
                            loading={loading}
                            headers={["Package", "Responses", "Vendors", "Forms", "Actions"]}
                            rows={inquiryPackages.map((pkg) => [
                                pkg.id,
                                String(pkg.rows.length),
                                pkg.rows.map((row) => row.vendorName).join(", "),
                                Array.from(new Set(pkg.rows.flatMap((row) => row.formData?.selectedForms || ["freightCost"]))).join(", "),
                                <button key={pkg.id} className={mutedButtonClass} onClick={() => setSelectedInquiry(pkg.rows[0])}><Eye className="h-4 w-4" /> Compare</button>,
                            ])}
                        />
                    </>
                )}
            </main>

            {selectedVendor && (
                <Modal title="Export Vendor Master Details" subtitle={`${selectedVendor.vendorName} / ${selectedVendor.vendorId || "-"}`} onClose={() => setSelectedVendor(null)} action={<button type="button" onClick={() => handlePrintVendor(selectedVendor)} className={primaryButtonClass}><Printer className="h-4 w-4" /> Print Form</button>}>
                    <div className="grid gap-3 md:grid-cols-3">
                        <InfoField label="Vendor ID" value={selectedVendor.vendorId} />
                        <InfoField label="Company" value={selectedVendor.companyName} />
                        <InfoField label="Email" value={selectedVendor.email} />
                        <InfoField label="Phone" value={selectedVendor.phone} />
                        <InfoField label="Contact Person" value={selectedVendor.contactPerson} />
                        <InfoField label="Modes" value={getVendorModes(selectedVendor).join(", ")} />
                        <InfoField label="Approved" value={fmt(selectedVendor.approvedAt || selectedVendor.createdAt)} />
                        <InfoField label="Source Inquiry" value={selectedVendor.sourceInquiryId || selectedVendor.registrationData?.sourceInquiryId} />
                        <InfoField label="Coverage" value={selectedVendor.registrationData?.serviceCapabilities?.geographicCoverage} />
                        <InfoField label="Payment Terms" value={selectedVendor.registrationData?.serviceCapabilities?.paymentTerms} />
                    </div>
                    <ReviewSection title="A. Company Profile" data={selectedVendor.registrationData?.companyProfile} />
                    <ReviewSection title="B. Bank Details" data={selectedVendor.registrationData?.bankDetails} />
                    <ReviewSection title="C. Service Capabilities" data={selectedVendor.registrationData?.serviceCapabilities} />
                    <ReviewTable title="D. Experience" rows={selectedVendor.registrationData?.experience || []} />
                    <ReviewTable title="E. Financials" rows={selectedVendor.registrationData?.financial || []} />
                    <ReviewTable title="F. Key Personnel" rows={selectedVendor.registrationData?.personnel || []} />
                    <ReviewSection title="G. Compliance" data={selectedVendor.registrationData?.compliance} />
                </Modal>
            )}

            {selectedRegistration && (
                <Modal title="Vendor Onboarding Form Review" subtitle={`${selectedRegistration.vendorName} / ${selectedRegistration.vendorEmail}`} onClose={() => setSelectedRegistration(null)}>
                    <div className="grid gap-3 md:grid-cols-3">
                        <InfoField label="Submitted" value={fmt(selectedRegistration.submittedAt)} />
                        <InfoField label="Source Inquiry" value={selectedRegistration.sourceInquiryId} />
                    </div>
                    <ReviewSection title="A. Company Profile" data={selectedRegistration.companyProfile} />
                    <ReviewSection title="B. Bank Details" data={selectedRegistration.bankDetails} />
                    <ReviewSection title="C. Service Capabilities" data={selectedRegistration.serviceCapabilities} />
                    <ReviewTable title="D. Experience" rows={selectedRegistration.experience || []} />
                    <ReviewTable title="E. Financials" rows={selectedRegistration.financial || []} />
                    <ReviewTable title="F. Key Personnel" rows={selectedRegistration.personnel || []} />
                    <ReviewSection title="G. Compliance" data={selectedRegistration.compliance} />
                    <div>
                        <label className={labelClass}>Review Remarks</label>
                        <textarea value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} rows={3} className={inputClass} placeholder="Add notes before approval or rejection" />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
                        <button type="button" className={mutedButtonClass} onClick={() => setSelectedRegistration(null)}>Close</button>
                        <button type="button" className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => rejectRegistration(selectedRegistration.id, reviewRemarks)}>
                            <XCircle className="h-4 w-4" /> Reject
                        </button>
                        <button type="button" className={primaryButtonClass} onClick={() => approveRegistration(selectedRegistration.id)}>
                            <CheckCircle2 className="h-4 w-4" /> Approve into Master
                        </button>
                    </div>
                </Modal>
            )}

            {selectedInquiry && (
                <Modal title="Compare Vendor Inquiry Responses" subtitle={selectedInquiry.formData?.packageId || selectedInquiry.inquiryId} onClose={() => setSelectedInquiry(null)}>
                    {/* Vendor overview row */}
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-sm">
                            <thead className="bg-[#010073] text-white">
                                <tr>
                                    <th className="px-4 py-3 text-left">Vendor</th>
                                    <th className="px-4 py-3 text-left">Forms</th>
                                    <th className="px-4 py-3 text-left">Country</th>
                                    <th className="px-4 py-3 text-left">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {selectedPackageRows.map((row) => (
                                    <tr key={row.id}>
                                        <td className="px-4 py-3 font-semibold">{row.vendorName}</td>
                                        <td className="px-4 py-3">{(row.formData?.selectedForms || ["freightCost"]).join(", ")}</td>
                                        <td className="px-4 py-3">{row.formData?.country || "-"}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-2">
                                                <ActionBtn icon={CheckCircle2} title="Accept" color="green" onClick={() => updateInquiry(row.id, "Reviewed")} />
                                                <ActionBtn icon={Ban} title="Reject" color="red" onClick={() => updateInquiry(row.id, "Rejected")} />
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Shared Charges Comparison Block */}
                    {comparisonSharedKeys.size > 0 && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50/50">
                            <div className="flex items-center gap-2 border-b border-blue-200 bg-blue-50 px-4 py-3 rounded-t-xl">
                                <Info className="h-4 w-4 text-blue-600" />
                                <h4 className="text-sm font-semibold text-blue-900">Shared Charges Comparison</h4>
                                <span className="ml-auto rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700">{comparisonSharedKeys.size} shared</span>
                            </div>
                            <div className="overflow-x-auto p-1">
                                <table className="w-full text-sm">
                                    <thead className="bg-blue-100/50 text-blue-900">
                                        <tr>
                                            <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">Charge Head</th>
                                            {selectedPackageRows.map((row) => (
                                                <th key={row.id} className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">{row.vendorName}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-blue-100">
                                        {Array.from(comparisonSharedKeys).map((chargeKey) => {
                                            const entry = getSharedChargeEntry(chargeKey);
                                            if (!entry) return null;
                                            return (
                                                <tr key={chargeKey} className="hover:bg-blue-50">
                                                    <td className="px-4 py-2.5 font-medium text-gray-800">
                                                        {entry.label}
                                                        <div className="mt-0.5 flex flex-wrap gap-1">
                                                            {entry.appearsIn.filter(fId => comparisonFormIds.includes(fId)).map(fId => {
                                                                const formDef = inquiryFormDefinitions.find(f => f.id === fId);
                                                                return <span key={fId} className="inline-block rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-600">{formDef?.formNo || fId}</span>;
                                                            })}
                                                        </div>
                                                    </td>
                                                    {selectedPackageRows.map((row) => {
                                                        const sharedVals = row.formData?.sharedCharges?.[chargeKey] as Record<string, string> | undefined;
                                                        const rate = sharedVals?.rate || sharedVals?.amount || "-";
                                                        const currency = sharedVals?.currency || "";
                                                        return (
                                                            <td key={row.id} className="px-4 py-2.5 text-gray-700">
                                                                {currency && <span className="mr-1 text-xs text-gray-500">{currency}</span>}
                                                                {rate}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Per-Form Charge Comparison Blocks */}
                    {comparisonFormIds.map((formId) => {
                        const formDef = inquiryFormDefinitions.find(f => f.id === formId);
                        if (!formDef) return null;
                        const nonSharedCharges = formDef.charges.filter(c => !c.chargeKey || !comparisonSharedKeys.has(c.chargeKey));
                        if (nonSharedCharges.length === 0) return null;
                        return (
                            <div key={formId} className="rounded-xl border border-gray-200">
                                <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50 px-4 py-3 rounded-t-xl">
                                    <h4 className="text-sm font-semibold text-gray-900">{formDef.label}</h4>
                                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-500">{formDef.formNo}</span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 text-gray-600">
                                            <tr>
                                                <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">Charge Head</th>
                                                {selectedPackageRows.map((row) => (
                                                    <th key={row.id} className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">{row.vendorName}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {nonSharedCharges.map((charge, idx) => (
                                                <tr key={idx} className="hover:bg-gray-50">
                                                    <td className="px-4 py-2.5 font-medium text-gray-800">
                                                        {charge.chargeHead}
                                                        {charge.section && <span className="ml-2 text-[10px] font-medium uppercase text-gray-400">{charge.section}</span>}
                                                    </td>
                                                    {selectedPackageRows.map((row) => {
                                                        const formResponse = row.formData as any;
                                                        const chargeRow = formResponse?.charges?.[idx] || formResponse?.destinationCharges?.[idx];
                                                        const rate = chargeRow?.rate || chargeRow?.rateInr || chargeRow?.gp20 || chargeRow?.amount || "-";
                                                        const currency = chargeRow?.currency || "";
                                                        return (
                                                            <td key={row.id} className="px-4 py-2.5 text-gray-700">
                                                                {currency && <span className="mr-1 text-xs text-gray-500">{currency}</span>}
                                                                {rate}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })}

                    {/* Total Estimated Costs Comparison */}
                    {comparisonFormIds.length > 0 && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 mt-4">
                            <div className="flex items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-3 rounded-t-xl">
                                <Info className="h-4 w-4 text-emerald-600" />
                                <h4 className="text-sm font-bold text-emerald-900">Total Estimated Costs Comparison</h4>
                            </div>
                            <div className="overflow-x-auto p-1">
                                <table className="w-full text-sm">
                                    <thead className="bg-emerald-100/50 text-emerald-900">
                                        <tr>
                                            <th className="px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide">Form Total</th>
                                            {selectedPackageRows.map((row) => (
                                                <th key={row.id} className="px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide">{row.vendorName}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-emerald-100">
                                        {comparisonFormIds.map(formId => {
                                            const formDef = inquiryFormDefinitions.find(f => f.id === formId);
                                            if (!formDef) return null;

                                            const totalRowIndex = formDef.charges.findIndex(c => c.chargeHead.toUpperCase().includes("TOTAL"));
                                            if (totalRowIndex === -1) return null;

                                            const totalCharge = formDef.charges[totalRowIndex];

                                            return totalCharge.columns.filter(col => col !== "currency" && col !== "remarks" && col !== "unit" && col !== "basis" && col !== "payableTo").map((col) => {

                                                const allRowVals = selectedPackageRows.map((row) => {
                                                    let sum = 0;
                                                    for (let i = 0; i < totalRowIndex; i++) {
                                                        const c = formDef.charges[i];
                                                        const formCharges = row.formData?.inquiryForms?.[formId]?.charges;
                                                        const chargeRow = formCharges?.[i] || (row.formData as any)?.charges?.[i] || (row.formData as any)?.destinationCharges?.[i];
                                                        let valStr = chargeRow?.[col];

                                                        if (c.chargeKey && comparisonSharedKeys.has(c.chargeKey)) {
                                                            const firstFormWithShared = comparisonFormIds.find(fId => row.formData?.inquiryForms?.[fId]?.sharedCharges?.[c.chargeKey]);
                                                            const sharedVals = (
                                                                firstFormWithShared
                                                                    ? row.formData?.inquiryForms?.[firstFormWithShared]?.sharedCharges?.[c.chargeKey]
                                                                    : row.formData?.sharedCharges?.[c.chargeKey]
                                                            ) as Record<string, string> | undefined;

                                                            const mapped = mapSharedToFormColumns(sharedVals || {}, c.columns);
                                                            valStr = mapped[col] || valStr;
                                                        }

                                                        const val = parseFloat(String(valStr || "").replace(/[^0-9.-]/g, ""));
                                                        if (!isNaN(val)) sum += val;
                                                    }
                                                    return sum > 0 ? sum.toFixed(2) : "";
                                                });

                                                const colLabel = formDef.quoteColumns[totalCharge.columns.indexOf(col)] || col;
                                                if (allRowVals.every(v => !v)) return null;

                                                return (
                                                    <tr key={`${formId}-${col}`} className="hover:bg-emerald-50">
                                                        <td className="px-4 py-2.5 font-bold text-emerald-800">
                                                            {formDef.label} - {colLabel}
                                                        </td>
                                                        {selectedPackageRows.map((row, rIdx) => {
                                                            const val = allRowVals[rIdx];
                                                            return (
                                                                <td key={row.id} className={getShadingClass(val, allRowVals)}>
                                                                    {val}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            });
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    <textarea value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} rows={3} className={inputClass} placeholder="Review remarks" />
                </Modal>
            )}
        </div>
    );
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-gray-900">{title}</h2>
                {action}
            </div>
            {children}
        </section>
    );
}

function DataTable({ title, headers, rows, empty, loading }: { title: string; headers: string[]; rows: React.ReactNode[][]; empty: string; loading: boolean }) {
    return (
        <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                <h2 className="text-base font-semibold text-gray-900">{title}</h2>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">{rows.length} total</span>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="bg-[#010073] text-white">
                        <tr>{headers.map((header) => <th key={header} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">{header}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {loading ? (
                            <tr><td colSpan={headers.length} className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
                        ) : rows.length === 0 ? (
                            <tr><td colSpan={headers.length} className="px-4 py-8 text-center text-gray-400">{empty}</td></tr>
                        ) : rows.map((row, rowIndex) => (
                            <tr key={rowIndex} className="hover:bg-gray-50">
                                {row.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-3 align-top text-gray-700">{cell}</td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}




function ActionBtn({ icon: Icon, title, color, onClick }: { icon: any; title: string; color: "green" | "red" | "gray"; onClick: () => void }) {
    const classes = {
        green: "border-green-200 text-green-700 hover:bg-green-50",
        red: "border-red-200 text-red-700 hover:bg-red-50",
        gray: "border-gray-200 text-gray-700 hover:bg-gray-50",
    };
    return (
        <button type="button" title={title} onClick={onClick} className={`rounded-lg border p-2 ${classes[color]}`}>
            <Icon className="h-4 w-4" />
        </button>
    );
}

function Input({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (value: string) => void }) {
    return <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={inputClass} />;
}

function InfoField({ label, value }: { label: string; value?: string | null }) {
    return (
        <div>
            <span className={labelClass}>{label}</span>
            <p className="mt-1 text-sm font-medium text-gray-900">{value || "-"}</p>
        </div>
    );
}

function ReviewSection({ title, data }: { title: string; data?: Record<string, any> | null }) {
    const entries = Object.entries(data || {});
    return (
        <section className="rounded-lg border border-gray-200">
            <div className="border-b border-gray-100 bg-gray-50 px-4 py-3">
                <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
            </div>
            {entries.length === 0 ? (
                <p className="px-4 py-4 text-sm text-gray-400">No information submitted.</p>
            ) : (
                <div className="grid gap-x-5 gap-y-4 p-4 md:grid-cols-2 lg:grid-cols-3">
                    {entries.map(([key, value]) => (
                        <InfoField key={key} label={prettifyKey(key)} value={displayValue(value)} />
                    ))}
                </div>
            )}
        </section>
    );
}

function ReviewTable({ title, rows }: { title: string; rows: Array<Record<string, any>> }) {
    const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row || {}))));
    return (
        <section className="rounded-lg border border-gray-200">
            <div className="border-b border-gray-100 bg-gray-50 px-4 py-3">
                <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
            </div>
            {rows.length === 0 || headers.length === 0 ? (
                <p className="px-4 py-4 text-sm text-gray-400">No information submitted.</p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-white text-gray-600">
                            <tr>{headers.map((header) => <th key={header} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">{prettifyKey(header)}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {rows.map((row, index) => (
                                <tr key={index}>
                                    {headers.map((header) => <td key={header} className="px-4 py-3 align-top text-gray-700">{displayValue(row?.[header])}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

function Modal({ title, subtitle, onClose, action, children }: { title: string; subtitle?: string; onClose: () => void; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div>
                        <h3 className="text-base font-semibold text-gray-900">{title}</h3>
                        {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                        {action}
                        <button onClick={onClose} className="text-2xl leading-none text-gray-400 hover:text-gray-700">x</button>
                    </div>
                </div>
                <div className="space-y-5 p-6">{children}</div>
            </div>
        </div>
    );
}
