import { useEffect, useMemo, useState } from "react";
import { PortSearchInput } from "./PortSearchInput";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
import { ShippingLineInput } from "./ShippingLineInput";
import { IncotermInput } from "./IncotermInput";
import { HsCodeSearchInput } from "./HsCodeSearchInput";
import { PackageTypeSelect } from "./PackageTypeSelect";
import { formatFinancialOrWeightValue, formatIntegerWithTwoDecimals } from "../utils/numberFormatting";
import {
    Ban,
    Building2,
    CheckCircle2,
    ClipboardList,
    Copy,
    FileText,
    Link2,
    Mail,
    Printer,
    Search,
    Trash2,
    XCircle,
    ExternalLink,
    ShieldCheck,
    AlertCircle
} from "lucide-react";
import ZstdDocumentLink from './ZstdDocumentLink';
import AuditLogsViewer from './AuditLogsViewer';
import ActivityTimeline from './ActivityTimeline';
import { OCEAN_CHARGE_HEADS, AIR_CHARGE_HEADS, PL_CHARGE_HEADS, WH_CHARGE_HEADS } from "../utils/ExportChargeHeads";
import { printComparisonReport } from "../utils/ExportComparisonReportPdf";
import { notify } from "./ui/notify";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "./ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import {
    sendExportVendorRegistrationLinks,
} from "../services/formSubmissionApi";
import { exportHeadApi, inquiryApi } from "../services/apiClient";
import { printVendorRegistrationForm, VendorPDFData } from "./ExportVendorRegistrationPdf";
import { printInquiryResponse } from "./ExportInquiryResponsePdf";
import { AirportSearchInput } from "./AirportSearchInput";
import { ContainerTypeSelect } from "./ContainerTypeSelect";
import { useFormNavigation } from "../hooks/useFormNavigation";
import React, { useRef } from 'react';
import { DateInput } from "./ui/date-input";
import { Hint } from "./ui/hint";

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
const inputClass = "w-full rounded-field border border-border px-3 py-2 text-label focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20";
const labelClass = "mb-1 block text-label text-muted-foreground";
const primaryButtonClass = "inline-flex items-center gap-2 rounded-field bg-primary px-4 py-2 text-label font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60";
const mutedButtonClass = "inline-flex items-center gap-2 rounded-field border border-border bg-card px-4 py-2 text-label font-semibold text-foreground hover:bg-muted";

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
        revisionCount?: number;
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
    revisionCount?: number;
}

interface InquiryData {
    referenceNumber: string;
    formType: string;
    sectionA: {
        inquiryRefNo: string;
        serviceType: string;
        carrierName: string;
        serviceContractRef: string;
        freightMode: string;
        validityRequiredTill: string;
        shipmentDirection: string;
    };
    sectionB: {
        placeOfReceipt: string;
        placeOfDelivery: string;
        portOfLoading: string;
        portOfDischarge: string;
        cfsOrigin?: string;
        cfsDestination?: string;
    };
    sectionC: {
        commodityDescription: string;
        hsCode: string;
        totalGrossWeight: string;
        totalVolume: string;
        noOfPackages?: string;
        packageType?: string;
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
const prettifyKey = (key: string) => {
    if (key === 'geographicCoverage') return 'Country Serve';
    return key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
};
const displayValue = (value: any): React.ReactNode => {
    if (Array.isArray(value)) {
        const strValues = value.map(v => {
            if (v && typeof v === 'object' && ('state' in v || 'gstin' in v)) {
                return `${v.state ? v.state + ': ' : ''}${v.gstin || ''}`;
            }
            if (v && typeof v === 'object') return JSON.stringify(v);
            return v;
        }).filter(Boolean);
        return strValues.join(", ") || "-";
    }
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (value === null || value === undefined || value === "") return "-";
    if (typeof value === "object") {
        if (value.url || value.downloadURL) {
            const url = value.url || value.downloadURL;
            return (
                <ZstdDocumentLink url={url} className="inline-flex items-center gap-1.5 font-semibold text-primary underline hover:text-primary/90">
                    <ExternalLink className="h-3.5 w-3.5" /> View {value.name || "Document"}
                </ZstdDocumentLink>
            );
        }
        return JSON.stringify(value);
    }
    return String(value);
};
const inquiryTypeLabel = (formType?: string) => {
    if (formType === "PACKING_LABELLING_WH_RFQ") return "PL & WH RFQ";
    if (formType === "AIR_FREIGHT") return "Air Freight";
    if (formType === "CUSTOMS_CLEARANCE") return "Customs Clearance";
    if (formType === "TRANSPORT" || formType === "ROAD_FREIGHT") return "Transport";
    return "Ocean Freight";
};

// ── Rate comparison helpers ────────────────────────────────────────────────
// Extracts a numeric quoted total from a submission, regardless of which
// section/form-type it lives in.
const getSubmissionQuotedTotal = (sub: any): number | null => {
    const raw = sub?.sectionD?.charges?.total
        ?? sub?.sectionF1?.total
        ?? sub?.sectionF2?.total
        ?? sub?.sectionE?.charges?.total;
    if (raw === undefined || raw === null || raw === "") return null;
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
    const num = Number(String(raw).replace(/[^0-9.-]/g, ""));
    return Number.isFinite(num) ? num : null;
};



export default function ExportDashboard() {
    const [activeTab, setActiveTab] = useState<"onboarding" | "master" | "rejected" | "inquiry" | "audit_logs">("onboarding");
    const [pendingRegistrations, setPendingRegistrations] = useState<ExportVendorSubmission[]>([]);
    const [rejectedRegistrations, setRejectedRegistrations] = useState<ExportVendorSubmission[]>([]);
    const [vendors, setVendors] = useState<ExportVendor[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedVendor, setSelectedVendor] = useState<ExportVendor | null>(null);
    const [selectedRegistration, setSelectedRegistration] = useState<ExportVendorSubmission | null>(null);
    const [reviewRemarks, setReviewRemarks] = useState("");
    const [showRevisionsModal, setShowRevisionsModal] = useState(false);
    const [vendorRevisions, setVendorRevisions] = useState<any[]>([]);
    const [showRequestRevisionModal, setShowRequestRevisionModal] = useState(false);
    const [revisionSections, setRevisionSections] = useState<string[]>([]);

    const [registrationRows, setRegistrationRows] = useState([{ vendorName: "", email: "", inquiryId: `reg_${Date.now()}` }]);
    const [generatedRegistrationLink, setGeneratedRegistrationLink] = useState("");
    const [sendingRegistration, setSendingRegistration] = useState(false);

    const [modeFilter, setModeFilter] = useState("All");
    const [serviceTypeFilters, setServiceTypeFilters] = useState<string[]>([]);
    const [masterSearch, setMasterSearch] = useState("");

    const [registrationSentSuccess, setRegistrationSentSuccess] = useState(false);
    const visibleServiceTypeOptions = modeFilter === "Sea" ? [...seaAirServiceOptions, ...seaOnlyServiceOptions] : seaAirServiceOptions;

    const loadAll = async () => {
        setLoading(true);
        try {
            const [pendingRes, rejectedRes, vendorRes]: any[] = await Promise.all([
                exportHeadApi.getPendingSubmissions({ limit: 100 }),
                exportHeadApi.getRejectedSubmissions({ limit: 100 }),
                exportHeadApi.getVendorMaster({ limit: 100, mode: modeFilter === "All" ? undefined : modeFilter }),
            ]);
            if (pendingRes?.success) setPendingRegistrations(pendingRes.data || []);
            if (rejectedRes?.success) setRejectedRegistrations(rejectedRes.data || []);
            if (vendorRes?.success) setVendors(vendorRes.data || []);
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

    const requestRevision = async () => {
        if (!reviewRemarks) {
            notify.error("Please enter remarks before requesting revision.");
            return;
        }
        try {
            await exportHeadApi.requestRevision(selectedRegistration!.id, reviewRemarks, revisionSections);
            notify.success("Vendor revision requested.");
            setShowRequestRevisionModal(false);
            setSelectedRegistration(null);
            setReviewRemarks("");
            setRevisionSections([]);
            await loadAll();
        } catch (error: any) {
            notify.error(error?.message || "Failed to request revision.");
        }
    };

    const toggleRevisionSection = (section: string) => {
        setRevisionSections(prev => 
            prev.includes(section) ? prev.filter(s => s !== section) : [...prev, section]
        );
    };

    const fetchRevisions = async (submissionId: string) => {
        try {
            const res = await exportHeadApi.getVendorRevisions(submissionId);
            if (res.success) {
                setVendorRevisions(res.data || []);
                setShowRevisionsModal(true);
            }
        } catch (err) {
            console.error("Failed to fetch revisions", err);
            alert("Failed to fetch revision history.");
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

    const toggleServiceTypeFilter = (option: string) => {
        setServiceTypeFilters((prev) => (prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]));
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
            revisionCount: vendor.registrationData?.revisionCount,
            registrationData: vendor.registrationData,
        };
        printVendorRegistrationForm(pdfData);
    };

    return (
        <div className="bg-muted">
            <div className="bg-card border-b border-border">
                <div className="mx-auto flex max-w-7xl items-center px-4 py-4 sm:px-6 lg:px-8">
                    <h1 className="text-page-title text-foreground">Export Department</h1>
                </div>
                <div className="mx-auto flex max-w-7xl gap-1 px-4 sm:px-6 lg:px-8 overflow-x-auto">
                    {[
                        { key: "onboarding", label: "Vendor Onboarding", icon: ClipboardList },
                        { key: "master", label: "Vendor Master Data", icon: Building2 },
                        { key: "rejected", label: "Rejected Vendors", icon: Ban },
                        { key: "inquiry", label: "Inquiry Forms", icon: FileText },
                        { key: "audit_logs", label: "Audit Logs", icon: ShieldCheck },
                    ].map(({ key, label, icon: Icon }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setActiveTab(key as any)}
                            className={`flex items-center gap-2 border-b-2 px-3 py-3 text-label whitespace-nowrap transition-colors ${activeTab === key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                        >
                            <Icon className={`h-4 w-4 ${activeTab === key ? "text-primary" : "text-muted-foreground/70"}`} />
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">

                {activeTab === "audit_logs" && (
                    <AuditLogsViewer fixedDepartment="Export" />
                )}

                {activeTab === "onboarding" && (
                    <>
                        <Panel title="Generate Vendor Onboarding Link" action={<button onClick={sendRegistrationLinks} disabled={sendingRegistration} className={`inline-flex items-center gap-2 rounded-field px-4 py-2 text-body font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60 transition-colors ${registrationSentSuccess ? "bg-good hover:bg-good/90" : "bg-primary hover:bg-primary/90"}`}><Mail className="h-4 w-4" /> {sendingRegistration ? "Sending" : registrationSentSuccess ? "Sent!" : "Email Links"}</button>}>
                            <div className="space-y-3">
                                {registrationRows.map((row, index) => (
                                    <div key={index} className="grid gap-3 @lg:grid-cols-[1fr_1fr_180px_40px]">
                                        <Input value={row.vendorName} placeholder="Vendor name" onChange={(value) => setRegistrationRows((prev) => prev.map((item, i) => (i === index ? { ...item, vendorName: value } : item)))} />
                                        <Input value={row.email} placeholder="vendor@example.com" onChange={(value) => setRegistrationRows((prev) => prev.map((item, i) => (i === index ? { ...item, email: value } : item)))} />
                                        <Input value={row.inquiryId} placeholder="reg_..." onChange={(value) => setRegistrationRows((prev) => prev.map((item, i) => (i === index ? { ...item, inquiryId: value } : item)))} />
                                        <button type="button" className="rounded-field border border-crit/30 text-crit" onClick={() => setRegistrationRows((prev) => prev.filter((_, i) => i !== index))}>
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
                            {generatedRegistrationLink && <p className="mt-3 break-all rounded-field bg-primary/5 p-3 text-body text-primary">{generatedRegistrationLink}</p>}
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
                                    className="font-semibold text-primary hover:underline"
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
                            <div className="grid gap-3 @lg:grid-cols-[220px_1fr]">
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
                                            <label key={option} className="inline-flex items-center gap-2 rounded-field border border-border bg-card px-3 py-2 text-body font-medium text-foreground">
                                                <input
                                                    type="checkbox"
                                                    checked={serviceTypeFilters.includes(option)}
                                                    onChange={() => toggleServiceTypeFilter(option)}
                                                    className="h-4 w-4 accent-primary"
                                                />
                                                {option}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Panel>

                        {/* Analytics Grid */}
                        <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-6 my-6">
                            {/* Chart 1: Vendor Distribution by Mode */}
                            <div className="bg-card rounded-card border border-border p-6">
                                <h3 className="text-label text-foreground mb-4">Vendor Distribution by Mode</h3>
                                <ChartContainer
                                    config={{
                                        Sea: { label: "Sea", color: "var(--chart-1)" },
                                        Air: { label: "Air", color: "var(--chart-3)" },
                                        Courier: { label: "Courier", color: "var(--chart-4)" },
                                        "3PL": { label: "3PL", color: "var(--chart-5)" }
                                    }}
                                    className="h-[300px] w-full"
                                >
                                    <PieChart>
                                        <Pie
                                            data={[
                                                { name: "Sea", value: filteredVendors.filter(v => getVendorModes(v).includes("Sea")).length, fill: "var(--color-Sea)" },
                                                { name: "Air", value: filteredVendors.filter(v => getVendorModes(v).includes("Air")).length, fill: "var(--color-Air)" },
                                                { name: "Courier", value: filteredVendors.filter(v => getVendorModes(v).includes("Courier")).length, fill: "var(--color-Courier)" },
                                                { name: "3PL", value: filteredVendors.filter(v => getVendorModes(v).includes("3PL")).length, fill: "var(--color-3PL)" }
                                            ].filter(d => d.value > 0)}
                                            dataKey="value"
                                            nameKey="name"
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={60}
                                            outerRadius={80}
                                        />
                                        <ChartTooltip content={<ChartTooltipContent />} />
                                        <ChartLegend content={<ChartLegendContent />} />
                                    </PieChart>
                                </ChartContainer>
                            </div>

                            {/* Chart 2: Inquiry Status Pipeline */}
                            <div className="bg-card rounded-card border border-border p-6">
                                <h3 className="text-label text-foreground mb-4">Inquiry Status Pipeline</h3>
                                <ChartContainer
                                    config={{
                                        count: { label: "Count", color: "var(--chart-1)" }
                                    }}
                                    className="h-[300px] w-full"
                                >
                                    <BarChart data={[
                                        { status: "Draft", count: 12 },
                                        { status: "Published", count: 8 },
                                        { status: "Bidding", count: 15 },
                                        { status: "Evaluating", count: 5 },
                                        { status: "Awarded", count: 20 }
                                    ]}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="status" />
                                        <YAxis />
                                        <ChartTooltip content={<ChartTooltipContent />} />
                                        <ChartLegend content={<ChartLegendContent />} />
                                        <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                                    </BarChart>
                                </ChartContainer>
                            </div>
                        </div>

                        <DataTable
                            title="ExportVendorMasterData"
                            empty="No approved export vendors"
                            loading={loading}
                            headers={["Vendor ID", "Vendor", "Company", "Email", "Modes", "Coverage", "Approved"]}
                            rows={filteredVendors.map((vendor) => [
                                vendor.vendorId || "-",
                                <button key={vendor.id} type="button" className="font-semibold text-primary" onClick={() => setSelectedVendor(vendor)}>{vendor.vendorName}</button>,
                                vendor.companyName || "-",
                                vendor.email,
                                getVendorModes(vendor).join(", ") || "-",
                                vendor.registrationData?.serviceCapabilities?.geographicCoverage || "-",
                                fmt(vendor.approvedAt || vendor.createdAt),
                            ])}
                        />
                    </>
                )}

                {activeTab === "inquiry" && (
                    <InquiryDashboardSection />
                )}
            </main>

            {selectedVendor && (
                <Modal title="Export Vendor Master Details" subtitle={`${selectedVendor.vendorName} / ${selectedVendor.vendorId || "-"}`} onClose={() => setSelectedVendor(null)} action={<button type="button" onClick={() => handlePrintVendor(selectedVendor)} className={primaryButtonClass}><Printer className="h-4 w-4" /> Print Form</button>}>
                    <div className="grid gap-3 @lg:grid-cols-3">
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
                    <ReviewTable title="D. Experience Details (if you have any experience in project)" rows={selectedVendor.registrationData?.experience || []} />
                    <ReviewTable title="E. Financials" rows={selectedVendor.registrationData?.financial || []} />
                    <ReviewTable title="F. Key Personnel" rows={selectedVendor.registrationData?.personnel || []} />
                    <ReviewSection title="G. Compliance" data={selectedVendor.registrationData?.compliance} />
                    
                    <div className="mt-8 pt-4 border-t border-border">
                        <ActivityTimeline recordId={selectedVendor.vendorId} />
                    </div>
                </Modal>
            )}

            {selectedRegistration && (
                <Modal title="Vendor Onboarding Form Review" subtitle={`${selectedRegistration.vendorName} / ${selectedRegistration.vendorEmail}`} onClose={() => setSelectedRegistration(null)}>
                    <div className="grid gap-3 @lg:grid-cols-3">
                        <InfoField label="Submitted" value={fmt(selectedRegistration.submittedAt)} />
                        <InfoField label="Source Inquiry" value={selectedRegistration.sourceInquiryId} />
                    </div>
                    <ReviewSection title="A. Company Profile" data={selectedRegistration.companyProfile} />
                    <ReviewSection title="B. Bank Details" data={selectedRegistration.bankDetails} />
                    <ReviewSection title="C. Service Capabilities" data={selectedRegistration.serviceCapabilities} />
                    <ReviewTable title="D. Experience Details (if you have any experience in project)" rows={selectedRegistration.experience || []} />
                    <ReviewTable title="E. Financials" rows={selectedRegistration.financial || []} />
                    <ReviewTable title="F. Key Personnel" rows={selectedRegistration.personnel || []} />
                    <ReviewSection title="G. Compliance" data={selectedRegistration.compliance} />
                    <div>
                        <label className={labelClass}>Review Remarks</label>
                        <textarea value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} rows={3} className={inputClass} placeholder="Add notes before approval or rejection" />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                        <button type="button" className={mutedButtonClass} onClick={() => setSelectedRegistration(null)}>Close</button>
                        {(selectedRegistration.revisionCount || 0) > 0 && (
                            <button type="button" className={mutedButtonClass} onClick={() => fetchRevisions(selectedRegistration.id)}>
                                View {selectedRegistration.revisionCount} Revision{selectedRegistration.revisionCount === 1 ? '' : 's'}
                            </button>
                        )}
                        <button type="button" className="inline-flex items-center gap-2 rounded-field border border-warn/30 bg-card px-4 py-2 text-body font-semibold text-warn hover:bg-warn-soft" onClick={() => setShowRequestRevisionModal(true)}>
                            <AlertCircle className="h-4 w-4" /> Request Revision
                        </button>
                        <button type="button" className="inline-flex items-center gap-2 rounded-field border border-crit/30 bg-card px-4 py-2 text-body font-semibold text-crit hover:bg-crit-soft" onClick={() => rejectRegistration(selectedRegistration.id, reviewRemarks)}>
                            <XCircle className="h-4 w-4" /> Reject
                        </button>
                        <button type="button" className={primaryButtonClass} onClick={() => approveRegistration(selectedRegistration.id)}>
                            <CheckCircle2 className="h-4 w-4" /> Approve into Master
                        </button>
                    </div>
                </Modal>
            )}

            {showRevisionsModal && (
                <Modal title="Revision History" subtitle="Previous iterations of this vendor application" onClose={() => setShowRevisionsModal(false)}>
                    <div className="space-y-6">
                        {vendorRevisions.map((rev) => (
                            <div key={rev.id} className="border border-border rounded-field p-4">
                                <h3 className="font-semibold text-primary mb-2">Revision {rev.revisionNumber}</h3>
                                <div className="grid gap-2 text-body text-foreground mb-4">
                                    <p><strong>Submitted:</strong> {fmt(rev.submittedAt)}</p>
                                    <p><strong>Reviewed:</strong> {fmt(rev.reviewedAt)} by {rev.reviewedBy}</p>
                                    <p><strong>Rejection Remarks:</strong> {rev.remarks}</p>
                                </div>
                                <ReviewSection title="Company Profile (Historical)" data={rev.companyProfile} />
                                <ReviewSection title="Bank Details (Historical)" data={rev.bankDetails} />
                            </div>
                        ))}
                        {vendorRevisions.length === 0 && (
                            <p className="text-muted-foreground">No revisions found.</p>
                        )}
                    </div>
                    <div className="flex justify-end pt-4">
                        <button type="button" className={mutedButtonClass} onClick={() => setShowRevisionsModal(false)}>Close</button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

const convertToCm = (val: number | string, unit: string): number => {
    const num = parseFloat(String(val)) || 0;
    switch (unit?.toLowerCase()) {
        case 'm':
        case 'meter':
            return num * 100;
        case 'mm':
        case 'millimeter':
            return num * 0.1;
        case 'inch':
        case 'inches':
        case 'in':
            return num * 2.54;
        case 'foot':
        case 'feet':
        case 'ft':
            return num * 30.48;
        case 'yard':
        case 'yd':
            return num * 91.44;
        case 'cm':
        case 'centimeter':
        default:
            return num;
    }
};

const calculateRowCbm = (row: any): number => {
    const lengthCm = convertToCm(row.length, row.unit);
    const widthCm = convertToCm(row.width, row.unit);
    const heightCm = convertToCm(row.height, row.unit);
    const pkgs = parseFloat(String(row.noOfPackages)) || 0;
    return (lengthCm * widthCm * heightCm * pkgs) / 1000000;
};

function CreateInquiryModal({
    isOpen,
    onClose,
    onSubmit,
}: {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: InquiryData, vendorIds: string[], vendorEmails: string[]) => void;
}) {
    const emptyRow = { containerType: '', qty: '', tareWt: '', cargoWt: '', commodity: '', temperature: '', specialReq: '' };
    const emptyDimRow = { noOfPackages: '', length: '', width: '', height: '', unit: 'cm', cbm: '' };
    const [vendors, setVendors] = useState<any[]>([]);
    const [vendorModeFilter, setVendorModeFilter] = useState("All");
    const [selectedVendors, setSelectedVendors] = useState<string[]>([]);
    const [selectedVendorEmails, setSelectedVendorEmails] = useState<string[]>([]);
    const [containerRows, setContainerRows] = useState([{ ...emptyRow }]);
    const [dimensionRows, setDimensionRows] = useState([{ ...emptyDimRow }]);
    const [selectedFormType, setSelectedFormType] = useState<'OCEAN_FREIGHT' | 'PACKING_LABELLING_WH_RFQ' | 'AIR_FREIGHT'>('OCEAN_FREIGHT');

    const containerRef = useRef<HTMLFormElement>(null);
    useFormNavigation(containerRef);

    // RFQ-specific state
    const emptyRfqSectionA = { inquiryRefNo: '', shipmentReference: '', warehouseType: '', purpose: '', serviceType: '', validityRequiredTill: '' };
    const emptyRfqSectionB = { commodityDescription: '', totalQuantity: '', unit: '', grossWeight: '', grossWeightUnit: 'KG', dimensions: '', packingMaterial: [] as string[], ispm15Compliance: '', unPackagingCode: '', exportDestination: '', specialPackingInstructions: [] as string[], specialPackingInstructionsOther: '' };
    const emptyRfqSectionC = { labelType: '', labelSize: '', labelMaterial: '', totalLabels: '', labelsPerPackage: '', colors: [] as string[], barcodeRequired: '', complianceMarks: [] as string[], labelContentDetails: '' };
    const emptyRfqSectionD = { totalArea: '', totalVolume: '', approxWeight: '', approxWeightUnit: 'KG', noOfPackages: '', storageDurationFrom: '', storageDurationTo: '', cargoNature: '', temperatureRequirement: '', stackingAllowed: '' };
    const [rfqData, setRfqData] = useState({ sectionA: { ...emptyRfqSectionA }, sectionB: { ...emptyRfqSectionB }, sectionC: { ...emptyRfqSectionC }, sectionD: { ...emptyRfqSectionD } });

    // AIR FREIGHT-specific state
    const emptyAirSectionA = { inquiryRefNo: '', serviceType: '', direction: '', serviceLevel: '', preferredAirline: '', awbPrefix: '', iataAgentCode: '', validityRequiredTill: '' };
    const emptyAirSectionB = { commodityDescription: '', noOfPackages: '', totalGrossWeight: '', totalGrossWeightUnit: 'KG', largestPiece: '', largestPieceUnit: 'KG', totalVolume: '', chargeableWeight: '', chargeableWeightUnit: 'KG', dimensions: '', cargoNature: '', dgClassification: '', unitBasis: '' };
    const emptyAirSectionC = { airportOfOrigin: '', airportOfDestination: '', placeOfReceipt: '', placeOfDelivery: '', preferredFlightDate: '', requiredDeliveryDate: '', connections: '', transitTime: '' };
    const [airData, setAirData] = useState({ sectionA: { ...emptyAirSectionA }, sectionB: { ...emptyAirSectionB }, sectionC: { ...emptyAirSectionC } });

    const emptyForm: InquiryData = {
        referenceNumber: '',
        formType: 'OCEAN_FREIGHT',
        sectionA: { inquiryRefNo: '', serviceType: '', carrierName: '', serviceContractRef: '', freightMode: '', validityRequiredTill: '', shipmentDirection: '' },
        sectionB: { placeOfReceipt: '', placeOfDelivery: '', portOfLoading: '', portOfDischarge: '', cfsOrigin: '', cfsDestination: '', preferredRoute: '', preferredEtd: '', requiredEta: '', transshipment: '', incoterm: '', preferredShippingLine: '' } as any,
        sectionC: { commodityDescription: '', hsCode: '', totalNetWeight: '', totalNetWeightUnit: 'KG', totalGrossWeight: '', totalGrossWeightUnit: 'KG', totalVolume: '', noOfPackages: '', packageType: '', cargoNature: '', dgClass: '', stackable: '', cargoClass: '' } as any,
    };
    const [formData, setFormData] = useState<InquiryData>(emptyForm);

    useEffect(() => {
        if (!isOpen) return;
        const loadVendors = async () => {
            try {
                const response: any = await exportHeadApi.getVendorMaster({
                    limit: 100,
                    mode: vendorModeFilter === "All" ? undefined : vendorModeFilter
                });
                if (response?.success) setVendors(response.data || []);
            } catch {
                notify.error('Failed to load vendors for inquiry.');
            }
        };
        loadVendors();
    }, [isOpen, vendorModeFilter]);

    useEffect(() => {
        const total = dimensionRows.reduce((sum, row) => sum + calculateRowCbm(row), 0);
        setFormData((f) => ({
            ...f,
            sectionC: {
                ...f.sectionC,
                totalVolume: total > 0 ? total.toFixed(4) : '',
            } as any
        }));
    }, [dimensionRows]);

    const handleVendorToggle = (vendorId: string, vendorEmail: string) => {
        const isSelected = selectedVendors.includes(vendorId);
        if (isSelected) {
            setSelectedVendors(selectedVendors.filter((id) => id !== vendorId));
            setSelectedVendorEmails(selectedVendorEmails.filter((email) => email !== vendorEmail));
            return;
        }
        setSelectedVendors([...selectedVendors, vendorId]);
        setSelectedVendorEmails([...selectedVendorEmails, vendorEmail]);
    };

    const resetForm = () => {
        setFormData(emptyForm);
        setContainerRows([{ ...emptyRow }]);
        setDimensionRows([{ ...emptyDimRow }]);
        setSelectedVendors([]);
        setSelectedVendorEmails([]);
        setRfqData({ sectionA: { ...emptyRfqSectionA }, sectionB: { ...emptyRfqSectionB }, sectionC: { ...emptyRfqSectionC }, sectionD: { ...emptyRfqSectionD } });
        setAirData({ sectionA: { ...emptyAirSectionA }, sectionB: { ...emptyAirSectionB }, sectionC: { ...emptyAirSectionC } });
        setSelectedFormType('OCEAN_FREIGHT');
    };

    const setA = (field: string, value: string) => setFormData((f) => ({ ...f, sectionA: { ...f.sectionA, [field]: value } }));
    const setB = (field: string, value: string) => setFormData((f) => ({ ...f, sectionB: { ...f.sectionB, [field]: value } }));
    const setC = (field: string, value: string) => setFormData((f) => ({ ...f, sectionC: { ...f.sectionC, [field]: value } }));
    const updateRow = (i: number, field: string, value: string) => setContainerRows((rows) => rows.map((r, idx) => idx === i ? { ...r, [field]: value } : r));
    const setRfqA = (field: string, value: string) => setRfqData((d) => ({ ...d, sectionA: { ...d.sectionA, [field]: value } }));
    const setRfqB = (field: string, value: string) => setRfqData((d) => ({ ...d, sectionB: { ...d.sectionB, [field]: value } }));
    const setRfqC = (field: string, value: string) => setRfqData((d) => ({ ...d, sectionC: { ...d.sectionC, [field]: value } }));
    const setRfqD = (field: string, value: string) => setRfqData((d) => ({ ...d, sectionD: { ...d.sectionD, [field]: value } }));

    const setAirA = (field: string, value: string) => setAirData((d) => ({ ...d, sectionA: { ...d.sectionA, [field]: value } }));
    const setAirB = (field: string, value: string) => setAirData((d) => ({ ...d, sectionB: { ...d.sectionB, [field]: value } }));
    const setAirC = (field: string, value: string) => setAirData((d) => ({ ...d, sectionC: { ...d.sectionC, [field]: value } }));

    const updateDimensionRow = (i: number, field: string, val: string) => {
        setDimensionRows((prev) => prev.map((r, idx) => {
            if (idx !== i) return r;
            const updated = { ...r, [field]: val };
            const rowCbm = calculateRowCbm(updated);
            updated.cbm = rowCbm > 0 ? rowCbm.toFixed(4) : '';
            return updated;
        }));
    };

    if (!isOpen) return null;

    const sA = formData.sectionA as any;
    const sB = formData.sectionB as any;
    const sC = formData.sectionC as any;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="max-h-[95vh] w-full max-w-6xl overflow-y-auto rounded-card bg-card shadow-overlay">
                <div className="sticky top-0 z-10 flex items-center justify-between bg-primary px-6 py-4 text-primary-foreground">
                    <h2 className="text-section font-semibold">Create New Inquiry</h2>
                    <button onClick={onClose} className="text-page-title text-primary-foreground hover:text-muted-foreground/50">x</button>
                </div>
                <form
                    ref={containerRef}
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (selectedVendors.length === 0) { notify.error('Please select at least one vendor.'); return; }
                        if (selectedFormType === 'PACKING_LABELLING_WH_RFQ') {
                            onSubmit({ ...formData, formType: 'PACKING_LABELLING_WH_RFQ', sectionA: rfqData.sectionA as any, sectionB: rfqData.sectionB as any, sectionC: rfqData.sectionC as any, sectionD: rfqData.sectionD as any } as any, selectedVendors, selectedVendorEmails);
                        } else if (selectedFormType === 'AIR_FREIGHT') {
                            onSubmit({ ...formData, formType: 'AIR_FREIGHT', sectionA: airData.sectionA as any, sectionB: airData.sectionB as any, sectionC: airData.sectionC as any } as any, selectedVendors, selectedVendorEmails);
                        } else {
                            onSubmit({ ...formData, sectionC: { ...formData.sectionC, containerRequirements: containerRows, dimensionRows } as any }, selectedVendors, selectedVendorEmails);
                        }
                        resetForm();
                        onClose();
                    }}
                    className="p-6 space-y-6"
                >
                    {/* FORM TYPE SELECTOR */}
                    <div>
                        <label className="mb-1 block text-label text-muted-foreground">Form / Inquiry Type</label>
                        <div className="flex gap-3">
                            {[
                                { value: 'OCEAN_FREIGHT', label: 'Ocean Freight Inquiry' },
                                { value: 'PACKING_LABELLING_WH_RFQ', label: 'Packing, Labelling & Warehouse RFQ' },
                                { value: 'AIR_FREIGHT', label: 'Air Freight Inquiry' },
                            ].map((opt) => (
                                <label key={opt.value} className={`flex flex-1 cursor-pointer items-center gap-2 rounded-field border px-4 py-3 text-body font-semibold transition-colors ${selectedFormType === opt.value ? 'border-primary bg-primary/5 text-primary' : 'border-border bg-card text-muted-foreground hover:border-border'}`}>
                                    <input type="radio" name="formType" value={opt.value} checked={selectedFormType === opt.value} onChange={() => setSelectedFormType(opt.value as any)} className="accent-primary" />
                                    {opt.label}
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* ─── OCEAN FREIGHT SECTIONS ───────────────────────────────────── */}
                    {selectedFormType === 'OCEAN_FREIGHT' && (<>
                        {/* A. INQUIRY DETAILS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">A. INQUIRY DETAILS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <input type="text" placeholder="Inquiry Ref. No. (auto-generated)" value={sA.inquiryRefNo || ''} disabled className={inputClass + ' bg-muted text-muted-foreground cursor-not-allowed'} />
                                <input type="text" placeholder="Service Type (Inquiry Type)" value={sA.serviceType || ''} onChange={(e) => setA('serviceType', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="Carrier Name" value={sA.carrierName || ''} onChange={(e) => setA('carrierName', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="Service Contract Ref." value={sA.serviceContractRef || ''} onChange={(e) => setA('serviceContractRef', e.target.value)} className={inputClass} />
                                <select value={sA.freightMode || ''} onChange={(e) => setA('freightMode', e.target.value)} className={inputClass}>
                                    <option value="">Select Freight Mode</option>
                                    <option value="OCEAN(FCL)">OCEAN(FCL)</option>
                                    <option value="OCEAN(LCL)">OCEAN(LCL)</option>
                                    <option value="Road Transport">Road Transport</option>
                                    <option value="Rail Transport">Rail Transport</option>
                                </select>
                                <div><label className="block text-caption text-muted-foreground mb-1">Validity Required Till</label><DateInput value={sA.validityRequiredTill || ''} onChange={(e) => setA('validityRequiredTill', e.target.value)} className={inputClass} /></div>
                                <input type="text" placeholder="Shipment Direction" value={sA.shipmentDirection || ''} onChange={(e) => setA('shipmentDirection', e.target.value)} className={`col-span-2 ${inputClass}`} />
                            </div>
                        </div>

                        {/* B. ROUTING DETAILS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">B. ROUTING DETAILS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <PortSearchInput value={sB.placeOfReceipt || ''} onChange={(v) => setB('placeOfReceipt', v)} placeholder="Place of Receipt" className={inputClass} />
                                <PortSearchInput value={sB.placeOfDelivery || ''} onChange={(v) => setB('placeOfDelivery', v)} placeholder="Place of Delivery" className={inputClass} />
                                <PortSearchInput value={sB.portOfLoading || ''} onChange={(v) => setB('portOfLoading', v)} placeholder="Port of Loading (POL)" className={inputClass} />
                                <PortSearchInput value={sB.portOfDischarge || ''} onChange={(v) => setB('portOfDischarge', v)} placeholder="Port of Discharge (POD)" className={inputClass} />
                                <input type="text" placeholder="CFS of Origin" value={sB.cfsOrigin || ''} onChange={(e) => setB('cfsOrigin', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="CFS of Destination" value={sB.cfsDestination || ''} onChange={(e) => setB('cfsDestination', e.target.value)} className={inputClass} />
                                <PortSearchInput value={sB.preferredRoute || ''} onChange={(v) => setB('preferredRoute', v)} placeholder="Preferred Route (Via)" className={`col-span-2 ${inputClass}`} />
                                <div><label className="block text-caption text-muted-foreground mb-1">Preferred ETD</label><DateInput value={sB.preferredEtd || ''} onChange={(e) => setB('preferredEtd', e.target.value)} className={inputClass} /></div>
                                <div><label className="block text-caption text-muted-foreground mb-1">Required ETA</label><DateInput value={sB.requiredEta || ''} onChange={(e) => setB('requiredEta', e.target.value)} className={inputClass} /></div>
                                <select value={sB.transshipment || ''} onChange={(e) => setB('transshipment', e.target.value)} className={inputClass}>
                                    <option value="">Transshipment</option>
                                    <option value="Yes">Yes</option>
                                    <option value="No">No</option>
                                </select>
                                <IncotermInput value={sB.incoterm || ''} onChange={(v) => setB('incoterm', v)} className={inputClass} />
                                <ShippingLineInput value={sB.preferredShippingLine || ''} onChange={(v) => setB('preferredShippingLine', v)} className={`col-span-2 ${inputClass}`} />
                            </div>
                        </div>

                        {/* C. CARGO & CONTAINER DETAILS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">C. CARGO {"&"} CONTAINER DETAILS</h3>
                            <div className="grid grid-cols-2 gap-3 mb-4">
                                <textarea placeholder="1. Commodity Description" value={sC.commodityDescription || ''} onChange={(e) => setC('commodityDescription', e.target.value)} rows={2} className={`col-span-2 ${inputClass}`} />
                                <HsCodeSearchInput value={sC.hsCode || ''} onChange={(v) => setC('hsCode', v)} className={inputClass} />
                                <div className="flex gap-2">
                                    <input type="text" placeholder="3. Total Net Weight" value={sC.totalNetWeight || ''} onChange={(e) => setC('totalNetWeight', e.target.value)} onBlur={(e) => setC('totalNetWeight', formatIntegerWithTwoDecimals(e.target.value))} className={inputClass} />
                                    <select value={sC.totalNetWeightUnit || 'KG'} onChange={(e) => setC('totalNetWeightUnit', e.target.value)} className="rounded-field border border-border px-2 py-2 text-body focus:border-primary/90 focus:outline-none w-32 shrink-0 bg-card">
                                        <option value="KG">KG</option>
                                        <option value="Gram">Gram</option>
                                        <option value="Ton">Ton</option>
                                        <option value="Pound (lb)">Pound (lb)</option>
                                        <option value="Ounce (oz)">Ounce (oz)</option>
                                    </select>
                                </div>
                                <div className="flex gap-2">
                                    <input type="text" placeholder="4. Total Gross Weight" value={sC.totalGrossWeight || ''} onChange={(e) => setC('totalGrossWeight', e.target.value)} onBlur={(e) => setC('totalGrossWeight', formatIntegerWithTwoDecimals(e.target.value))} className={inputClass} />
                                    <select value={sC.totalGrossWeightUnit || 'KG'} onChange={(e) => setC('totalGrossWeightUnit', e.target.value)} className="rounded-field border border-border px-2 py-2 text-body focus:border-primary/90 focus:outline-none w-32 shrink-0 bg-card">
                                        <option value="KG">KG</option>
                                        <option value="Gram">Gram</option>
                                        <option value="Ton">Ton</option>
                                        <option value="Pound (lb)">Pound (lb)</option>
                                        <option value="Ounce (oz)">Ounce (oz)</option>
                                    </select>
                                </div>
                                <input type="text" placeholder="5. Total Volume (CBM)" value={sC.totalVolume || ''} onChange={(e) => setC('totalVolume', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="6. No. of Packages" value={sC.noOfPackages || ''} onChange={(e) => setC('noOfPackages', e.target.value)} className={inputClass} />
                                <PackageTypeSelect value={sC.packageType || ''} onChange={(v) => setC('packageType', v)} className={inputClass} />
                                <select value={sC.cargoNature || ''} onChange={(e) => setC('cargoNature', e.target.value)} className={inputClass}>
                                    <option value="">8. Cargo Nature</option>
                                    {['Dry', 'Liquid', 'Gas', 'Solid Bulk', 'Packaged', 'Containerized', 'Loose', 'Palletized', 'Bagged', 'Crated', 'Drummed', 'Bundled', 'Refrigerated', 'Frozen', 'Temperature Controlled', 'Perishable', 'Non-Perishable', 'Fragile', 'Hazardous', 'Non-Hazardous', 'Flammable', 'Explosive', 'Corrosive', 'Toxic', 'Radioactive', 'Oversized', 'Heavy Lift', 'High Value', 'Moisture Sensitive', 'Dusty', 'Odorous', 'Hygroscopic', 'Livestock', 'Project Cargo'].map((nature) => (
                                        <option key={nature} value={nature}>{nature}</option>
                                    ))}
                                </select>
                                <select value={sC.dgClass || ''} onChange={(e) => setC('dgClass', e.target.value)} className={inputClass}>
                                    <option value="">9. DG Class (if applicable)</option>
                                    {[
                                        'Non-DG',
                                        'Class 1 - Explosives',
                                        'Class 2.1 - Flammable Gases',
                                        'Class 2.2 - Non-Flammable, Non-Toxic Gases',
                                        'Class 2.3 - Toxic Gases',
                                        'Class 3 - Flammable Liquids',
                                        'Class 4.1 - Flammable Solids',
                                        'Class 4.2 - Spontaneously Combustible',
                                        'Class 4.3 - Dangerous When Wet',
                                        'Class 5.1 - Oxidizing Substances',
                                        'Class 5.2 - Organic Peroxides',
                                        'Class 6.1 - Toxic Substances',
                                        'Class 6.2 - Infectious Substances',
                                        'Class 7 - Radioactive Material',
                                        'Class 8 - Corrosive Substances',
                                        'Class 9 - Miscellaneous Dangerous Goods'
                                    ].map((dg) => (
                                        <option key={dg} value={dg}>{dg}</option>
                                    ))}
                                </select>
                                <select value={sC.stackable || ''} onChange={(e) => setC('stackable', e.target.value)} className={inputClass}>
                                    <option value="">10. Stackable</option>
                                    <option value="Yes">Yes</option>
                                    <option value="No">No</option>
                                </select>
                                <select value={sC.cargoClass || ''} onChange={(e) => setC('cargoClass', e.target.value)} className={inputClass}>
                                    <option value="">11. Cargo Class</option>
                                    {['General Cargo', 'Containerized Cargo', 'Dry Bulk Cargo', 'Liquid Bulk Cargo', 'Break Bulk Cargo', 'Project Cargo', 'Heavy Lift Cargo', 'Ro-Ro (Roll-on/Roll-off) Cargo', 'Refrigerated Cargo (Reefer)', 'Dangerous Goods (DG)', 'Hazardous Cargo', 'Oversized Cargo', 'Out of Gauge (OOG) Cargo', 'Livestock Cargo', 'Perishable Cargo', 'Pharmaceutical Cargo', 'Military Cargo', 'Valuable Cargo', 'Waste Cargo', 'Transshipment Cargo'].map((cls) => (
                                        <option key={cls} value={cls}>{cls}</option>
                                    ))}
                                </select>
                            </div>
                            {/* Dimensions Table */}
                            <p className="text-caption font-semibold text-primary underline mt-4 mb-2">Dimensions</p>
                            <div className="overflow-x-auto border border-border rounded">
                                <table className="w-full text-caption">
                                    <thead>
                                        <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                                            {['S.No.', 'No. of Packages', 'Length', 'Width', 'Height', 'Unit', 'CBM', ''].map((h) => (
                                                <th key={h} className="px-2 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {dimensionRows.map((row, i) => (
                                            <tr key={i} className={i % 2 === 0 ? 'bg-primary/5/30' : 'bg-card'}>
                                                <td className="px-2 py-1 text-muted-foreground/70 text-center">{i + 1}</td>
                                                {(['noOfPackages', 'length', 'width', 'height'] as const).map((field) => (
                                                    <td key={field} className="px-1 py-1">
                                                        <input value={row[field]} onChange={(e) => updateDimensionRow(i, field, e.target.value)} className="w-full rounded border border-border px-2 py-1 text-caption focus:border-primary/90 focus:outline-none" />
                                                    </td>
                                                ))}
                                                <td className="px-1 py-1">
                                                    <select value={row.unit || 'cm'} onChange={(e) => updateDimensionRow(i, 'unit', e.target.value)} className="w-full rounded border border-border px-1 py-1 text-caption focus:border-primary/90 focus:outline-none">
                                                        <option value="mm">mm</option>
                                                        <option value="cm">cm</option>
                                                        <option value="m">m</option>
                                                        <option value="ft">Feet (ft)</option>
                                                        <option value="yd">Yard (yd)</option>
                                                        <option value="in">Inches (in)</option>
                                                    </select>
                                                </td>
                                                <td className="px-1 py-1 font-semibold text-foreground vertical-middle">
                                                    {row.cbm || '0.0000'}
                                                </td>
                                                <td className="px-1 py-1 text-center">
                                                    <button type="button" onClick={() => setDimensionRows(dimensionRows.filter((_, idx) => idx !== i))} className="text-crit hover:text-crit">&#x2715;</button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <button type="button" onClick={() => setDimensionRows([...dimensionRows, { ...emptyDimRow }])} className="mt-2 inline-flex items-center gap-1 rounded border border-primary px-3 py-1 text-caption font-semibold text-primary hover:bg-primary/90 hover:text-primary-foreground">+ Add Row</button>

                            {/* Container / Unit Requirements Table */}
                            <p className="text-caption font-semibold text-primary underline mt-4 mb-2">Container / Unit Requirements</p>
                            <div className="overflow-x-auto border border-border rounded">
                                <table className="w-full text-caption">
                                    <thead>
                                        <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                                            {['S.No.', 'Container Type', 'Qty', 'Container Tare Wt (kg)', 'Cargo Wt (kg)', 'Commodity', 'Temperature', 'Special Req.', ''].map((h) => (
                                                <th key={h} className="px-2 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {containerRows.map((row, i) => (
                                            <tr key={i} className={i % 2 === 0 ? 'bg-primary/5/30' : 'bg-card'}>
                                                <td className="px-2 py-1 text-muted-foreground/70 text-center">{i + 1}</td>
                                                {(['containerType', 'qty', 'tareWt', 'cargoWt', 'commodity', 'temperature', 'specialReq'] as const).map((field) => (
                                                    <td key={field} className="px-1 py-1">
                                                        {field === 'containerType' ? (
                                                            <ContainerTypeSelect
                                                                value={row[field]}
                                                                onChange={(v) => updateRow(i, field, v)}
                                                                compact={true}
                                                                className="w-full rounded border border-border px-2 py-1 text-caption"
                                                            />
                                                        ) : (
                                                            <input value={row[field]} onChange={(e) => updateRow(i, field, e.target.value)} className="w-full rounded border border-border px-2 py-1 text-caption focus:border-primary/90 focus:outline-none" />
                                                        )}
                                                    </td>
                                                ))}
                                                <td className="px-1 py-1 text-center">
                                                    <button type="button" onClick={() => setContainerRows(containerRows.filter((_, idx) => idx !== i))} className="text-crit hover:text-crit">&#x2715;</button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <button type="button" onClick={() => setContainerRows([...containerRows, { ...emptyRow }])} className="mt-2 inline-flex items-center gap-1 rounded border border-primary px-3 py-1 text-caption font-semibold text-primary hover:bg-primary/90 hover:text-primary-foreground">+ Add Row</button>
                        </div>


                    </>)}

                    {/* ─── PACKING, LABELLING & WAREHOUSE RFQ SECTIONS ─────────────── */}
                    {selectedFormType === 'PACKING_LABELLING_WH_RFQ' && (<>
                        {/* A. INQUIRY DETAILS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">A. INQUIRY DETAILS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <input type="text" placeholder="Inquiry Ref. No. (auto-generated)" disabled className={inputClass + ' bg-muted text-muted-foreground cursor-not-allowed col-span-2'} />
                                <input type="text" placeholder="Shipment Reference" value={rfqData.sectionA.shipmentReference} onChange={(e) => setRfqA('shipmentReference', e.target.value)} className={inputClass} />
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Warehouse Type</label>
                                    <select value={rfqData.sectionA.warehouseType} onChange={(e) => setRfqA('warehouseType', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Open Yard", "Covered Warehouse", "Bonded Warehouse", "Temperature Controlled", "Cold Storage", "Hazardous Cargo Warehouse", "Container Yard (CY)", "Distribution Center", "FTWZ", "3PL Warehouse"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Purpose</label>
                                    <select value={rfqData.sectionA.purpose} onChange={(e) => setRfqA('purpose', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Export Packing", "Import Storage", "Domestic Dispatch", "Transit Storage", "Project Cargo", "Temporary Storage", "Long Term Storage", "Consolidation", "Deconsolidation"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Service Type</label>
                                    <select value={rfqData.sectionA.serviceType} onChange={(e) => setRfqA('serviceType', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Packing", "Labelling", "Warehousing", "Transportation", "Crating", "Palletization", "VCI Packaging", "Export Compliance", "End-to-End Logistics"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Validity Required Till</label>
                                    <DateInput value={rfqData.sectionA.validityRequiredTill || ''} onChange={(e) => setRfqA('validityRequiredTill', e.target.value)} className={inputClass} />
                                </div>
                            </div>
                        </div>

                        {/* B. CARGO & PACKING SPECIFICATIONS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">B. CARGO &amp; PACKING SPECIFICATIONS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <textarea placeholder="Commodity Description" value={rfqData.sectionB.commodityDescription} onChange={(e) => setRfqB('commodityDescription', e.target.value)} rows={2} className={`col-span-2 ${inputClass}`} />
                                <input type="number" min="0" placeholder="Total Quantity" value={rfqData.sectionB.totalQuantity} onChange={(e) => setRfqB('totalQuantity', e.target.value)} className={inputClass} />
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Unit</label>
                                    <select value={rfqData.sectionB.unit} onChange={(e) => setRfqB('unit', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Nos", "Boxes", "Crates", "Pallets", "Cartons", "Bags", "Drums", "Containers", "Sets", "MT"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <input type="number" min="0" placeholder="Gross Weight (KG)" value={rfqData.sectionB.grossWeight} onChange={(e) => setRfqB('grossWeight', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="Dimensions (L × W × H in mm)" value={rfqData.sectionB.dimensions} onChange={(e) => setRfqB('dimensions', e.target.value)} className={inputClass} />
                                {/* Packing Material - multi-select chips */}
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Packing Material needed</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {["Wooden Box", "Wooden Crate", "Plywood Box", "Corrugated Box", "Pallet", "VCI Packaging", "Bubble Wrap", "Foam Padding", "Stretch Wrap", "Shrink Wrap", "Vacuum Packing", "HDPE Cover", "Metal Crate", "Export Packing"].map(opt => {
                                            const sel = (rfqData.sectionB.packingMaterial || []).includes(opt);
                                            return (
                                                <button key={opt} type="button" onClick={() => {
                                                    const cur = rfqData.sectionB.packingMaterial || [];
                                                    setRfqB('packingMaterial', (sel ? cur.filter((v: string) => v !== opt) : [...cur, opt]) as any);
                                                }} className={`rounded border px-2.5 py-1 text-caption font-medium transition-colors cursor-pointer ${sel ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:border-primary/90'}`}>{opt}</button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">ISPM-15 Compliance</label>
                                    <div className="flex gap-4 mt-2">
                                        {["Yes", "No", "Not Applicable"].map(opt => (
                                            <label key={opt} className="inline-flex items-center gap-1.5 text-body cursor-pointer">
                                                <input type="radio" name="ispm15" value={opt} checked={rfqData.sectionB.ispm15Compliance === opt} onChange={() => setRfqB('ispm15Compliance', opt)} className="accent-primary" />
                                                {opt}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                                <input type="text" placeholder="UN Packaging Code (if applicable)" value={rfqData.sectionB.unPackagingCode} onChange={(e) => setRfqB('unPackagingCode', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="Export Destination (Country)" value={rfqData.sectionB.exportDestination} onChange={(e) => setRfqB('exportDestination', e.target.value)} className={inputClass} />
                                {/* Special Packing Instructions - multi-select */}
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Special Packing Instructions</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {["Fragile", "Keep Dry", "This Side Up", "Stack Limit", "Shock Sensitive", "Temperature Sensitive", "Hazardous Material", "Center of Gravity Marking"].map(opt => {
                                            const sel = (rfqData.sectionB.specialPackingInstructions || []).includes(opt);
                                            return (
                                                <button key={opt} type="button" onClick={() => {
                                                    const cur = rfqData.sectionB.specialPackingInstructions || [];
                                                    setRfqB('specialPackingInstructions', (sel ? cur.filter((v: string) => v !== opt) : [...cur, opt]) as any);
                                                }} className={`rounded border px-2.5 py-1 text-caption font-medium transition-colors cursor-pointer ${sel ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:border-primary/90'}`}>{opt}</button>
                                            );
                                        })}
                                    </div>
                                    <input type="text" placeholder="Additional instructions..." value={rfqData.sectionB.specialPackingInstructionsOther || ''} onChange={(e) => setRfqB('specialPackingInstructionsOther', e.target.value)} className={`${inputClass} mt-2`} />
                                </div>
                            </div>
                        </div>

                        {/* C. LABELLING SPECIFICATIONS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">C. LABELLING SPECIFICATIONS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Label Type / Format</label>
                                    <select value={rfqData.sectionC.labelType} onChange={(e) => setRfqC('labelType', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Barcode Label", "QR Code Label", "Shipping Label", "Product Label", "Warning Label", "Hazard Label", "RFID Label", "Asset Tag", "Metal Tag", "Stencil Marking"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <input type="text" placeholder="Label Size (mm)" value={rfqData.sectionC.labelSize} onChange={(e) => setRfqC('labelSize', e.target.value)} className={inputClass} />
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Label Material</label>
                                    <select value={rfqData.sectionC.labelMaterial} onChange={(e) => setRfqC('labelMaterial', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Paper", "Vinyl", "Polyester", "Metal", "PVC", "Reflective", "Waterproof Synthetic"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <input type="number" min="0" placeholder="Total No. of Labels" value={rfqData.sectionC.totalLabels} onChange={(e) => setRfqC('totalLabels', e.target.value)} className={inputClass} />
                                <input type="number" min="0" placeholder="No. of Labels per Package" value={rfqData.sectionC.labelsPerPackage} onChange={(e) => setRfqC('labelsPerPackage', e.target.value)} className={inputClass} />
                                {/* Colors - multi-select */}
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Colors</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {["Black", "White", "Red", "Blue", "Green", "Yellow", "Orange", "Multi-color"].map(opt => {
                                            const sel = (rfqData.sectionC.colors || []).includes(opt);
                                            return (
                                                <button key={opt} type="button" onClick={() => {
                                                    const cur = rfqData.sectionC.colors || [];
                                                    setRfqC('colors', (sel ? cur.filter((v: string) => v !== opt) : [...cur, opt]) as any);
                                                }} className={`rounded border px-2.5 py-1 text-caption font-medium transition-colors cursor-pointer ${sel ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:border-primary/90'}`}>{opt}</button>
                                            );
                                        })}
                                    </div>
                                </div>
                                {/* Barcode Required - radio */}
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Barcode needed</label>
                                    <div className="flex gap-4 mt-2">
                                        {["Yes", "No"].map(opt => (
                                            <label key={opt} className="inline-flex items-center gap-1.5 text-body cursor-pointer">
                                                <input type="radio" name="barcodeRequired" value={opt} checked={rfqData.sectionC.barcodeRequired === opt} onChange={() => setRfqC('barcodeRequired', opt)} className="accent-primary" />
                                                {opt}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                                {/* Compliance Marks - multi-select */}
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Compliance Marks</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {["CE", "UL", "BIS", "RoHS", "ISO", "UN Certified", "FDA", "IP Rating", "ATEX"].map(opt => {
                                            const sel = (rfqData.sectionC.complianceMarks || []).includes(opt);
                                            return (
                                                <button key={opt} type="button" onClick={() => {
                                                    const cur = rfqData.sectionC.complianceMarks || [];
                                                    setRfqC('complianceMarks', (sel ? cur.filter((v: string) => v !== opt) : [...cur, opt]) as any);
                                                }} className={`rounded border px-2.5 py-1 text-caption font-medium transition-colors cursor-pointer ${sel ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:border-primary/90'}`}>{opt}</button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <textarea placeholder="Label Content Details" value={rfqData.sectionC.labelContentDetails} onChange={(e) => setRfqC('labelContentDetails', e.target.value)} rows={2} className={`col-span-2 ${inputClass}`} />
                            </div>
                        </div>

                        {/* D. STORAGE REQUIREMENTS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">D. STORAGE REQUIREMENTS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <input type="number" min="0" placeholder="Total Area Required (sq.ft.)" value={rfqData.sectionD.totalArea} onChange={(e) => setRfqD('totalArea', e.target.value)} className={inputClass} />
                                <input type="number" min="0" placeholder="Total Volume (CBM)" value={rfqData.sectionD.totalVolume} onChange={(e) => setRfqD('totalVolume', e.target.value)} className={inputClass} />
                                <input type="number" min="0" placeholder="Approx. Weight (MT)" value={rfqData.sectionD.approxWeight} onChange={(e) => setRfqD('approxWeight', e.target.value)} className={inputClass} />
                                <input type="number" min="0" placeholder="No. of Packages" value={rfqData.sectionD.noOfPackages} onChange={(e) => setRfqD('noOfPackages', e.target.value)} className={inputClass} />
                                {/* Storage Duration - from/to date range */}
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Storage Duration - From</label>
                                    <DateInput value={rfqData.sectionD.storageDurationFrom || ''} onChange={(e) => setRfqD('storageDurationFrom', e.target.value)} className={inputClass} />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Storage Duration - To</label>
                                    <DateInput value={rfqData.sectionD.storageDurationTo || ''} onChange={(e) => setRfqD('storageDurationTo', e.target.value)} className={inputClass} />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Cargo Nature</label>
                                    <select value={rfqData.sectionD.cargoNature} onChange={(e) => setRfqD('cargoNature', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["General Cargo", "Fragile", "Hazardous", "Heavy Lift", "ODC", "Perishable", "High Value", "Chemical", "Engineering Equipment"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Temperature Requirement</label>
                                    <select value={rfqData.sectionD.temperatureRequirement} onChange={(e) => setRfqD('temperatureRequirement', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Ambient", "Air Conditioned", "Cold Storage (2-8°C)", "Frozen (-20°C)", "Controlled Humidity"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Stacking Allowed</label>
                                    <div className="flex gap-4 mt-2">
                                        {["Yes", "No", "Limited Stacking"].map(opt => (
                                            <label key={opt} className="inline-flex items-center gap-1.5 text-body cursor-pointer">
                                                <input type="radio" name="stackingAllowed" value={opt} checked={rfqData.sectionD.stackingAllowed === opt} onChange={() => setRfqD('stackingAllowed', opt)} className="accent-primary" />
                                                {opt}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>


                    </>)}

                    {/* ─── AIR FREIGHT INQUIRY SECTIONS ────────────────────────────── */}
                    {selectedFormType === 'AIR_FREIGHT' && (<>
                        {/* A. INQUIRY DETAILS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">A. INQUIRY DETAILS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <input type="text" placeholder="Inquiry Ref. No. (auto-generated)" disabled
                                    className={inputClass + ' bg-muted text-muted-foreground cursor-not-allowed col-span-2'} />
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Direction</label>
                                    <select value={airData.sectionA.direction} onChange={(e) => setAirA('direction', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Export", "Import", "Cross Trade", "Domestic Air Cargo"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Service Type</label>
                                    <select value={airData.sectionA.serviceType} onChange={(e) => setAirA('serviceType', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Airport to Airport", "Door to Airport", "Airport to Door", "Door to Door", "Express", "Consolidation", "Charter Service"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Service Level</label>
                                    <select value={airData.sectionA.serviceLevel} onChange={(e) => setAirA('serviceLevel', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Standard", "Express", "Priority", "Deferred", "Next Flight Out (NFO)"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                {/* Preferred Airline - searchable datalist */}
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Preferred Airline</label>
                                    <input type="text" list="admin-airline-list"
                                        value={airData.sectionA.preferredAirline}
                                        onChange={(e) => setAirA('preferredAirline', e.target.value)}
                                        placeholder="Search or type airline..." className={inputClass} />
                                    <datalist id="admin-airline-list">
                                        {["Emirates SkyCargo", "Qatar Airways Cargo", "Lufthansa Cargo", "Singapore Airlines Cargo", "Air India Cargo", "Turkish Cargo", "Cathay Pacific Cargo", "Ethiopian Cargo", "FedEx", "DHL Aviation", "UPS Airlines"].map(o => <option key={o} value={o} />)}
                                    </datalist>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">AWB Prefix</label>
                                    <select value={airData.sectionA.awbPrefix} onChange={(e) => setAirA('awbPrefix', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["098 - Air India", "157 - Qatar Airways", "176 - Emirates", "020 - Lufthansa", "160 - Cathay Pacific", "Others"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">IATA Agent Code</label>
                                    <AirportSearchInput
                                        value={airData.sectionA.iataAgentCode}
                                        onChange={(v) => setAirA('iataAgentCode', v)}
                                        placeholder="Search IATA code (e.g. BOM, DEL)..."
                                        mode="iata"
                                        className={inputClass}
                                    />
                                </div>
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Validity Required Till</label>
                                    <DateInput value={airData.sectionA.validityRequiredTill}
                                        onChange={(e) => setAirA('validityRequiredTill', e.target.value)} className={inputClass} />
                                </div>
                            </div>
                        </div>

                        {/* B. AIR FREIGHT CARGO DETAILS */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">B. AIR FREIGHT CARGO DETAILS</h3>
                            <div className="grid grid-cols-2 gap-3">
                                {/* Commodity - searchable datalist */}
                                <div className="col-span-2">
                                    <label className="block text-caption text-muted-foreground mb-1">Commodity Description</label>
                                    <input type="text" list="commodity-list"
                                        value={airData.sectionB.commodityDescription}
                                        onChange={(e) => setAirB('commodityDescription', e.target.value)}
                                        placeholder="Select category or describe cargo..." className={inputClass} />
                                    <datalist id="commodity-list">
                                        {["Engineering Goods", "Machinery", "Electronics", "Automobile Parts", "Pharmaceuticals", "Chemicals", "Textile Products", "Perishables", "Dangerous Goods", "Live Animals", "General Cargo"].map(o => <option key={o} value={o} />)}
                                    </datalist>
                                </div>
                                <input type="number" min="0" placeholder="No. of Packages" value={airData.sectionB.noOfPackages}
                                    onChange={(e) => setAirB('noOfPackages', e.target.value)} className={inputClass} />
                                <input type="number" min="0" placeholder="Total Gross Weight (KG)" value={airData.sectionB.totalGrossWeight}
                                    onChange={(e) => setAirB('totalGrossWeight', e.target.value)} className={inputClass} />
                                <input type="number" min="0" placeholder="Largest Piece (KG)" value={airData.sectionB.largestPiece}
                                    onChange={(e) => setAirB('largestPiece', e.target.value)} className={inputClass} />
                                <input type="number" min="0" step="0.001" placeholder="Total Volume (CBM)" value={airData.sectionB.totalVolume}
                                    onChange={(e) => setAirB('totalVolume', e.target.value)} className={inputClass} />
                                <input type="number" min="0" step="0.01" placeholder="Chargeable Weight (KG) - auto or manual" value={airData.sectionB.chargeableWeight}
                                    onChange={(e) => setAirB('chargeableWeight', e.target.value)} className={inputClass} />
                                <input type="text" placeholder="Dimensions (L × W × H cm)" value={airData.sectionB.dimensions}
                                    onChange={(e) => setAirB('dimensions', e.target.value)} className={inputClass} />
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Unit Basis</label>
                                    <select value={airData.sectionB.unitBasis || ''} onChange={(e) => setAirB('unitBasis', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Per KG", "Per Shipment", "Per AWB", "Per Package", "Lump Sum"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Cargo Nature</label>
                                    <select value={airData.sectionB.cargoNature} onChange={(e) => setAirB('cargoNature', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["General Cargo", "Dangerous Goods (DG)", "Perishable", "Valuable Cargo", "Live Animals", "Heavy Lift", "Oversized Cargo", "Temperature Sensitive"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">DG Classification</label>
                                    <select value={airData.sectionB.dgClassification} onChange={(e) => setAirB('dgClassification', e.target.value)} className={inputClass}>
                                        <option value="">- Select (if applicable) -</option>
                                        {["Not Applicable", "Class 1 - Explosives", "Class 2 - Gases", "Class 3 - Flammable Liquids", "Class 4 - Flammable Solids", "Class 5 - Oxidizers", "Class 6 - Toxic / Infectious", "Class 7 - Radioactive", "Class 8 - Corrosives", "Class 9 - Miscellaneous"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* C. ROUTING & SCHEDULE */}
                        <div>
                            <h3 className="mb-3 border-b border-border pb-2 text-section text-foreground">C. ROUTING &amp; SCHEDULE</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Airport of Origin</label>
                                    <AirportSearchInput
                                        value={airData.sectionC.airportOfOrigin}
                                        onChange={(v) => setAirC('airportOfOrigin', v)}
                                        placeholder="Search origin airport (IATA, city)..."
                                        mode="airport"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Airport of Destination</label>
                                    <AirportSearchInput
                                        value={airData.sectionC.airportOfDestination}
                                        onChange={(v) => setAirC('airportOfDestination', v)}
                                        placeholder="Search destination airport (IATA, city)..."
                                        mode="airport"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Place of Receipt</label>
                                    <AirportSearchInput
                                        value={airData.sectionC.placeOfReceipt || ''}
                                        onChange={(v) => setAirC('placeOfReceipt', v)}
                                        placeholder="Search receipt airport / city..."
                                        mode="airport"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Place of Delivery</label>
                                    <AirportSearchInput
                                        value={airData.sectionC.placeOfDelivery || ''}
                                        onChange={(v) => setAirC('placeOfDelivery', v)}
                                        placeholder="Search delivery airport / city..."
                                        mode="airport"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Preferred Flight Date</label>
                                    <DateInput value={airData.sectionC.preferredFlightDate}
                                        onChange={(e) => setAirC('preferredFlightDate', e.target.value)} className={inputClass} />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Required Delivery Date</label>
                                    <DateInput value={airData.sectionC.requiredDeliveryDate}
                                        onChange={(e) => setAirC('requiredDeliveryDate', e.target.value)} className={inputClass} />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Connections (Via Airport)</label>
                                    <AirportSearchInput
                                        value={airData.sectionC.connections || ''}
                                        onChange={(v) => setAirC('connections', v)}
                                        placeholder="Search via / transit airport..."
                                        mode="airport"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-caption text-muted-foreground mb-1">Transit Time</label>
                                    <select value={airData.sectionC.transitTime || ''} onChange={(e) => setAirC('transitTime', e.target.value)} className={inputClass}>
                                        <option value="">- Select -</option>
                                        {["Same Day", "1 Day", "2-3 Days", "4-7 Days", "Flexible"].map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                            </div>
                        </div>


                    </>)}

                    {/* COMMON SELECT VENDORS SECTION */}
                    <div className="mt-6 border-t pt-6">
                        <div className="mb-3 flex items-center justify-between">
                            <h3 className="text-section text-foreground">Select vendors</h3>
                            <div className="flex items-center gap-2">
                                <label className="text-body font-medium text-foreground">Filter by Mode:</label>
                                <select
                                    value={vendorModeFilter}
                                    onChange={(e) => setVendorModeFilter(e.target.value)}
                                    className="rounded border border-border px-3 py-1 text-body focus:border-primary/90 focus:outline-none"
                                >
                                    <option value="All">All Types</option>
                                    {logisticsModes.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                                </select>
                            </div>
                        </div>
                        <div className="max-h-64 overflow-y-auto rounded border border-border bg-muted p-4">
                            {vendors.length === 0 ? (
                                <p className="text-muted-foreground">No vendors available for this filter.</p>
                            ) : (
                                <div className="space-y-2">
                                    {vendors.map((vendor) => (
                                        <label key={vendor.id} className="flex items-center">
                                            <input type="checkbox" checked={selectedVendors.includes(vendor.id)} onChange={() => handleVendorToggle(vendor.id, vendor.email)} className="h-4 w-4 text-primary" />
                                            <span className="ml-3 text-foreground font-medium">{vendor.vendorName} <span className="font-normal text-muted-foreground">({vendor.email})</span></span>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex gap-4 pt-4 pb-2">
                        <button type="submit" className="flex-1 rounded-button bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 transition-colors">Create {"&"} Send Inquiry</button>
                        <button type="button" onClick={onClose} className="flex-1 rounded-button bg-muted border border-border px-4 py-2 font-semibold text-foreground hover:bg-secondary transition-colors">Cancel</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════
   VIEW SUBMISSION MODAL - renders the full vendor-submitted form read-only
   ═══════════════════════════════════════════════════════════════════════════ */
const SField: React.FC<{ label: string; value?: any; wide?: boolean }> = ({ label, value, wide }) => (
    <div className={wide ? "col-span-2 @lg:col-span-4" : ""}>
        <p className="text-caption text-muted-foreground mb-0.5">{label}</p>
        <p className="text-body text-foreground font-medium break-words">
            {Array.isArray(value) ? value.join(", ") || "-" : (value ?? "-") === "" ? "-" : String(value ?? "-")}
        </p>
    </div>
);

const SSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="mb-5">
        <div className="bg-muted border border-border border-b-0 rounded-t px-4 py-2.5 text-label text-foreground mb-0">
            {title}
        </div>
        <div className="border border-t-0 border-border rounded-b p-4 grid grid-cols-2 gap-x-6 gap-y-3 @lg:grid-cols-4">
            {children}
        </div>
    </div>
);

const ChargeTable: React.FC<{ title: string; charges: any; heads: { sno: number; name: string }[]; extraCols?: string[] }> = ({
    title, charges, heads, extraCols = [],
}) => {
    if (!charges) return null;
    return (
        <div className="mb-5">
            <div className="bg-muted border border-border border-b-0 rounded-t px-4 py-2.5 text-label text-foreground">{title}</div>
            <div className="overflow-x-auto border border-t-0 border-border rounded-b">
                <table className="w-full text-caption">
                    <thead className="bg-muted">
                        <tr>
                            <th className="px-3 py-2 text-left font-semibold w-8">#</th>
                            <th className="px-3 py-2 text-left font-semibold">Charge Head</th>
                            {extraCols.map(c => <th key={c} className="px-3 py-2 text-left font-semibold">{c}</th>)}
                            <th className="px-3 py-2 text-left font-semibold">Currency</th>
                            <th className="px-3 py-2 text-left font-semibold">Rate (USD)</th>
                            <th className="px-3 py-2 text-left font-semibold">Rate (INR)</th>
                            <th className="px-3 py-2 text-left font-semibold">Amount</th>
                            <th className="px-3 py-2 text-left font-semibold">Remarks</th>
                        </tr>
                    </thead>
                    <tbody>
                        {heads.map((h, idx) => {
                            const row = charges[h.sno] || {};
                            return (
                                <tr key={h.sno} className={idx % 2 === 0 ? "bg-card" : "bg-muted"}>
                                    <td className="px-3 py-1.5 text-muted-foreground/70">{h.sno}</td>
                                    <td className="px-3 py-1.5 font-medium text-foreground">{h.name}</td>
                                    {extraCols.map(c => <td key={c} className="px-3 py-1.5 text-muted-foreground">{row[c.toLowerCase().replace(/ /g, '')] || row[c] || "-"}</td>)}
                                    <td className="px-3 py-1.5 text-muted-foreground">{row.currency || "-"}</td>
                                    <td className="px-3 py-1.5 text-muted-foreground">{row.rateUsd || row.rate || "-"}</td>
                                    <td className="px-3 py-1.5 text-muted-foreground">{row.rateInr || "-"}</td>
                                    <td className="px-3 py-1.5 text-muted-foreground">{row.amount || "-"}</td>
                                    <td className="px-3 py-1.5 text-muted-foreground italic">{row.remarks || "-"}</td>
                                </tr>
                            );
                        })}
                        {/* totals */}
                        {(charges.totalUsd || charges.totalInr || charges.totalAmount) && (
                            <tr className="bg-muted text-foreground">
                                <td className="px-3 py-2" colSpan={2 + extraCols.length}>TOTAL</td>
                                <td className="px-3 py-2">{charges.totalCurrency || "-"}</td>
                                <td className="px-3 py-2">{charges.totalUsd || "-"}</td>
                                <td className="px-3 py-2">{charges.totalInr || "-"}</td>
                                <td className="px-3 py-2">{charges.totalAmount || "-"}</td>
                                <td className="px-3 py-2"></td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const OceanChargeTable: React.FC<{ charges: any }> = ({ charges }) => {
    if (!charges) return null;
    const HEADS = [
        { sno: 1, name: "Base Ocean Freight" }, { sno: 2, name: "BAF" }, { sno: 3, name: "CAF" }, { sno: 4, name: "PSS" },
        { sno: 5, name: "GRI" }, { sno: 6, name: "EBS" }, { sno: 7, name: "LSS" }, { sno: 8, name: "THC - Origin" },
        { sno: 9, name: "THC - Destination" }, { sno: 10, name: "ISPS Charges" }, { sno: 11, name: "Documentation Fee" },
        { sno: 12, name: "BL Fee / Express BL Fee" }, { sno: 13, name: "Seal Charges" }, { sno: 14, name: "VGM Fee" },
        { sno: 15, name: "Container Deposit" }, { sno: 16, name: "Port / Congestion Surcharge" }, { sno: 17, name: "War Risk" },
        { sno: 18, name: "Piracy Surcharge" }, { sno: 19, name: "Equipment Repositioning" }, { sno: 20, name: "Low Water Surcharge" },
        { sno: 21, name: "CFS - Origin" }, { sno: 22, name: "CFS - Destination" }, { sno: 23, name: "Consolidation Fee" },
        { sno: 24, name: "De-consolidation Fee" }, { sno: 25, name: "Warehouse / Storage" }, { sno: 26, name: "Handling Charges" },
        { sno: 27, name: "Reefer Plug-in (per day)" }, { sno: 28, name: "Reefer Monitoring" }, { sno: 29, name: "ODC Surcharge" },
        { sno: 30, name: "Demurrage (per day)" }, { sno: 31, name: "Detention (per day)" }, { sno: 32, name: "Insurance" },
        { sno: 33, name: "Agency Fee" }, { sno: 34, name: "Inland - Door to Port" }, { sno: 35, name: "Inland - Port to Door" },
        { sno: 36, name: "Customs Clearance" }, { sno: 37, name: "Other Charges" },
    ];
    return (
        <div className="mb-5">
            <div className="bg-muted border border-border border-b-0 rounded-t px-4 py-2.5 text-label text-foreground">D. Rate Quotation</div>
            <div className="overflow-x-auto border border-t-0 border-border rounded-b">
                <table className="w-full text-caption">
                    <thead className="bg-muted">
                        <tr>
                            <th className="px-3 py-2 text-left font-semibold w-8">#</th>
                            <th className="px-3 py-2 text-left font-semibold">Charge Head</th>
                            <th className="px-3 py-2 text-left font-semibold">Currency</th>
                            <th className="px-3 py-2 text-left font-semibold">Rate</th>
                            <th className="px-3 py-2 text-left font-semibold">Container Type</th>
                            <th className="px-3 py-2 text-left font-semibold">Per Unit</th>
                            <th className="px-3 py-2 text-left font-semibold">Validity</th>
                            <th className="px-3 py-2 text-left font-semibold">Remarks</th>
                        </tr>
                    </thead>
                    <tbody>
                        {HEADS.map((h, idx) => {
                            const row = charges[h.sno] || {};
                            return (
                                <tr key={h.sno} className={idx % 2 === 0 ? "bg-card" : "bg-muted"}>
                                    <td className="px-3 py-1.5 text-muted-foreground/70">{h.sno}</td>
                                    <td className="px-3 py-1.5 font-medium text-foreground">{h.name}</td>
                                    <td className="px-3 py-1.5">{row.currency || "-"}</td>
                                    <td className="px-3 py-1.5 font-semibold">{row.rate || "-"}</td>
                                    <td className="px-3 py-1.5">{row.containerType || "-"}</td>
                                    <td className="px-3 py-1.5">{row.perUnit || "-"}</td>
                                    <td className="px-3 py-1.5">{row.validity || "-"}</td>
                                    <td className="px-3 py-1.5 italic text-muted-foreground">{row.remarks || "-"}</td>
                                </tr>
                            );
                        })}
                        {(charges.totalRate || charges.totalCurrency) && (
                            <tr className="bg-muted text-foreground">
                                <td className="px-3 py-2" colSpan={2}>TOTAL ESTIMATED COST</td>
                                <td className="px-3 py-2">{charges.totalCurrency || "-"}</td>
                                <td className="px-3 py-2">{charges.totalRate || "-"}</td>
                                <td className="px-3 py-2" colSpan={4}></td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const PLChargeTable: React.FC<{ title: string; charges: any; heads: { sno: number; name: string }[] }> = ({ title, charges, heads }) => {
    if (!charges) return null;
    return (
        <div className="mb-5">
            <div className="bg-muted border border-border border-b-0 rounded-t px-4 py-2.5 text-label text-foreground">{title}</div>
            <div className="overflow-x-auto border border-t-0 border-border rounded-b">
                <table className="w-full text-caption">
                    <thead className="bg-muted">
                        <tr>
                            <th className="px-3 py-2 text-left font-semibold w-8">#</th>
                            <th className="px-3 py-2 text-left font-semibold">Charge Head</th>
                            <th className="px-3 py-2 text-left font-semibold">Unit</th>
                            <th className="px-3 py-2 text-left font-semibold">Rate (INR)</th>
                            <th className="px-3 py-2 text-left font-semibold">Qty / Duration</th>
                            <th className="px-3 py-2 text-left font-semibold">Amount (INR)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {heads.map((h, idx) => {
                            const row = (charges.rows || charges)[h.sno] || charges[h.sno] || {};
                            return (
                                <tr key={h.sno} className={idx % 2 === 0 ? "bg-card" : "bg-muted"}>
                                    <td className="px-3 py-1.5 text-muted-foreground/70">{h.sno}</td>
                                    <td className="px-3 py-1.5 font-medium text-foreground">{h.name}</td>
                                    <td className="px-3 py-1.5">{row.unit || "-"}</td>
                                    <td className="px-3 py-1.5 font-semibold">{row.rate || "-"}</td>
                                    <td className="px-3 py-1.5">{row.qty || row.duration || "-"}</td>
                                    <td className="px-3 py-1.5 font-semibold">{row.amount || "-"}</td>
                                </tr>
                            );
                        })}
                        {charges.total && (
                            <tr className="bg-muted text-foreground">
                                <td className="px-3 py-2" colSpan={5}>TOTAL CHARGES (INR)</td>
                                <td className="px-3 py-2">{charges.total}</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

function ViewSubmissionModal({ submission, onClose, onApprove, onReject, onPrint }: {
    submission: any;
    onClose: () => void;
    onApprove: (id: string) => Promise<void> | void;
    onReject: (id: string, remarks: string) => Promise<void> | void;
    onPrint: (submission: any) => void;
}) {
    const [revisionRemarks, setRevisionRemarks] = useState("");
    const [showRevisionInput, setShowRevisionInput] = useState(false);
    const [acting, setActing] = useState(false);

    const formType: string = submission.inquiry?.formType || "OCEAN_FREIGHT";
    const inq = submission.inquiry || {};
    const sA = inq.sectionA || {};
    const sB = inq.sectionB || {};
    const sC = inq.sectionC || {};
    const sD_inq = inq.sectionD || {}; // inquiry sectionD (RFQ storage requirements)

    // vendor sections
    const sD = submission.sectionD || {};
    const sE = submission.sectionE || {};
    const sF = submission.sectionF || {};
    const sF1 = submission.sectionF1 || {};
    const sF2 = submission.sectionF2 || {};
    const sG = submission.sectionG || {};
    const sH = submission.sectionH || {};

    const statusBadge = submission.status === "APPROVED"
        ? "bg-good-soft text-good"
        : submission.status === "REJECTED"
            ? "bg-crit-soft text-crit"
            : "bg-primary/10 text-primary";

    const PL_CHARGES = [
        { sno: 1, name: "Packing Material Cost" }, { sno: 2, name: "Packing Labor Charges" }, { sno: 3, name: "ISPM-15 Treatment" },
        { sno: 4, name: "VCI Packaging" }, { sno: 5, name: "Custom Crating (ODC)" }, { sno: 6, name: "Palletization" },
        { sno: 7, name: "Shrink / Stretch Wrap" }, { sno: 8, name: "Foam Padding / Cushioning" }, { sno: 9, name: "Labelling - Material" },
        { sno: 10, name: "Labelling - Printing" }, { sno: 11, name: "Labelling - Application" }, { sno: 12, name: "Barcode Printing" },
        { sno: 13, name: "Metal Tag / Board Printing" }, { sno: 14, name: "Marking (Stenciling)" }, { sno: 15, name: "Quality Inspection" },
        { sno: 16, name: "Transportation (Door)" }, { sno: 17, name: "Other Charges" },
    ];
    const WH_CHARGES = [
        { sno: 1, name: "Storage Rent (sq.ft./month)" }, { sno: 2, name: "Storage Rent (CBM/month)" }, { sno: 3, name: "Handling In" },
        { sno: 4, name: "Handling Out" }, { sno: 5, name: "Loading / Unloading" }, { sno: 6, name: "Labor (per hour)" },
        { sno: 7, name: "Weighment / Measurement" }, { sno: 8, name: "Palletization" }, { sno: 9, name: "Shrink Wrapping" },
        { sno: 10, name: "Forklift Charges" }, { sno: 11, name: "Crane Charges (ODC)" }, { sno: 12, name: "Insurance (per month)" },
        { sno: 13, name: "Security Charges" }, { sno: 14, name: "Pest Control" }, { sno: 15, name: "Fire Fighting Surcharge" },
        { sno: 16, name: "Electricity Surcharge" }, { sno: 17, name: "Weekend / Holiday Surcharge" }, { sno: 18, name: "Overtime" },
        { sno: 19, name: "Documentation / EDI" }, { sno: 20, name: "Other Charges" },
    ];
    const AIR_CHARGES = [
        { sno: 1, name: "Air Freight Rate" }, { sno: 2, name: "Fuel Surcharge (FSC)" }, { sno: 3, name: "Security Surcharge (SSC)" },
        { sno: 4, name: "Screening Charges" }, { sno: 5, name: "AWB Fee" }, { sno: 6, name: "Documentation Charges" },
        { sno: 7, name: "THC - Origin" }, { sno: 8, name: "THC - Destination" }, { sno: 9, name: "Customs Clearance - Origin" },
        { sno: 10, name: "Customs Clearance - Destination" }, { sno: 11, name: "Warehousing / Storage" }, { sno: 12, name: "X-Ray / Screening" },
        { sno: 13, name: "DG Handling Fee" }, { sno: 14, name: "Live Animal Handling" }, { sno: 15, name: "Valuable Cargo Handling" },
        { sno: 16, name: "Perishable Handling" }, { sno: 17, name: "Oversize / Heavy Surcharge" }, { sno: 18, name: "Inland - Door to Airport" },
        { sno: 19, name: "Inland - Airport to Door" }, { sno: 20, name: "Insurance (CIP)" }, { sno: 21, name: "Airline Devanning / ULD" },
        { sno: 22, name: "Other Charges" },
    ];

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 overflow-y-auto py-6 px-4">
            <div className="w-full max-w-5xl rounded-card bg-card shadow-overlay">

                {/* ── Header ── */}
                <div className="bg-primary text-primary-foreground rounded-t-card px-6 py-4 flex items-center justify-between">
                    <div>
                        <h2 className="text-section font-semibold">Vendor Submission - {inq.referenceNumber || "-"}</h2>
                        <p className="text-caption opacity-70 mt-0.5">
                            {formType === "OCEAN_FREIGHT" ? "Ocean Freight Inquiry" : formType === "AIR_FREIGHT" ? "Air Freight Inquiry" : "Packing, Labelling & Warehouse RFQ"}
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className={`rounded-full px-3 py-1 text-caption font-semibold ${statusBadge}`}>{submission.status}</span>
                        <button onClick={() => onPrint(submission)} className="inline-flex items-center gap-1 rounded bg-card/10 px-3 py-1 text-caption font-semibold text-primary-foreground hover:bg-card/20">
                            <Printer className="h-3.5 w-3.5" /> Print
                        </button>
                        <button onClick={onClose} className="text-primary-foreground/70 hover:text-primary-foreground text-page-title leading-none">&times;</button>
                    </div>
                </div>

                <div className="p-6 space-y-1">

                    {/* ── Meta strip ── */}
                    <div className="flex flex-wrap gap-6 bg-muted rounded-field px-4 py-3 mb-4 text-body">
                        <div><span className="text-caption text-muted-foreground">Vendor</span><p className="font-semibold text-foreground">{submission.vendorEmail}</p></div>
                        <div><span className="text-caption text-muted-foreground">Submitted</span><p className="font-semibold text-foreground">{submission.submittedAt ? new Date(submission.submittedAt).toLocaleString("en-GB") : "-"}</p></div>
                        {submission.reviewedBy && <div><span className="text-caption text-muted-foreground">Reviewed By</span><p className="font-semibold text-foreground">{submission.reviewedBy}</p></div>}
                        {submission.remarks && <div><span className="text-caption text-muted-foreground">Remarks</span><p className="font-semibold text-warn">{submission.remarks}</p></div>}
                    </div>

                    {/* ════════ ADMIN-FILLED SECTIONS (inquiry data) ════════ */}
                    {/* Section A */}
                    <SSection title="A. Inquiry Details (Admin-Filled)">
                        <SField label="Ref. No." value={sA.inquiryRefNo} />
                        <SField label="Direction" value={sA.direction || sA.shipmentDirection} />
                        <SField label="Service Type" value={sA.serviceType} />
                        <SField label="Service Level" value={sA.serviceLevel} />
                        {formType === "OCEAN_FREIGHT" && <>
                            <SField label="Carrier Name" value={sA.carrierName} />
                            <SField label="Freight Mode" value={sA.freightMode} />
                            <SField label="Service Contract Ref." value={sA.serviceContractRef} />
                        </>}
                        {formType === "AIR_FREIGHT" && <>
                            <SField label="Preferred Airline" value={sA.preferredAirline} />
                            <SField label="AWB Prefix" value={sA.awbPrefix} />
                            <SField label="IATA Agent Code" value={sA.iataAgentCode} />
                        </>}
                        {formType === "PACKING_LABELLING_WH_RFQ" && <>
                            <SField label="Warehouse Type" value={sA.warehouseType} />
                            <SField label="Purpose" value={sA.purpose} />
                            <SField label="Shipment Reference" value={sA.shipmentReference} />
                        </>}
                        <SField label="Validity Required Till" value={sA.validityRequiredTill ? new Date(sA.validityRequiredTill).toLocaleDateString("en-GB") : "-"} />
                    </SSection>

                    {/* Section B */}
                    <SSection title="B. Cargo Details (Admin-Filled)">
                        <SField label="Commodity" value={sB.commodityDescription} wide />
                        {formType === "OCEAN_FREIGHT" && <>
                            <SField label="HS Code" value={sB.hsCode} />
                            <SField label="Net Weight (KG)" value={sB.totalNetWeight} />
                            <SField label="Gross Weight (KG)" value={sB.totalGrossWeight} />
                            <SField label="Volume (CBM)" value={sB.totalVolume} />
                            <SField label="Packages" value={sB.noOfPackages} />
                            <SField label="Package Type" value={sB.packageType} />
                            <SField label="Cargo Nature" value={sB.cargoNature} />
                            <SField label="DG Class" value={sB.dgClass} />
                            <SField label="Stackable" value={sB.stackable} />
                        </>}
                        {formType === "AIR_FREIGHT" && <>
                            <SField label="No. of Packages" value={sB.noOfPackages} />
                            <SField label="Gross Weight (KG)" value={sB.totalGrossWeight} />
                            <SField label="Largest Piece (KG)" value={sB.largestPiece} />
                            <SField label="Volume (CBM)" value={sB.totalVolume} />
                            <SField label="Chargeable Weight (KG)" value={sB.chargeableWeight} />
                            <SField label="Dimensions" value={sB.dimensions} />
                            <SField label="Cargo Nature" value={sB.cargoNature} />
                            <SField label="DG Classification" value={sB.dgClassification} />
                        </>}
                        {formType === "PACKING_LABELLING_WH_RFQ" && <>
                            <SField label="Quantity" value={sB.totalQuantity} />
                            <SField label="Unit" value={sB.unit} />
                            <SField label="Gross Weight (KG)" value={sB.grossWeight} />
                            <SField label="Dimensions" value={sB.dimensions} />
                            <SField label="Packing Material" value={sB.packingMaterial} />
                            <SField label="ISPM-15" value={sB.ispm15Compliance} />
                            <SField label="Export Destination" value={sB.exportDestination} />
                        </>}
                    </SSection>

                    {/* Section C */}
                    <SSection title="C. Routing / Schedule (Admin-Filled)">
                        {formType === "OCEAN_FREIGHT" && <>
                            <SField label="Place of Receipt" value={sC.placeOfReceipt} />
                            <SField label="Place of Delivery" value={sC.placeOfDelivery} />
                            <SField label="POL" value={sC.portOfLoading} />
                            <SField label="POD" value={sC.portOfDischarge} />
                            <SField label="Preferred ETD" value={sC.preferredEtd} />
                            <SField label="Required ETA" value={sC.requiredEta} />
                            <SField label="Incoterm" value={sC.incoterm} />
                            <SField label="Shipping Line" value={sC.preferredShippingLine} />
                        </>}
                        {formType === "AIR_FREIGHT" && <>
                            <SField label="Airport of Origin" value={sC.airportOfOrigin} />
                            <SField label="Airport of Destination" value={sC.airportOfDestination} />
                            <SField label="Place of Receipt" value={sC.placeOfReceipt} />
                            <SField label="Place of Delivery" value={sC.placeOfDelivery} />
                            <SField label="Preferred Flight Date" value={sC.preferredFlightDate ? new Date(sC.preferredFlightDate).toLocaleDateString("en-GB") : "-"} />
                            <SField label="Required Delivery Date" value={sC.requiredDeliveryDate ? new Date(sC.requiredDeliveryDate).toLocaleDateString("en-GB") : "-"} />
                            <SField label="Connections" value={sC.connections} />
                            <SField label="Transit Time" value={sC.transitTime} />
                        </>}
                        {formType === "PACKING_LABELLING_WH_RFQ" && <>
                            <SField label="Label Type" value={sC.labelType} />
                            <SField label="Label Material" value={sC.labelMaterial} />
                            <SField label="Label Size (mm)" value={sC.labelSize} />
                            <SField label="Total Labels" value={sC.totalLabels} />
                            <SField label="Labels per Package" value={sC.labelsPerPackage} />
                            <SField label="Colors" value={sC.colors} />
                            <SField label="Barcode needed" value={sC.barcodeRequired} />
                            <SField label="Compliance Marks" value={sC.complianceMarks} />
                        </>}
                    </SSection>

                    {/* RFQ Storage Requirements */}
                    {formType === "PACKING_LABELLING_WH_RFQ" && Object.keys(sD_inq).length > 0 && (
                        <SSection title="D. Storage Requirements (Admin-Filled)">
                            <SField label="Total Area (sq.ft.)" value={sD_inq.totalArea} />
                            <SField label="Volume (CBM)" value={sD_inq.totalVolume} />
                            <SField label="Approx. Weight (MT)" value={sD_inq.approxWeight} />
                            <SField label="No. of Packages" value={sD_inq.noOfPackages} />
                            <SField label="Storage From" value={sD_inq.storageDurationFrom ? new Date(sD_inq.storageDurationFrom).toLocaleDateString("en-GB") : "-"} />
                            <SField label="Storage To" value={sD_inq.storageDurationTo ? new Date(sD_inq.storageDurationTo).toLocaleDateString("en-GB") : "-"} />
                            <SField label="Cargo Nature" value={sD_inq.cargoNature} />
                            <SField label="Temperature" value={sD_inq.temperatureRequirement} />
                            <SField label="Stacking Allowed" value={sD_inq.stackingAllowed} />
                        </SSection>
                    )}

                    {/* ════════ VENDOR-FILLED SECTIONS ════════ */}

                    {/* Ocean Freight - D Rate Quotation table */}
                    {formType === "OCEAN_FREIGHT" && <OceanChargeTable charges={sD.charges} />}

                    {/* Ocean Freight - E Transit & Schedule */}
                    {formType === "OCEAN_FREIGHT" && (
                        <SSection title="E. Transit & Schedule (Vendor-Filled)">
                            <SField label="Vessel / Voyage" value={sE.vesselName} wide />
                            <SField label="ETD" value={sE.etd} />
                            <SField label="ETA" value={sE.eta} />
                            <SField label="Transit Time (Days)" value={sE.transitTimeDays} />
                            <SField label="Sailing Frequency" value={sE.sailingFrequency} />
                            <SField label="Transshipment" value={sE.transshipment} />
                            <SField label="Transshipment Port" value={sE.transshipmentPort} />
                            <SField label="Cutoff - Gate In" value={sE.cutoffGateIn} />
                            <SField label="Cutoff - Shipping Bill" value={sE.cutoffShippingBill} />
                            <SField label="Cutoff - SI" value={sE.cutoffSiInstructions} />
                            <SField label="Cutoff - VGM" value={sE.cutoffVgm} />
                        </SSection>
                    )}

                    {/* Ocean Freight - F Terms */}
                    {formType === "OCEAN_FREIGHT" && (
                        <SSection title="F. Terms & Conditions (Vendor-Filled)">
                            <SField label="Rate Validity" value={sF.rateValidity} />
                            <SField label="Payment Terms" value={sF.paymentTerms} />
                            <SField label="Free Days - Demurrage" value={sF.freeDaysDemurrage} />
                            <SField label="Free Days - Detention" value={sF.freeDaysDetention} />
                            <SField label="Special Conditions" value={sF.specialConditions} wide />
                        </SSection>
                    )}

                    {/* Ocean Freight - G Forwarder Details */}
                    {formType === "OCEAN_FREIGHT" && (
                        <SSection title="G. Freight Forwarder / NVOCC Details (Vendor-Filled)">
                            <SField label="Company" value={sG.companyName} />
                            <SField label="Contact Person" value={sG.contactPerson} />
                            <SField label="Designation" value={sG.designation} />
                            <SField label="Email" value={sG.email} />
                            <SField label="Phone" value={sG.phone} />
                            <SField label="Quote Ref. No." value={sG.quoteReferenceNo} />
                            <SField label="Service Contract Ref." value={sG.serviceContractRef} wide />
                        </SSection>
                    )}

                    {/* Air Freight - D Rate Quotation table */}
                    {formType === "AIR_FREIGHT" && (
                        <ChargeTable title="D. Air Freight Rate Quotation (Vendor-Filled)" charges={sD.charges} heads={AIR_CHARGES} />
                    )}

                    {/* Air Freight - E Flight & Schedule */}
                    {formType === "AIR_FREIGHT" && (
                        <SSection title="E. Flight & Schedule Details (Vendor-Filled)">
                            <SField label="Airline / Flight No." value={sE.airlineFlightNo} wide />
                            <SField label="AWB Prefix" value={sE.awbPrefix} />
                            <SField label="Chargeable Weight (KG)" value={sE.chargeableWeight} />
                            <SField label="Departure" value={sE.departure} />
                            <SField label="Arrival" value={sE.arrival} />
                            <SField label="Transit Time" value={sE.transitTime} />
                            <SField label="Connections" value={sE.connections} />
                            <SField label="Rate Validity" value={sE.rateValidity} />
                            <SField label="Dimensions" value={sE.dimensions} />
                        </SSection>
                    )}

                    {/* Air Freight - F Agent Details */}
                    {formType === "AIR_FREIGHT" && (
                        <SSection title="F. Air Freight Agent Details (Vendor-Filled)">
                            <SField label="Company" value={sF.companyName} />
                            <SField label="Contact Person" value={sF.contactPerson} />
                            <SField label="Phone" value={sF.phone} />
                            <SField label="Email" value={sF.email} />
                            <SField label="IATA Agent Code" value={sF.iataAgentCode} />
                            <SField label="Quote Ref. No." value={sF.quoteReferenceNo} />
                            <SField label="DG Shipment" value={sF.dgShipment} />
                            <SField label="Insurance Required" value={sF.insuranceRequired} />
                            <SField label="Customs Clearance" value={sF.customsRequired} />
                            <SField label="Screening Required" value={sF.screeningRequired} />
                            <SField label="Additional Services" value={sF.additionalServices} wide />
                            <SField label="Handling Requirements" value={sF.handlingRequirements} wide />
                        </SSection>
                    )}

                    {/* Air Freight - G Terms */}
                    {formType === "AIR_FREIGHT" && (
                        <SSection title="G. Terms & Conditions (Vendor-Filled)">
                            <SField label="Rate Validity" value={sG.rateValidity} />
                            <SField label="Payment Terms" value={sG.paymentTerms} />
                            <SField label="Free Storage Days" value={sG.freeStorageDays} />
                            <SField label="Service Level" value={sG.serviceLevel} />
                            <SField label="Special Conditions" value={sG.specialConditions} wide />
                        </SSection>
                    )}

                    {/* PL & WH - E Warehouse Facility */}
                    {formType === "PACKING_LABELLING_WH_RFQ" && (
                        <SSection title="E. Warehouse Facility Details (Vendor-Filled)">
                            <SField label="Warehouse Name & Address" value={sE.warehouseNameAddress} wide />
                            <SField label="Warehouse Type" value={sE.warehouseType} />
                            <SField label="Total Area (sq.ft.)" value={sE.totalArea} />
                            <SField label="Covered Area (sq.ft.)" value={sE.coveredArea} />
                            <SField label="Working Hours" value={sE.workingHours} />
                            <SField label="Quote Validity" value={sE.quoteValidity} />
                            <SField label="Lead Time (Days)" value={sE.leadTime} />
                            <SField label="CCTV Surveillance" value={sE.cctvSurveillance} />
                            <SField label="Fire Fighting System" value={sE.fireFightingSystem} />
                            <SField label="AEO Certified" value={sE.aeoCertified} />
                            <SField label="ISPS Compliant" value={sE.ispsCompliant} />
                            <SField label="Pest Control" value={sE.pestControl} />
                        </SSection>
                    )}

                    {/* PL & WH - F1 & F2 Charge Tables */}
                    {formType === "PACKING_LABELLING_WH_RFQ" && (
                        <>
                            <PLChargeTable title="F1. Packing & Labelling Charges (Vendor-Filled)" charges={sF1} heads={PL_CHARGES} />
                            <PLChargeTable title="F2. Warehouse Charges (Vendor-Filled)" charges={sF2} heads={WH_CHARGES} />
                        </>
                    )}

                    {/* PL & WH - G Vendor Details */}
                    {formType === "PACKING_LABELLING_WH_RFQ" && (
                        <SSection title="G. Vendor / Warehouse Details (Vendor-Filled)">
                            <SField label="Vendor Name" value={sG.vendorName} />
                            <SField label="Contact Person" value={sG.contactPerson} />
                            <SField label="Warehouse Name" value={sG.warehouseName} />
                            <SField label="Address" value={sG.address} wide />
                            <SField label="Total Area (sq.ft.)" value={sG.totalArea} />
                            <SField label="Pest Control" value={sG.pestControl} />
                            <SField label="ISPS Compliant" value={sG.ispsCompliant} />
                            <SField label="AEO Certified" value={sG.aeoCertified} />
                            <SField label="Working Hours" value={sG.workingHours} />
                            <SField label="CCTV Surveillance" value={sG.cctvSurveillance} />
                            <SField label="Fire Fighting System" value={sG.fireFightingSystem} />
                            <SField label="Quote Validity" value={sG.quoteValidity} />
                            <SField label="Lead Time (Days)" value={sG.leadTime} />
                        </SSection>
                    )}

                    {/* Section H - Approval & Authorization (all forms) */}
                    {(sH.requestedByName || sH.checkedByName || sH.approvedByName) && (
                        <SSection title="H. Approval & Authorization (Vendor-Filled)">
                            <SField label="Requested By" value={sH.requestedByName} />
                            <SField label="Req. Signature" value={sH.requestedBySignature} />
                            <SField label="Req. Date" value={sH.requestedByDate} />
                            <SField label="" value="" />
                            <SField label="Checked By" value={sH.checkedByName} />
                            <SField label="Chk. Signature" value={sH.checkedBySignature} />
                            <SField label="Chk. Date" value={sH.checkedByDate} />
                            <SField label="" value="" />
                            <SField label="Approved By" value={sH.approvedByName} />
                            <SField label="Appr. Signature" value={sH.approvedBySignature} />
                            <SField label="Appr. Date" value={sH.approvedByDate} />
                        </SSection>
                    )}

                    {/* ── Action bar ── */}
                    {submission.status === "SUBMITTED" && (
                        <div className="border-t border-border pt-4 space-y-3">
                            {showRevisionInput ? (
                                <div className="space-y-2">
                                    <label className="text-label text-muted-foreground">Revision Remarks <span className="text-crit">*</span></label>
                                    <textarea
                                        value={revisionRemarks}
                                        onChange={(e) => setRevisionRemarks(e.target.value)}
                                        rows={3}
                                        placeholder="Explain what needs to be corrected..."
                                        className="w-full rounded-field border border-border px-3 py-2 text-body focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20"
                                    />
                                    <div className="flex gap-2">
                                        <button
                                            onClick={async () => {
                                                if (!revisionRemarks.trim()) { notify.error("Please enter revision remarks."); return; }
                                                setActing(true);
                                                try {
                                                    await onReject(submission.id, revisionRemarks);
                                                    onClose();
                                                } catch {
                                                    notify.error("Failed to send for revision.");
                                                } finally {
                                                    setActing(false);
                                                }
                                            }}
                                            disabled={acting}
                                            className="flex-1 rounded-field bg-crit px-4 py-2.5 font-semibold text-primary-foreground hover:bg-crit disabled:opacity-60"
                                        >
                                            {acting ? "Sending..." : "Send for Revision"}
                                        </button>
                                        <button onClick={() => setShowRevisionInput(false)} className="rounded-field border border-border px-4 py-2.5 font-semibold text-muted-foreground hover:bg-muted">Cancel</button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex gap-3">
                                    <button
                                        onClick={async () => {
                                            setActing(true);
                                            try {
                                                await onApprove(submission.id);
                                                onClose();
                                            } catch {
                                                notify.error("Failed to approve submission.");
                                            } finally {
                                                setActing(false);
                                            }
                                        }}
                                        disabled={acting}
                                        className="flex-1 rounded-field bg-good px-4 py-2.5 font-semibold text-primary-foreground hover:bg-good/90 disabled:opacity-60"
                                    >
                                        {acting ? "Processing..." : "✓ Approve"}
                                    </button>
                                    <button
                                        onClick={() => setShowRevisionInput(true)}
                                        className="flex-1 rounded-field bg-crit px-4 py-2.5 font-semibold text-primary-foreground hover:bg-crit"
                                    >
                                        ✎ Request Revision
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {submission.status !== "SUBMITTED" && (
                        <div className="flex justify-end border-t border-border pt-4">
                            <button onClick={onClose} className="rounded-field border border-border px-5 py-2 font-semibold text-muted-foreground hover:bg-muted">Close</button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function InquiryDashboardSection() {
    const [inquiries, setInquiries] = useState<any[]>([]);
    const [activeInquiryTab, setActiveInquiryTab] = useState<"sent" | "submissions" | "archive" | "rejected">("sent");
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [loadingInquiry, setLoadingInquiry] = useState(false);
    const [selectedInquiry, setSelectedInquiry] = useState<string | null>(null);
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [viewingSubmission, setViewingSubmission] = useState<any | null>(null);
    const [archives, setArchives] = useState<any[]>([]);
    const [archiveSearch, setArchiveSearch] = useState("");
    const [selectedArchive, setSelectedArchive] = useState<any | null>(null);
    const [compareInquiryId, setCompareInquiryId] = useState("");
    const [deletingInquiry, setDeletingInquiry] = useState<any | null>(null);
    const [deleteReason, setDeleteReason] = useState("");
    const [rejectedSubmissions, setRejectedSubmissions] = useState<any[]>([]);

    const loadInquiries = async () => {
        try {
            setLoadingInquiry(true);
            const response: any = await inquiryApi.listInquiries({ limit: 50 });
            if (response?.success) setInquiries(response.data || []);
        } catch {
            notify.error("Failed to load inquiries.");
        } finally {
            setLoadingInquiry(false);
        }
    };

    useEffect(() => {
        loadInquiries();
    }, []);

    const loadArchives = async (search = archiveSearch) => {
        try {
            setLoadingInquiry(true);
            const response: any = await inquiryApi.listApprovedArchives({ limit: 50, search });
            if (response?.success) setArchives(response.data || []);
        } catch {
            notify.error("Failed to load approved inquiry archive.");
        } finally {
            setLoadingInquiry(false);
        }
    };

    const handleCreateInquiry = async (formData: InquiryData, vendorIds: string[], vendorEmails: string[]) => {
        try {
            setLoadingInquiry(true);
            const fType = (formData as any).formType || 'OCEAN_FREIGHT';
            const isRfq = fType === 'PACKING_LABELLING_WH_RFQ';
            const isAir = fType === 'AIR_FREIGHT';
            const payload: any = {
                formType: fType,
                vendorIds,
                vendorEmails,
            };
            if (isRfq) {
                payload.sectionA = (formData as any).sectionA;
                payload.sectionB = (formData as any).sectionB;
                payload.sectionC = (formData as any).sectionC;
                payload.sectionD = (formData as any).sectionD;
            } else if (isAir) {
                payload.sectionA = (formData as any).sectionA;
                payload.sectionB = (formData as any).sectionB;
                payload.sectionC = (formData as any).sectionC;
            } else {
                payload.sectionA = formData.sectionA;
                payload.sectionB = formData.sectionB;
                payload.sectionC = formData.sectionC;
            }
            const response: any = await inquiryApi.createInquiry(payload);
            if (response?.success) {
                notify.success(`Inquiry created and sent to ${vendorIds.length} vendor(s).`);
                await loadInquiries();
                setIsCreateModalOpen(false);
            }
        } catch (error: any) {
            notify.error(error?.message || "Failed to create inquiry.");
        } finally {
            setLoadingInquiry(false);
        }
    };
    const loadRejectedSubmissions = async () => {
        try {
            setLoadingInquiry(true);
            const response: any = await inquiryApi.listRejectedSubmissions({ limit: 50 });
            if (response?.success) setRejectedSubmissions(response.data || []);
        } catch {
            notify.error("Failed to load rejected submissions.");
        } finally {
            setLoadingInquiry(false);
        }
    };
    const handleViewSubmissions = async (inquiryId: string) => {
        try {
            setLoadingInquiry(true);
            const response: any = await inquiryApi.getInquirySubmissions(inquiryId);
            if (response?.success) {
                setSubmissions(response.data || []);
                setSelectedInquiry(inquiryId);
                setActiveInquiryTab("submissions");
            }
        } catch {
            notify.error("Failed to load inquiry submissions.");
        } finally {
            setLoadingInquiry(false);
        }
    };

    // Approve a vendor submission. Throws on failure so callers (e.g. the
    // ViewSubmissionModal) can react and show feedback instead of the modal
    // silently closing with nothing visible happening.
    const handleApprove = async (submissionId: string) => {
        try {
            const response: any = await inquiryApi.approveSubmission(submissionId);
            if (response?.success) {
                notify.success("Submission approved.");
                if (selectedInquiry) {
                    await handleViewSubmissions(selectedInquiry);
                }
                await loadArchives();
            } else {
                throw new Error(response?.message || "Approval failed.");
            }
        } catch (error: any) {
            notify.error(error?.message || "Failed to approve submission.");
            throw error;
        }
    };

    const handlePrintSubmission = (submission: any) => {
        printInquiryResponse({
            ...submission,
            referenceNumber: submission.inquiry?.referenceNumber,
            formType: submission.inquiry?.formType,
            inquiry: submission.inquiry,
            submission,
        });
    };

    const handlePrintArchive = (archive: any) => {
        printInquiryResponse({
            referenceNumber: archive.referenceNumber,
            formType: archive.formType,
            vendorEmail: archive.vendorEmail,
            vendorId: archive.vendorId,
            status: archive.approvalStatus,
            approvedAt: archive.approvedAt,
            reviewedBy: archive.approvedBy,
            inquiry: archive.inquirySnapshot,
            submission: archive.submissionSnapshot,
        });
    };

    const generateComparisonReport = (inquiry: any) => {
        if (!inquiry) {
            notify.error("Inquiry not found");
            return;
        }

        const reportData = {
            inquiryRefNo: inquiry.referenceNumber,
            formType: inquiry.formType,
            createdDate: inquiry.createdAt,
            commodity: inquiry.sectionB?.commodityDescription,
            quantity: inquiry.sectionC?.noOfPackages || inquiry.sectionB?.totalQuantity,
            weight: inquiry.sectionC?.totalGrossWeight,

            vendorComparisons: submissions.map(sub => ({
                vendorEmail: sub.vendorEmail,
                status: sub.status,
                quotedAmount: sub.sectionD?.charges?.total || sub.sectionF1?.total || sub.sectionF2?.total || sub.sectionE?.charges?.total,
                currency: sub.sectionD?.charges?.totalCurrency || "INR",
                paymentTerms: sub.sectionF?.paymentTerms || sub.sectionG?.paymentTerms,
                rateValidity: sub.sectionF?.rateValidity || sub.sectionG?.rateValidity,
                submittedDate: sub.submittedAt,
            })),
        };

        printInquiryResponse(reportData);
    };


    const handleDeleteInquiry = async () => {
        if (!deletingInquiry) return;
        if (!deleteReason.trim()) { notify.error("Please enter a deletion reason."); return; }
        try {
            await inquiryApi.deleteInquiry(deletingInquiry.id, deleteReason);
            notify.success("Inquiry deleted.");
            setDeletingInquiry(null);
            setDeleteReason("");
            await loadInquiries();
        } catch (error: any) {
            notify.error(error?.message || "Failed to delete inquiry.");
        }
    };

    // Reject / send a vendor submission back for revision. Throws on failure
    // so the modal can show feedback rather than closing silently.
    const handleReject = async (submissionId: string, remarks: string) => {
        if (!remarks.trim()) {
            notify.error("Please provide remarks for rejection.");
            throw new Error("Remarks required");
        }
        try {
            const response: any = await inquiryApi.rejectSubmission(submissionId, remarks);
            if (response?.success) {
                notify.success("Submission rejected and vendor notified to resubmit.");
                if (selectedInquiry) {
                    await handleViewSubmissions(selectedInquiry);
                }
            } else {
                throw new Error(response?.message || "Rejection failed.");
            }
        } catch (error: any) {
            notify.error(error?.message || "Failed to reject submission.");
            throw error;
        }
    };



    return (
        <>
            <Panel
                title="Inquiry Forms Management"
                action={<button onClick={() => setIsCreateModalOpen(true)} className={primaryButtonClass}>+ New Inquiry</button>}
            >
                <div className="flex justify-end"><Hint>Manage Ocean Freight, Air Freight and Packing, Labelling &amp; Warehouse RFQ inquiry workflows.</Hint></div>
            </Panel>

            <section className="overflow-hidden rounded-card border border-border bg-card">
                <div className="flex border-b border-border">
                    <button
                        onClick={() => setActiveInquiryTab("sent")}
                        className={`flex-1 px-6 py-4 text-center font-semibold ${activeInquiryTab === "sent" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}
                    >
                        Sent Inquiries ({inquiries.length})
                    </button>
                    <button
                        onClick={() => setActiveInquiryTab("submissions")}
                        disabled={!selectedInquiry}
                        className={`flex-1 px-6 py-4 text-center font-semibold ${activeInquiryTab === "submissions" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"
                            } ${!selectedInquiry ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                        Submissions ({submissions.length})
                    </button>
                    <button
                        onClick={() => { setActiveInquiryTab("archive"); loadArchives(); }}
                        className={`flex-1 px-6 py-4 text-center font-semibold ${activeInquiryTab === "archive" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}
                    >
                        Approved Archive ({archives.length})
                    </button>
                    <button
                        onClick={() => { setActiveInquiryTab("rejected"); loadRejectedSubmissions(); }}
                        className={`flex-1 px-6 py-4 text-center font-semibold ${activeInquiryTab === "rejected" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}
                    >
                        Rejected Submissions ({rejectedSubmissions.length})
                    </button>
                </div>

                {activeInquiryTab === "sent" && (
                    <div className="p-6">
                        {loadingInquiry ? (
                            <p className="py-8 text-center text-muted-foreground">Loading...</p>
                        ) : inquiries.length === 0 ? (
                            <p className="py-8 text-center text-muted-foreground">No inquiries created yet.</p>
                        ) : (
                            <div className="overflow-x-auto min-w-0">
                                <table className="w-full text-body">
                                    <thead className="bg-muted">
                                        <tr>
                                            <th className="px-4 py-2 text-left font-semibold">Reference</th>
                                            <th className="px-4 py-2 text-left font-semibold">Form Type</th>
                                            <th className="px-4 py-2 text-left font-semibold">Status</th>
                                            <th className="px-4 py-2 text-left font-semibold">Vendors</th>
                                            <th className="px-4 py-2 text-left font-semibold">Submissions</th>
                                            <th className="px-4 py-2 text-left font-semibold">Created</th>
                                            <th className="px-4 py-2 text-left font-semibold">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {inquiries.map((inquiry) => {
                                            const submittedCount = inquiry.vendorAssignments?.filter((va: any) => va.submission?.status === "SUBMITTED").length || 0;
                                            const formTypeBg =
                                                inquiry.formType === 'PACKING_LABELLING_WH_RFQ' ? 'bg-warn-soft text-warn' :
                                                    inquiry.formType === 'AIR_FREIGHT' ? 'bg-primary/10 text-primary' :
                                                        'bg-primary/10 text-primary';
                                            return (
                                                <tr key={inquiry.id} className="border-b hover:bg-muted">
                                                    <td className="px-4 py-3 font-semibold text-primary">{inquiry.referenceNumber}</td>
                                                    <td className="px-4 py-3"><span className={`rounded-full px-3 py-1 text-caption font-semibold ${formTypeBg}`}>{inquiryTypeLabel(inquiry.formType)}</span></td>
                                                    <td className="px-4 py-3"><span className="rounded-full bg-primary/10 px-3 py-1 text-body font-semibold text-primary">{inquiry.status}</span></td>
                                                    <td className="px-4 py-3">{inquiry.vendorAssignments?.length || 0}</td>
                                                    <td className="px-4 py-3">{submittedCount} of {inquiry.vendorAssignments?.length || 0}</td>
                                                    <td className="px-4 py-3 text-body text-muted-foreground">{new Date(inquiry.createdAt).toLocaleDateString("en-GB")}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <button onClick={() => handleViewSubmissions(inquiry.id)} className="font-semibold text-primary hover:underline">View Submissions</button>
                                                            {(inquiry.vendorAssignments?.filter((va: any) => va.submission?.status === "SUBMITTED" || va.submission?.status === "APPROVED").length > 0) && (
                                                                <button onClick={() => setCompareInquiryId(inquiry.id)} className="font-semibold text-primary hover:underline">Compare Quotations</button>
                                                            )}
                                                            <button onClick={() => { setDeletingInquiry(inquiry); setDeleteReason(""); }} className="inline-flex items-center gap-1 font-semibold text-crit hover:underline">
                                                                <Trash2 className="h-3.5 w-3.5" /> Delete
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {activeInquiryTab === "submissions" && (
                    <div className="p-6 space-y-5">
                        {loadingInquiry ? (
                            <p className="py-8 text-center text-muted-foreground">Loading...</p>
                        ) : submissions.length === 0 ? (
                            <p className="py-8 text-center text-muted-foreground">No submissions yet for this inquiry.</p>
                        ) : (
                            <>
                                {/* Submissions Table */}
                                <div className="overflow-x-auto rounded-field border border-border">
                                    <table className="w-full text-body">
                                        <thead className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                                            <tr>
                                                <th className="px-4 py-3 text-left font-semibold">Ref No.</th>
                                                <th className="px-4 py-3 text-left font-semibold">Vendor</th>
                                                <th className="px-4 py-3 text-left font-semibold">Status</th>
                                                <th className="px-4 py-3 text-left font-semibold">Submitted At</th>
                                                <th className="px-4 py-3 text-left font-semibold">Reviewed By</th>
                                                <th className="px-4 py-3 text-left font-semibold">Remarks</th>
                                                <th className="px-4 py-3 text-left font-semibold">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {submissions.map((submission, idx) => (
                                                <tr key={submission.id} className={`border-b hover:bg-muted ${idx % 2 === 0 ? 'bg-card' : 'bg-muted'}`}>
                                                    <td className="px-4 py-3 font-semibold text-primary whitespace-nowrap">{submission.inquiry?.referenceNumber || "-"}</td>
                                                    <td className="px-4 py-3 text-foreground">{submission.vendorEmail}</td>
                                                    <td className="px-4 py-3">
                                                        <span className={`rounded-full px-2.5 py-0.5 text-caption font-semibold ${submission.status === "APPROVED" ? "bg-good-soft text-good" : submission.status === "REJECTED" ? "bg-crit-soft text-crit" : "bg-primary/10 text-primary"}`}>
                                                            {submission.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{submission.submittedAt ? new Date(submission.submittedAt).toLocaleString("en-GB") : "-"}</td>
                                                    <td className="px-4 py-3 text-muted-foreground">{submission.reviewedBy || "-"}</td>
                                                    <td className="px-4 py-3 text-muted-foreground text-caption">{submission.remarks || "-"}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                onClick={() => setViewingSubmission(submission)}
                                                                className="text-caption font-semibold text-primary hover:underline"
                                                            >View Form</button>
                                                            <button
                                                                onClick={() => handlePrintSubmission(submission)}
                                                                className="text-caption font-semibold text-muted-foreground hover:underline"
                                                            >Print</button>
                                                            {submission.status === "SUBMITTED" && (<>
                                                                <button
                                                                    onClick={async () => { try { await handleApprove(submission.id); } catch {} }}
                                                                    className="text-caption font-semibold text-good hover:underline"
                                                                >Approve</button>
                                                                <button
                                                                    onClick={() => setViewingSubmission(submission)}
                                                                    className="text-caption font-semibold text-crit hover:underline"
                                                                >Revision</button>
                                                            </>)}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>


                            </>
                        )}
                    </div>
                )}

                {activeInquiryTab === "archive" && (
                    <div className="p-6">
                        {loadingInquiry ? (
                            <p className="py-8 text-center text-muted-foreground">Loading...</p>
                        ) : archives.length === 0 ? (
                            <p className="py-8 text-center text-muted-foreground">No approved archives.</p>
                        ) : (
                            <div className="overflow-x-auto min-w-0">
                                <table className="w-full text-body">
                                    <thead className="bg-muted">
                                        <tr>
                                            <th className="px-4 py-2 text-left font-semibold">Inquiry Ref</th>
                                            <th className="px-4 py-2 text-left font-semibold">Form Type</th>
                                            <th className="px-4 py-2 text-left font-semibold">Vendor Email</th>
                                            <th className="px-4 py-2 text-left font-semibold">Status</th>
                                            <th className="px-4 py-2 text-left font-semibold">Approved On</th>
                                            <th className="px-4 py-2 text-left font-semibold">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {archives.map((archive) => (
                                            <tr key={archive.id} className="border-b hover:bg-muted">
                                                <td className="px-4 py-3 font-semibold text-primary">{archive.referenceNumber || "-"}</td>
                                                <td className="px-4 py-3"><span className="rounded-full px-3 py-1 text-caption font-semibold bg-secondary text-foreground">{inquiryTypeLabel(archive.formType)}</span></td>
                                                <td className="px-4 py-3">{archive.vendorEmail}</td>
                                                <td className="px-4 py-3"><span className="rounded-full bg-good-soft px-3 py-1 text-body font-semibold text-good">{archive.approvalStatus}</span></td>
                                                <td className="px-4 py-3 text-body text-muted-foreground">{archive.approvedAt ? new Date(archive.approvedAt).toLocaleString("en-GB") : "-"}</td>
                                                <td className="px-4 py-3">
                                                    <button onClick={() => handlePrintArchive(archive)} className="flex items-center gap-1 font-semibold text-primary hover:underline">
                                                        <Printer className="h-4 w-4" /> Print PDF
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {activeInquiryTab === "rejected" && (
                    <div className="p-6">
                        {loadingInquiry ? (
                            <p className="py-8 text-center text-muted-foreground">Loading...</p>
                        ) : rejectedSubmissions.length === 0 ? (
                            <p className="py-8 text-center text-muted-foreground">No rejected submissions.</p>
                        ) : (
                            <div className="overflow-x-auto min-w-0">
                                <table className="w-full text-body">
                                    <thead className="bg-muted">
                                        <tr>
                                            <th className="px-4 py-2 text-left font-semibold">Inquiry Ref</th>
                                            <th className="px-4 py-2 text-left font-semibold">Vendor Email</th>
                                            <th className="px-4 py-2 text-left font-semibold">Rejection Reason</th>
                                            <th className="px-4 py-2 text-left font-semibold">Rejected On</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rejectedSubmissions.map((sub) => (
                                            <tr key={sub.id} className="border-b hover:bg-muted">
                                                <td className="px-4 py-3 font-semibold text-primary">{sub.inquiry?.referenceNumber || "-"}</td>
                                                <td className="px-4 py-3">{sub.vendorEmail}</td>
                                                <td className="px-4 py-3 text-body">{sub.remarks || "-"}</td>
                                                <td className="px-4 py-3 text-body text-muted-foreground">{new Date(sub.reviewedAt || sub.submittedAt).toLocaleString("en-GB")}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </section>

            <CreateInquiryModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onSubmit={handleCreateInquiry}
            />

            {viewingSubmission && (
                <ViewSubmissionModal
                    submission={viewingSubmission}
                    onClose={() => setViewingSubmission(null)}
                    onApprove={handleApprove}
                    onReject={handleReject}
                    onPrint={handlePrintSubmission}
                />
            )}

            {deletingInquiry && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-md rounded-card bg-card p-6 shadow-overlay">
                        <h3 className="text-section font-semibold text-foreground">Delete Inquiry</h3>
                        <p className="mt-2 text-body text-muted-foreground">This will soft delete {deletingInquiry.referenceNumber}. The record remains in audit history.</p>
                        <label className="mt-4 block text-label text-muted-foreground">Reason for Deletion</label>
                        <textarea value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} rows={3} className={`${inputClass} mt-1`} placeholder="Enter reason" />
                        <div className="mt-5 flex justify-end gap-3">
                            <button onClick={() => setDeletingInquiry(null)} className={mutedButtonClass}>Cancel</button>
                            <button onClick={handleDeleteInquiry} className="inline-flex items-center gap-2 rounded-field bg-crit px-4 py-2 text-body font-semibold text-primary-foreground hover:bg-crit">
                                <Trash2 className="h-4 w-4" /> Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {compareInquiryId && (
                <CompareQuotationsModal 
                    inquiry={inquiries.find(i => i.id === compareInquiryId)} 
                    onClose={() => setCompareInquiryId("")} 
                />
            )}
        </>
    );
}

function CompareSummary({ title, inquiry, submission }: { title: string; inquiry?: any; submission?: any }) {
    const sA = inquiry?.sectionA || {};
    const sB = inquiry?.sectionB || {};
    const sC = inquiry?.sectionC || {};
    const charges = submission?.sectionD?.charges || submission?.sectionF1 || submission?.sectionF2 || {};
    const total = charges?.total || Object.values(charges?.rows || charges || {}).reduce((sum: number, row: any) => {
        const amount = Number(String(row?.amount || "").replace(/[^0-9.-]/g, ""));
        return Number.isFinite(amount) ? sum + amount : sum;
    }, 0);

    if (!inquiry) {
        return <div className="rounded border border-dashed border-border bg-card p-3 text-caption text-muted-foreground">Select an inquiry to compare.</div>;
    }

    return (
        <div className="rounded border border-border bg-card p-3 text-caption">
            <p className="mb-2 font-semibold text-primary">{title}</p>
            <div className="space-y-1 text-foreground">
                <p><span className="font-semibold">Ref:</span> {inquiry.referenceNumber || sA.inquiryRefNo || "-"}</p>
                <p><span className="font-semibold">Service:</span> {sA.serviceType || sA.purpose || "-"}</p>
                <p><span className="font-semibold">Commodity:</span> {sB.commodityDescription || "-"}</p>
                <p><span className="font-semibold">Route:</span> {sC.portOfLoading || sC.airportOfOrigin || sB.placeOfReceipt || "-"} to {sC.portOfDischarge || sC.airportOfDestination || sB.placeOfDelivery || "-"}</p>
                <p><span className="font-semibold">Quoted Total:</span> {total || "-"}</p>
            </div>
        </div>
    );
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="rounded-card border border-border bg-card p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-section text-foreground">{title}</h2>
                {action}
            </div>
            {children}
        </section>
    );
}

function DataTable({ title, headers, rows, empty, loading }: { title: string; headers: string[]; rows: React.ReactNode[][]; empty: string; loading: boolean }) {
    return (
        <section className="overflow-hidden rounded-card border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 className="text-section text-foreground">{title}</h2>
                <span className="text-caption text-muted-foreground">{rows.length} total</span>
            </div>
            <div className="overflow-x-auto min-w-0">
                <Table>
                    <TableHeader>
                        <TableRow>{headers.map((header) => <TableHead key={header}>{header}</TableHead>)}</TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow><TableCell colSpan={headers.length} className="px-4 py-8 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                        ) : rows.length === 0 ? (
                            <TableRow><TableCell colSpan={headers.length} className="px-4 py-8 text-center text-muted-foreground">{empty}</TableCell></TableRow>
                        ) : rows.map((row, rowIndex) => (
                            <TableRow key={rowIndex}>
                                {row.map((cell, cellIndex) => <TableCell key={cellIndex} className="px-4 py-3 align-top whitespace-normal text-foreground">{cell}</TableCell>)}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </section>
    );
}



function Input({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (value: string) => void }) {
    return <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={inputClass} />;
}

function InfoField({ label, value }: { label: string; value?: React.ReactNode | null }) {
    return (
        <div>
            <span className={labelClass}>{label}</span>
            <p className="mt-1 text-body font-medium text-foreground">{value || "-"}</p>
        </div>
    );
}

function ReviewSection({ title, data }: { title: string; data?: Record<string, any> | null }) {
    const entries = Object.entries(data || {});
    return (
        <section className="rounded-card border border-border">
            <div className="border-b border-border bg-muted px-4 py-3">
                <h4 className="text-body font-semibold text-foreground">{title}</h4>
            </div>
            {entries.length === 0 ? (
                <p className="px-4 py-4 text-body text-muted-foreground/70">No information submitted.</p>
            ) : (
                <div className="grid gap-x-5 gap-y-4 p-4 @lg:grid-cols-2 @3xl:grid-cols-3">
                    {entries.map(([key, value]) => (
                        <InfoField key={key} label={prettifyKey(key)} value={displayValue(value)} />
                    ))}
                </div>
            )}
        </section>
    );
}

function ReviewTable({ title, rows }: { title: string; rows: any }) {
    const safeRows = Array.isArray(rows) ? rows : [];
    const headers = Array.from(new Set(safeRows.flatMap((row) => Object.keys(row || {}))));
    return (
        <section className="rounded-card border border-border">
            <div className="border-b border-border bg-muted px-4 py-3">
                <h4 className="text-body font-semibold text-foreground">{title}</h4>
            </div>
            {safeRows.length === 0 || headers.length === 0 ? (
                <p className="px-4 py-4 text-body text-muted-foreground/70">No information submitted.</p>
            ) : (
                <div className="overflow-x-auto min-w-0">
                    <Table>
                        <TableHeader>
                            <TableRow>{headers.map((header) => <TableHead key={header}>{prettifyKey(header)}</TableHead>)}</TableRow>
                        </TableHeader>
                        <TableBody>
                            {safeRows.map((row, i) => (
                                <TableRow key={i}>
                                    {headers.map((header) => (
                                        <TableCell key={header} className="px-4 py-3 whitespace-normal text-foreground">{displayValue(row[header])}</TableCell>
                                    ))}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </section>
    );
}

function Modal({ title, subtitle, onClose, action, children }: { title: string; subtitle?: string; onClose: () => void; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto p-0 gap-0">
                <DialogHeader className="flex-row items-start justify-between gap-3 space-y-0 border-b border-border px-6 py-4 pr-12 text-left">
                    <div>
                        <DialogTitle className="text-section">{title}</DialogTitle>
                        {subtitle && <p className="text-caption text-muted-foreground mt-0.5">{subtitle}</p>}
                    </div>
                    {action && <div className="flex items-center gap-3">{action}</div>}
                </DialogHeader>
                <div className="space-y-5 p-6">{children}</div>
            </DialogContent>
        </Dialog>
    );
}

function CompareQuotationsModal({ inquiry, onClose }: { inquiry: any, onClose: () => void }) {
    const submissions = (inquiry.vendorAssignments || [])
        .filter((va: any) => va.submission?.status === "SUBMITTED" || va.submission?.status === "APPROVED");

    const getChargesArray = (sub: any) => {
        if (!sub) return [];
        if (inquiry.formType === 'OCEAN_FREIGHT' || inquiry.formType === 'AIR_FREIGHT') return sub.sectionD?.charges || [];
        if (inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
            return [
                ...Object.values(sub.sectionF1?.charges || {}),
                ...Object.values(sub.sectionF2?.charges || {}),
                ...Object.values(sub.sectionF3?.charges || {})
            ];
        }
        return [];
    };

    let chargeHeads: string[] = [];
    if (inquiry.formType === 'OCEAN_FREIGHT') {
        chargeHeads = OCEAN_CHARGE_HEADS.map(h => h.name);
    } else if (inquiry.formType === 'AIR_FREIGHT') {
        chargeHeads = AIR_CHARGE_HEADS.map(h => h.name);
    } else if (inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
        chargeHeads = [
            ...PL_CHARGE_HEADS.map(h => h.name),
            ...WH_CHARGE_HEADS.map(h => h.name)
        ];
    } else {
        const allCharges = new Set<string>();
        submissions.forEach((va: any) => {
            const arr = getChargesArray(va.submission);
            Object.values(arr).forEach((ch: any) => {
                if (ch?.name) allCharges.add(ch.name);
            });
        });
        chargeHeads = Array.from(allCharges);
    }

    const rows = chargeHeads.map((name, idx) => {
        const rowRates = submissions.map((va: any) => {
            const sub = va.submission;
            const arr = getChargesArray(sub);
            let charge = Object.values(arr).find((ch: any) => ch?.name === name) as any;
            if (!charge && (inquiry.formType === 'OCEAN_FREIGHT' || inquiry.formType === 'AIR_FREIGHT')) {
                const sno = (idx + 1).toString();
                charge = (arr as any)[sno] || Object.values(arr).find((ch: any) => String(ch?.sno) === sno);
            } else if (!charge && inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
                if (idx < PL_CHARGE_HEADS.length) {
                    const sno = (idx + 1).toString();
                    charge = (sub?.sectionF1?.charges || {})[sno];
                } else {
                    const sno = (idx - PL_CHARGE_HEADS.length + 1).toString();
                    charge = (sub?.sectionF2?.charges || {})[sno];
                }
            }
            if (!charge) return null;
            return charge.rateInr ? parseFloat(charge.rateInr) : (charge.amount ? parseFloat(charge.amount) : null);
        });
        return { name, rates: rowRates };
    });

    const totalRates = submissions.map((va: any) => {
        const sub = va.submission;
        if (!sub) return null;
        let total = 0;
        if (inquiry.formType === 'OCEAN_FREIGHT' || inquiry.formType === 'AIR_FREIGHT') {
            let manualTotal = 0;
            if (sub.sectionD?.charges) {
                const charges = Array.isArray(sub.sectionD.charges) ? sub.sectionD.charges : Object.values(sub.sectionD.charges);
                manualTotal = charges.reduce((sum: number, ch: any) => {
                    const qty = parseFloat(ch?.qty || "0");
                    const rateInr = parseFloat(ch?.rateInr || ch?.amount || "0");
                    if (!isNaN(qty) && !isNaN(rateInr)) return sum + (qty * rateInr);
                    return sum;
                }, 0);
            }
            const parsedAmount = sub.sectionD?.totalAmount ? parseFloat(sub.sectionD.totalAmount) : NaN;
            total = !isNaN(parsedAmount) && parsedAmount > 0 ? parsedAmount : manualTotal;
        } else if (inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
            total = (sub.sectionF1?.totalAmount ? parseFloat(sub.sectionF1.totalAmount) : 0) +
                    (sub.sectionF2?.totalAmount ? parseFloat(sub.sectionF2.totalAmount) : 0) +
                    (sub.sectionF3?.totalAmount ? parseFloat(sub.sectionF3.totalAmount) : 0);
        }
        return total || null;
    });

    if (totalRates.some(r => r !== null)) {
        rows.push({ name: "TOTAL AMOUNT (INR)", rates: totalRates });
    }

    const getCellColor = (val: number | null, allVals: (number | null)[], isTotal: boolean = false, isEven: boolean = false) => {
        let baseClass = isEven ? "bg-card" : "bg-muted";
        if (val === null || isNaN(val)) return `${baseClass} text-muted-foreground/70 border-b border-border`;
        const validVals = allVals.filter(v => v !== null && !isNaN(v)) as number[];
        if (validVals.length === 0) return `${baseClass} text-foreground border-b border-border`;
        const min = Math.min(...validVals);
        const max = Math.max(...validVals);
        
        let colorClass = "";
        if (val === min) {
            colorClass = isEven ? "bg-gradient-to-b from-good/80 to-good text-primary-foreground" : "bg-gradient-to-b from-good to-good text-primary-foreground";
        } else if (val === max && max > min) {
            colorClass = isEven ? "bg-gradient-to-b from-crit/80 to-crit text-primary-foreground" : "bg-gradient-to-b from-crit to-crit text-primary-foreground";
        } else {
            colorClass = isEven ? "bg-gradient-to-b from-warn/80 to-warn text-primary-foreground" : "bg-gradient-to-b from-warn to-warn text-primary-foreground";
        }

        if (isTotal) {
            colorClass += " font-semibold text-body border-t-2 border-card z-10 relative";
        } else {
            colorClass += " font-semibold border-b border-card/30";
        }
        return colorClass;
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="flex max-h-[90vh] w-full max-w-7xl flex-col overflow-hidden rounded-card bg-card shadow-overlay">
                <div className="bg-primary p-6 text-primary-foreground flex justify-between items-center z-20">
                    <div>
                        <h2 className="text-page-title font-semibold tracking-wide">Quotation Comparison Matrix</h2>
                        <p className="mt-1 text-primary-foreground/60">Ref: {inquiry.referenceNumber}</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <button onClick={() => printComparisonReport(inquiry, submissions.map((v: any) => v.submission))} className="flex items-center gap-2 rounded bg-card/10 px-4 py-2 font-semibold text-primary-foreground hover:bg-card/20 transition-colors border border-card/20">
                            <Printer className="h-4 w-4" /> Export PDF
                        </button>
                        <button onClick={onClose} className="text-page-title leading-none text-primary-foreground/70 hover:text-primary-foreground transition-colors">&times;</button>
                    </div>
                </div>

                <div className="flex-1 overflow-auto bg-muted/50 p-6">
                    {submissions.length === 0 ? (
                        <div className="flex h-64 items-center justify-center text-muted-foreground font-medium bg-card rounded-field border border-dashed border-border">No submissions available for comparison.</div>
                    ) : (
                        <div className="rounded-card border border-border bg-card overflow-hidden">
                            <table className="w-full text-body text-left border-collapse">
                                <thead>
                                    <tr>
                                        <th className="sticky top-0 z-20 bg-muted px-5 py-4 font-semibold text-foreground border-b border-r w-1/3">Charge Head</th>
                                        {submissions.map((va: any, i: number) => (
                                            <th key={i} className="sticky top-0 z-20 bg-muted px-5 py-4 font-semibold text-foreground text-center border-b border-r">
                                                <div className="text-primary mb-1">{va.vendorName || `Vendor ${i + 1}`}</div>
                                                <div className="text-caption font-normal text-muted-foreground bg-card inline-block px-2 py-0.5 rounded border">ID: {va.vendorId.slice(0, 8)}...</div>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row, rIdx) => {
                                        const isTotal = row.name === "TOTAL AMOUNT (INR)";
                                        const rowBg = rIdx % 2 === 0 ? "bg-card" : "bg-muted";
                                        return (
                                            <tr key={rIdx} className={`${rowBg} ${isTotal ? 'border-t-2 border-border' : ''}`}>
                                                <td className={`px-5 py-3 border-r font-medium text-foreground align-middle ${isTotal ? 'font-semibold text-body bg-card z-10 relative' : 'border-b border-border'}`}>
                                                    {row.name}
                                                </td>
                                                {row.rates.map((rate, cIdx) => (
                                                    <td key={cIdx} className={`px-5 py-3 text-center border-r align-middle ${getCellColor(rate, row.rates, isTotal, rIdx % 2 === 0)}`}>
                                                        {rate !== null && !isNaN(rate) ? formatFinancialOrWeightValue(row.name, rate) : <span className="text-muted-foreground/70">-</span>}
                                                    </td>
                                                ))}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {submissions.length > 0 && (
                    <div className="bg-card border-t p-4 px-6 flex items-center justify-between text-body shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] relative z-20">
                        <div className="flex gap-6">
                            <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-gradient-to-b from-good/80 to-good"></div><span className="text-muted-foreground font-medium">Lowest Rate</span></div>
                            <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-gradient-to-b from-warn/80 to-warn"></div><span className="text-muted-foreground font-medium">Medium Rate</span></div>
                            <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-gradient-to-b from-crit/80 to-crit"></div><span className="text-muted-foreground font-medium">Highest Rate</span></div>
                        </div>
                        <button onClick={onClose} className="px-6 py-2 bg-primary text-primary-foreground rounded-field font-semibold hover:bg-primary/90 transition-colors">Close Comparison</button>
                    </div>
                )}
            </div>
        </div>
    );
}