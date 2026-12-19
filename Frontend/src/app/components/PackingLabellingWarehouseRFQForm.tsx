import React, { useState, useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { inquiryApi } from "../services/apiClient";
import { formatFinancialOrWeightValue, formatIntegerWithTwoDecimals } from "../utils/numberFormatting";

/* ─── Types ──────────────────────────────────────────────────────────────── */
interface FormData {
    sectionE: any;
    sectionF1: any;
    sectionF2: any;
    sectionG: any;
}

interface PackingLabellingWarehouseRFQFormProps {
    token: string;
    onSubmitSuccess?: () => void;
}

/* ─── Dropdown option lists ──────────────────────────────────────────────── */
const WAREHOUSE_TYPE_OPTIONS = [
    "Open Yard", "Covered Warehouse", "Bonded Warehouse", "Temperature Controlled",
    "Cold Storage", "Hazardous Cargo Warehouse", "Container Yard (CY)",
    "Distribution Center", "FTWZ", "3PL Warehouse",
];
const WORKING_HOURS_OPTIONS = ["24x7", "Day Shift", "Two Shift Operation", "Custom Hours"];
const QUOTE_VALIDITY_OPTIONS = ["7 Days", "15 Days", "30 Days", "45 Days", "60 Days"];
const CARGO_NATURE_OPTIONS = [
    "General Cargo", "Fragile", "Hazardous", "Heavy Lift", "ODC",
    "Perishable", "High Value", "Chemical", "Engineering Equipment",
];
const TEMP_REQUIREMENT_OPTIONS = [
    "Ambient", "Air Conditioned", "Cold Storage (2-8°C)", "Frozen (-20°C)", "Controlled Humidity",
];
const STACKING_OPTIONS = ["Yes", "No", "Limited Stacking"];
const STORAGE_DURATION_OPTIONS = [
    "Less than 1 Week", "1-4 Weeks", "1-3 Months",
    "3-6 Months", "6-12 Months", "More than 1 Year",
];
const CHARGE_UNIT_OPTIONS = [
    "Per KG", "Per MT", "Per CBM", "Per Sq.ft.", "Per Package",
    "Per Pallet", "Per Hour", "Per Day", "Per Month", "Lump Sum", "Per Shipment",
];
const YES_NO_OPTIONS = ["Yes", "No"];
const YES_NO_THIRD_PARTY_OPTIONS = ["Yes", "No", "Third Party Certified"];

/* ─── Charge Head Definitions ─────────────────────────────────────────────── */
const PACKING_LABELLING_CHARGES = [
    { sno: 1, name: "Packing Material Cost" },
    { sno: 2, name: "Packing Labor Charges" },
    { sno: 3, name: "ISPM-15 Treatment Charges" },
    { sno: 4, name: "VCI Packaging Charges" },
    { sno: 5, name: "Custom Crating Charges (ODC)" },
    { sno: 6, name: "Palletization Charges" },
    { sno: 7, name: "Shrink / Stretch Wrap Charges" },
    { sno: 8, name: "Foam Padding / Cushioning" },
    { sno: 9, name: "Labelling - Material Cost" },
    { sno: 10, name: "Labelling - Printing Charges" },
    { sno: 11, name: "Labelling - Application Charges" },
    { sno: 12, name: "Barcode Printing Charges" },
    { sno: 13, name: "Metal Tag / Board Printing" },
    { sno: 14, name: "Marking (Stenciling) Charges" },
    { sno: 15, name: "Quality Inspection Charges" },
    { sno: 16, name: "Transportation (Door Delivery)" },
    { sno: 17, name: "Other Charges" },
];

const WAREHOUSE_CHARGES = [
    { sno: 1, name: "Storage Rent (per sq.ft. / month)" },
    { sno: 2, name: "Storage Rent (per CBM / month)" },
    { sno: 3, name: "Handling In Charges" },
    { sno: 4, name: "Handling Out Charges" },
    { sno: 5, name: "Loading / Unloading Charges" },
    { sno: 6, name: "Labor Charges (per hour)" },
    { sno: 7, name: "Weighment / Measurement Charges" },
    { sno: 8, name: "Palletization Charges" },
    { sno: 9, name: "Shrink Wrapping Charges" },
    { sno: 10, name: "Forklift Charges" },
    { sno: 11, name: "Crane Charges (if ODC)" },
    { sno: 12, name: "Insurance (per month)" },
    { sno: 13, name: "Security Charges" },
    { sno: 14, name: "Pest Control Charges" },
    { sno: 15, name: "Fire Fighting Equipment Surcharge" },
    { sno: 16, name: "Electricity Surcharge" },
    { sno: 17, name: "Weekend / Holiday Handling Surcharge" },
    { sno: 18, name: "Overtime Charges" },
    { sno: 19, name: "Documentation / EDI Charges" },
    { sno: 20, name: "Other Charges" },
];

/* ─── Shared style constants ─────────────────────────────────────────────── */
const sectionHeaderClass = "bg-primary text-white px-6 py-3";
const readOnlyInputClass = "mt-1 block w-full px-3 py-2 bg-muted border border-border rounded text-muted-foreground text-body";
const editableInputClass = "mt-1 block w-full px-3 py-2 border border-border rounded text-body focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20";
const editableSelectClass = "mt-1 block w-full px-3 py-2 pr-9 border border-border rounded-md text-body bg-card text-foreground appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23010073' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_10px_center] focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed";
const tableCellSelectClass = "w-full px-2 py-1 pr-6 border border-border rounded text-body bg-card text-foreground appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23010073' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_6px_center] focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed";
const tableCellInputClass = "w-full px-2 py-1 border border-border rounded text-body focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/20";
const labelClass = "text-foreground text-caption font-semibold uppercase tracking-wide";

/* ─── Read-only field ────────────────────────────────────────────────────── */
const ReadOnlyField: React.FC<{ label: string; value?: string; colSpan?: string; multiline?: boolean }> = ({
    label, value, colSpan, multiline,
}) => (
    <div className={colSpan || ""}>
        <label className={labelClass}>{label}</label>
        {multiline ? (
            <textarea value={value || ""} disabled rows={2} className={readOnlyInputClass + " resize-none"} />
        ) : (
            <input type="text" value={formatFinancialOrWeightValue(label, value)} disabled className={readOnlyInputClass} />
        )}
    </div>
);

/* ─── Radio group (Yes/No or small fixed sets) ───────────────────────────── */
const RadioGroup: React.FC<{
    label: string;
    options: string[];
    value: string;
    onChange: (v: string) => void;
    disabled?: boolean;
    colSpan?: string;
}> = ({ label, options, value, onChange, disabled, colSpan }) => (
    <div className={colSpan || ""}>
        <label className={labelClass}>{label}</label>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
            {options.map((opt) => (
                <label key={opt} className={`inline-flex items-center gap-1.5 text-body cursor-pointer ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}>
                    <input
                        type="radio"
                        value={opt}
                        checked={value === opt}
                        onChange={() => !disabled && onChange(opt)}
                        disabled={disabled}
                        className="accent-primary h-3.5 w-3.5"
                    />
                    <span className="text-foreground">{opt}</span>
                </label>
            ))}
        </div>
        {/* Show as read-only chip when in view mode */}
        {disabled && value && (
            <span className="mt-1 inline-block rounded bg-primary/10 px-2 py-0.5 text-caption font-semibold text-primary">{value}</span>
        )}
    </div>
);

/* ─── Multi-select chip picker ───────────────────────────────────────────── */
const MultiSelect: React.FC<{
    label: string;
    options: string[];
    value: string[];
    onChange: (v: string[]) => void;
    disabled?: boolean;
    colSpan?: string;
}> = ({ label, options, value, onChange, disabled, colSpan }) => {
    const toggle = (opt: string) => {
        if (disabled) return;
        onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt]);
    };
    return (
        <div className={colSpan || ""}>
            <label className={labelClass}>{label}</label>
            <div className="mt-2 flex flex-wrap gap-1.5">
                {options.map((opt) => {
                    const selected = value.includes(opt);
                    return (
                        <button
                            key={opt}
                            type="button"
                            onClick={() => toggle(opt)}
                            disabled={disabled}
                            className={`rounded border px-2.5 py-1 text-caption font-medium transition-colors
                ${selected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-card text-muted-foreground hover:border-primary/90 hover:text-primary/90"}
                ${disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
                        >
                            {opt}
                        </button>
                    );
                })}
            </div>
            {value.length === 0 && !disabled && (
                <p className="mt-1 text-caption text-muted-foreground/70">Select one or more options above</p>
            )}
        </div>
    );
};

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════════════ */
export const PackingLabellingWarehouseRFQForm: React.FC<PackingLabellingWarehouseRFQFormProps> = ({
    token, onSubmitSuccess,
}) => {
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [inquiryData, setInquiryData] = useState<any>(null);
    const [formMode, setFormMode] = useState<"EDIT" | "VIEW">("EDIT");
    const [rejectionRemarks, setRejectionRemarks] = useState<string | null>(null);

    /* ── Controlled state for radio / multi-select fields ── */
    // Section E
    const [eWarehouseType, setEWarehouseType] = useState("");
    const [eWorkingHours, setEWorkingHours] = useState("");
    const [eQuoteValidity, setEQuoteValidity] = useState("");
    const [eCctv, setECctv] = useState("");
    const [eFireFighting, setEFireFighting] = useState("");
    const [eAeo, setEAeo] = useState("");
    const [eIsps, setEIsps] = useState("");
    const [ePestControl, setEPestControl] = useState("");
    // Section G
    const [gPestControl, setGPestControl] = useState("");
    const [gIsps, setGIsps] = useState("");
    const [gAeo, setGAeo] = useState("");
    const [gWorkingHours, setGWorkingHours] = useState("");
    const [gCctv, setGCctv] = useState("");
    const [gFireFighting, setGFireFighting] = useState("");
    const [gQuoteValidity, setGQuoteValidity] = useState("");

    const { register, handleSubmit, reset, control, setValue } = useForm<FormData>();

    /* ─── Helpers to collect controlled fields into submission ─────────────── */
    const collectSectionE = (data: any) => ({
        ...data.sectionE,
        warehouseType: eWarehouseType,
        workingHours: eWorkingHours,
        quoteValidity: eQuoteValidity,
        cctvSurveillance: eCctv,
        fireFightingSystem: eFireFighting,
        aeoCertified: eAeo,
        ispsCompliant: eIsps,
        pestControl: ePestControl,
    });

    const collectSectionG = (data: any) => ({
        ...data.sectionG,
        pestControl: gPestControl,
        ispsCompliant: gIsps,
        aeoCertified: gAeo,
        workingHours: gWorkingHours,
        cctvSurveillance: gCctv,
        fireFightingSystem: gFireFighting,
        quoteValidity: gQuoteValidity,
    });

    /* ─── Auto-calculate total amounts in charge tables ─────────────────────── */
    const calculateF1Amount = (chargeIndex: number) => {
        const rate = parseFloat((document.querySelector(`input[name="sectionF1.charges.${chargeIndex}.rate"]`) as HTMLInputElement)?.value) || 0;
        const qty = parseFloat((document.querySelector(`input[name="sectionF1.charges.${chargeIndex}.qty"]`) as HTMLInputElement)?.value) || 0;
        const duration = parseFloat((document.querySelector(`input[name="sectionF1.charges.${chargeIndex}.duration"]`) as HTMLInputElement)?.value) || 1;
        return duration > 0 ? ((rate * qty) / duration).toFixed(2) : "0.00";
    };

    const calculateF2Amount = (chargeIndex: number) => {
        const rate = parseFloat((document.querySelector(`input[name="sectionF2.charges.${chargeIndex}.rate"]`) as HTMLInputElement)?.value) || 0;
        const qty = parseFloat((document.querySelector(`input[name="sectionF2.charges.${chargeIndex}.qty"]`) as HTMLInputElement)?.value) || 0;
        const duration = parseFloat((document.querySelector(`input[name="sectionF2.charges.${chargeIndex}.duration"]`) as HTMLInputElement)?.value) || 1;
        return duration > 0 ? ((rate * qty) / duration).toFixed(2) : "0.00";
    };

    const calculateF1Total = () => {
        setTimeout(() => {
            let total = 0;
            PACKING_LABELLING_CHARGES.forEach((ch) => {
                const amountField = document.querySelector(`input[name="sectionF1.charges.${ch.sno}.amount"]`) as HTMLInputElement;
                if (amountField) {
                    total += parseFloat(amountField.value) || 0;
                }
            });
            setValue("sectionF1.totalAmount", total.toFixed(2));
        }, 0);
    };

    const calculateF2Total = () => {
        setTimeout(() => {
            let total = 0;
            WAREHOUSE_CHARGES.forEach((ch) => {
                const amountField = document.querySelector(`input[name="sectionF2.charges.${ch.sno}.amount"]`) as HTMLInputElement;
                if (amountField) {
                    total += parseFloat(amountField.value) || 0;
                }
            });
            setValue("sectionF2.totalAmount", total.toFixed(2));
        }, 0);
    };

    /* ─── Load inquiry data ─────────────────────────────────────────────── */
    useEffect(() => {
        const loadInquiry = async () => {
            try {
                setLoading(true);
                const response: any = await inquiryApi.getInquiryByToken(token);
                if (!response.success) { setError(response.message || "Failed to load inquiry"); return; }
                const { inquiry, submission: sub, formMode: mode } = response.data;
                setInquiryData(inquiry);
                setFormMode(mode);
                if (sub) {
                    reset({ sectionE: sub.sectionE, sectionF1: sub.sectionF1, sectionF2: sub.sectionF2, sectionG: sub.sectionG });
                    if (sub.remarks) setRejectionRemarks(sub.remarks);
                    // Restore controlled fields from saved submission
                    const sE = sub.sectionE || {};
                    setEWarehouseType(sE.warehouseType || "");
                    setEWorkingHours(sE.workingHours || "");
                    setEQuoteValidity(sE.quoteValidity || "");
                    setECctv(sE.cctvSurveillance || "");
                    setEFireFighting(sE.fireFightingSystem || "");
                    setEAeo(sE.aeoCertified || "");
                    setEIsps(sE.ispsCompliant || "");
                    setEPestControl(sE.pestControl || "");
                    const sG = sub.sectionG || {};
                    setGPestControl(sG.pestControl || "");
                    setGIsps(sG.ispsCompliant || "");
                    setGAeo(sG.aeoCertified || "");
                    setGWorkingHours(sG.workingHours || "");
                    setGCctv(sG.cctvSurveillance || "");
                    setGFireFighting(sG.fireFightingSystem || "");
                    setGQuoteValidity(sG.quoteValidity || "");
                }
            } catch (err) {
                setError("Failed to load inquiry form. Please try again.");
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        if (token) loadInquiry();
    }, [token, reset]);

    /* ─── Submit handler ────────────────────────────────────────────────── */
    const onSubmit = async (data: FormData) => {
        try {
            setSubmitting(true);
            const response: any = await inquiryApi.submitResponse(token, {
                sectionE: collectSectionE(data),
                sectionF1: data.sectionF1,
                sectionF2: data.sectionF2,
                sectionG: collectSectionG(data),
            });
            if (response.success) {
                setFormMode("VIEW"); setSubmitted(true); setError(null); onSubmitSuccess?.();
            } else {
                setError(response.message || "Failed to submit form");
            }
        } catch (err: any) {
            setError(err.message || "Failed to submit form");
        } finally {
            setSubmitting(false);
        }
    };

    /* ─── Loading / Error states ────────────────────────────────────────── */
    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-muted">
                <div className="text-center">
                    <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
                    <p className="text-section text-muted-foreground">Loading RFQ form...</p>
                </div>
            </div>
        );
    }
    if (error && !inquiryData) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-muted">
                <div className="bg-card rounded-lg shadow-lg p-8 text-center max-w-md">
                    <div className="text-crit text-display mb-4 font-bold">!</div>
                    <h1 className="text-section font-bold text-foreground mb-2">Error</h1>
                    <p className="text-muted-foreground">{error}</p>
                </div>
            </div>
        );
    }

    const sA = inquiryData?.sectionA || {};
    const sB = inquiryData?.sectionB || {};
    const sC = inquiryData?.sectionC || {};
    const sD = inquiryData?.sectionD || {};
    const isView = formMode === "VIEW";

    /* ═══ RENDER ════════════════════════════════════════════════════════════ */
    return (
        <div className="min-h-screen bg-muted py-6">
            <div className="max-w-[1100px] mx-auto px-4">

                {/* HEADER */}
                <div className="bg-primary text-primary-foreground rounded-t-lg flex items-center justify-between px-6 py-4">
                    <div className="flex items-center gap-5">
                        <div className="rounded bg-card px-3 py-2" style={{ fontFamily: "Squada One, sans-serif", fontSize: "1.1rem" }}>
                            global-erp
                        </div>
                        <div className="border-l border-card/30 pl-5">
                            <h1 className="text-section font-bold">Packing, Labelling &amp; Warehouse RFQ</h1>
                            <p className="text-caption opacity-70">Request for Quotation - Export Packing, Labelling &amp; Warehousing Services</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-6 text-right text-body">
                        <div>
                            <span className="block text-caption uppercase opacity-60">Ref. No.</span>
                            <span className="font-bold">{inquiryData?.referenceNumber || "-"}</span>
                        </div>
                        <div>
                            <span className="block text-caption uppercase opacity-60">Revision</span>
                            <span className="font-bold">Rev 01</span>
                        </div>
                        <div>
                            <span className="block text-caption uppercase opacity-60">Date</span>
                            <span className="font-bold">{new Date().toLocaleDateString("en-GB")}</span>
                        </div>
                    </div>
                </div>

                {/* Status banners */}
                {!isView && !submitted && inquiryData?.expiresAt && (
                    <div className="bg-warn-soft border-l-4 border-warn p-4">
                        <p className="text-warn font-semibold text-body">
                            This form will expire on {new Date(inquiryData.expiresAt).toLocaleString("en-GB")}. Please submit your response before this deadline.
                        </p>
                    </div>
                )}
                {(isView || submitted) && (
                    <div className="bg-good-soft border-l-4 border-good p-4">
                        <p className="text-good font-semibold">Form submitted successfully. You can view your response below but can't yet make changes.</p>
                    </div>
                )}
                {rejectionRemarks && (
                    <div className="bg-warn-soft border-l-4 border-warn p-4">
                        <p className="text-warn font-semibold mb-1">Revision Required:</p>
                        <p className="text-warn">{rejectionRemarks}</p>
                    </div>
                )}
                {error && (
                    <div className="bg-crit-soft border-l-4 border-crit p-4">
                        <p className="text-crit">{error}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit(onSubmit)}>

                    {/* ═══ A - INQUIRY DETAILS (read-only) ═══════════════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">A.&nbsp;&nbsp;INQUIRY DETAILS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-4">
                            <ReadOnlyField label="Inquiry Ref No." value={sA.inquiryRefNo} />
                            <ReadOnlyField label="Shipment Reference" value={sA.shipmentReference} />
                            <ReadOnlyField label="Warehouse Type" value={sA.warehouseType} />
                            <ReadOnlyField label="Purpose" value={sA.purpose} />
                            <ReadOnlyField label="Service Type" value={sA.serviceType} colSpan="col-span-2" />
                            <ReadOnlyField
                                label="Validity Required Till"
                                value={sA.validityRequiredTill ? new Date(sA.validityRequiredTill).toLocaleDateString("en-GB") : ""}
                                colSpan="col-span-2"
                            />
                        </div>
                    </div>

                    {/* ═══ B - CARGO & PACKING SPECIFICATIONS (read-only) ════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">B.&nbsp;&nbsp;CARGO &amp; PACKING SPECIFICATIONS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-3">
                            <ReadOnlyField label="Commodity Description" value={sB.commodityDescription} colSpan="col-span-2 @lg:col-span-3" multiline />
                            <ReadOnlyField label="Total Quantity" value={sB.totalQuantity} />
                            <ReadOnlyField label="Unit" value={sB.unit} />
                            <ReadOnlyField label="Gross Weight (KG)" value={sB.grossWeight} />
                            <ReadOnlyField label="Dimensions (L × W × H)" value={sB.dimensions} />
                            <ReadOnlyField label="Packing Material Required" value={Array.isArray(sB.packingMaterial) ? sB.packingMaterial.join(", ") : sB.packingMaterial} />
                            <ReadOnlyField label="ISPM-15 Compliance" value={sB.ispm15Compliance} />
                            <ReadOnlyField label="UN Packaging Code" value={sB.unPackagingCode} />
                            <ReadOnlyField label="Export Destination" value={sB.exportDestination} />
                            <ReadOnlyField label="Special Packing Instructions" value={Array.isArray(sB.specialPackingInstructions) ? sB.specialPackingInstructions.join(", ") : sB.specialPackingInstructions} colSpan="col-span-2 @lg:col-span-3" multiline />
                        </div>
                    </div>

                    {/* ═══ C - LABELLING SPECIFICATIONS (read-only) ══════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">C.&nbsp;&nbsp;LABELLING SPECIFICATIONS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-3">
                            <ReadOnlyField label="Label Type / Format" value={sC.labelType} />
                            <ReadOnlyField label="Label Size (mm)" value={sC.labelSize} />
                            <ReadOnlyField label="Label Material" value={sC.labelMaterial} />
                            <ReadOnlyField label="Total No. of Labels" value={sC.totalLabels} />
                            <ReadOnlyField label="No. of Labels per Package" value={sC.labelsPerPackage} />
                            <ReadOnlyField label="Colors" value={Array.isArray(sC.colors) ? sC.colors.join(", ") : sC.colors} />
                            <ReadOnlyField label="Barcode Required" value={sC.barcodeRequired} />
                            <ReadOnlyField label="Compliance Marks" value={Array.isArray(sC.complianceMarks) ? sC.complianceMarks.join(", ") : sC.complianceMarks} />
                            <ReadOnlyField label="Label Content Details" value={sC.labelContentDetails} colSpan="col-span-2 @lg:col-span-3" multiline />
                        </div>
                    </div>

                    {/* ═══ D - STORAGE REQUIREMENTS (read-only) ══════════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">D.&nbsp;&nbsp;STORAGE REQUIREMENTS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-4">
                            <ReadOnlyField label="Total Area Needed (sq.ft.)" value={sD.totalArea} />
                            <ReadOnlyField label="Total Volume (CBM)" value={sD.totalVolume} />
                            <ReadOnlyField label="Approx. Weight (MT)" value={sD.approxWeight} />
                            <ReadOnlyField label="No. of Packages" value={sD.noOfPackages} />
                            <ReadOnlyField
                                label="Storage Duration - From"
                                value={sD.storageDurationFrom ? new Date(sD.storageDurationFrom).toLocaleDateString("en-GB") : sD.storageDuration || ""}
                            />
                            <ReadOnlyField
                                label="Storage Duration - To"
                                value={sD.storageDurationTo ? new Date(sD.storageDurationTo).toLocaleDateString("en-GB") : ""}
                            />
                            <ReadOnlyField label="Cargo Nature" value={sD.cargoNature} />
                            <ReadOnlyField label="Temperature Requirement" value={sD.temperatureRequirement} />
                            <ReadOnlyField label="Stacking Allowed" value={sD.stackingAllowed} />
                        </div>
                    </div>

                    {/* ═══ E - WAREHOUSE FACILITY DETAILS (vendor-editable) ══════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">
                                E.&nbsp;&nbsp;WAREHOUSE FACILITY DETAILS&nbsp;
                                <span className="font-normal text-caption opacity-80">(TO BE FILLED BY WAREHOUSE)</span>
                            </h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-5 @lg:grid-cols-3">

                            {/* Warehouse Name & Address */}
                            <div className="col-span-2 @lg:col-span-3">
                                <label className={labelClass}>Warehouse Name &amp; Address</label>
                                <input {...register("sectionE.warehouseNameAddress")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Warehouse Type - dropdown */}
                            <div>
                                <label className={labelClass}>Warehouse Type</label>
                                {isView ? (
                                    <input value={eWarehouseType} disabled className={readOnlyInputClass} />
                                ) : (
                                    <select value={eWarehouseType} onChange={(e) => setEWarehouseType(e.target.value)} className={editableSelectClass}>
                                        <option value="">- Select -</option>
                                        {WAREHOUSE_TYPE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>

                            {/* Total Area */}
                            <div>
                                <label className={labelClass}>Total Area (sq.ft.)</label>
                                <input type="number" min="0" {...register("sectionE.totalArea")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Covered Area */}
                            <div>
                                <label className={labelClass}>Covered Area (sq.ft.)</label>
                                <input type="number" min="0" {...register("sectionE.coveredArea")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Working Hours - radio */}
                            <RadioGroup
                                label="Working Hours"
                                options={WORKING_HOURS_OPTIONS}
                                value={eWorkingHours}
                                onChange={setEWorkingHours}
                                disabled={isView}
                            />

                            {/* Quote Validity - dropdown */}
                            <div>
                                <label className={labelClass}>Quote Validity</label>
                                {isView ? (
                                    <input value={eQuoteValidity} disabled className={readOnlyInputClass} />
                                ) : (
                                    <select value={eQuoteValidity} onChange={(e) => setEQuoteValidity(e.target.value)} className={editableSelectClass}>
                                        <option value="">- Select -</option>
                                        {QUOTE_VALIDITY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>

                            {/* Lead Time */}
                            <div>
                                <label className={labelClass}>Lead Time (Days)</label>
                                <input type="number" min="0" {...register("sectionE.leadTime")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Yes/No radios */}
                            <RadioGroup label="CCTV Surveillance" options={YES_NO_OPTIONS} value={eCctv} onChange={setECctv} disabled={isView} />
                            <RadioGroup label="Fire Fighting System" options={YES_NO_OPTIONS} value={eFireFighting} onChange={setEFireFighting} disabled={isView} />
                            <RadioGroup label="AEO Certified" options={YES_NO_OPTIONS} value={eAeo} onChange={setEAeo} disabled={isView} />
                            <RadioGroup label="ISPS Compliant" options={YES_NO_OPTIONS} value={eIsps} onChange={setEIsps} disabled={isView} />
                            <RadioGroup label="Pest Control" options={YES_NO_THIRD_PARTY_OPTIONS} value={ePestControl} onChange={setEPestControl} disabled={isView} />
                        </div>
                    </div>

                    {/* ═══ F1 - PACKING & LABELLING CHARGES (vendor-editable) ════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">
                                F1.&nbsp;&nbsp;PACKING &amp; LABELLING CHARGES&nbsp;
                                <span className="font-normal text-caption opacity-80">(TO BE FILLED BY VENDOR)</span>
                            </h2>
                        </div>
                        <div className="overflow-x-auto min-w-0">
                            <table className="w-full text-body border-collapse">
                                <thead>
                                    <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                                        <th className="px-3 py-2 text-left text-caption font-semibold w-12 border border-primary">S.No.</th>
                                        <th className="px-3 py-2 text-left text-caption font-semibold border border-primary">Charge Head</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-36 border border-primary">Unit</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-24 border border-primary">Rate (INR)</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-20 border border-primary">Qty</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-24 border border-primary">Duration</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-32 border border-primary">Amount (INR)<br /><span className="font-normal text-caption">Rate×Qty/Duration</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {PACKING_LABELLING_CHARGES.map((ch, idx) => (
                                        <tr key={ch.sno} className={idx % 2 === 0 ? "bg-card" : "bg-primary/5"}>
                                            <td className="px-3 py-1.5 border border-border text-caption text-muted-foreground">{ch.sno}</td>
                                            <td className="px-3 py-1.5 border border-border text-caption font-medium">{ch.name}</td>
                                            <td className="px-1 py-1 border border-border">
                                                {isView ? (
                                                    <Controller
                                                        control={control}
                                                        name={`sectionF1.charges.${ch.sno}.unit`}
                                                        render={({ field }) => <input {...field} disabled className={tableCellInputClass + " bg-muted"} />}
                                                    />
                                                ) : (
                                                    <select {...register(`sectionF1.charges.${ch.sno}.unit`)} className={tableCellSelectClass}>
                                                        <option value="">Select</option>
                                                        {CHARGE_UNIT_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                                    </select>
                                                )}
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF1.charges.${ch.sno}.rate`)}
                                                    onChange={(e) => {
                                                        setValue(`sectionF1.charges.${ch.sno}.rate`, e.target.value);
                                                        const amount = calculateF1Amount(ch.sno);
                                                        setValue(`sectionF1.charges.${ch.sno}.amount`, amount);
                                                        calculateF1Total();
                                                    }}
                                                    onBlur={(event) => setValue(`sectionF1.charges.${ch.sno}.rate`, formatIntegerWithTwoDecimals(event.currentTarget.value))}
                                                    disabled={isView} placeholder="0.00" className={tableCellInputClass} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF1.charges.${ch.sno}.qty`)}
                                                    onChange={(e) => {
                                                        setValue(`sectionF1.charges.${ch.sno}.qty`, e.target.value);
                                                        const amount = calculateF1Amount(ch.sno);
                                                        setValue(`sectionF1.charges.${ch.sno}.amount`, amount);
                                                        calculateF1Total();
                                                    }}
                                                    disabled={isView} placeholder="e.g. 100" className={tableCellInputClass} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF1.charges.${ch.sno}.duration`)}
                                                    onChange={(e) => {
                                                        setValue(`sectionF1.charges.${ch.sno}.duration`, e.target.value);
                                                        const amount = calculateF1Amount(ch.sno);
                                                        setValue(`sectionF1.charges.${ch.sno}.amount`, amount);
                                                        calculateF1Total();
                                                    }}
                                                    disabled={isView} placeholder="e.g. 1" className={tableCellInputClass} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF1.charges.${ch.sno}.amount`)}
                                                    value={calculateF1Amount(ch.sno)}
                                                    readOnly
                                                    placeholder="0.00" className={tableCellInputClass + " bg-primary/8 text-primary font-semibold cursor-default"} />
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="bg-primary text-primary-foreground font-bold">
                                        <td className="px-3 py-2 border border-primary text-caption" colSpan={5}>TOTAL CHARGES (INR)</td>
                                        <td className="px-1 py-1 border border-primary">
                                            <input {...register("sectionF1.totalAmount")}
                                                onBlur={(event) => setValue("sectionF1.totalAmount", formatIntegerWithTwoDecimals(event.currentTarget.value))}
                                                disabled={isView} placeholder="0.00"
                                                className={tableCellInputClass + " !bg-card/10 !text-white !border-white/30 placeholder-white/50"} />
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ═══ F2 - WAREHOUSE CHARGES (vendor-editable) ══════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">
                                F2.&nbsp;&nbsp;WAREHOUSE CHARGES&nbsp;
                                <span className="font-normal text-caption opacity-80">(TO BE FILLED BY VENDOR / WAREHOUSE)</span>
                            </h2>
                        </div>
                        <div className="overflow-x-auto min-w-0">
                            <table className="w-full text-body border-collapse">
                                <thead>
                                    <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                                        <th className="px-3 py-2 text-left text-caption font-semibold w-12 border border-primary">S.No.</th>
                                        <th className="px-3 py-2 text-left text-caption font-semibold border border-primary">Charge Head</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-36 border border-primary">Unit</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-24 border border-primary">Rate (INR)</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-20 border border-primary">Qty</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-24 border border-primary">Duration</th>
                                        <th className="px-3 py-2 text-center text-caption font-semibold w-32 border border-primary">Amount (INR)<br /><span className="font-normal text-caption">Rate×Qty/Duration</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {WAREHOUSE_CHARGES.map((ch, idx) => (
                                        <tr key={ch.sno} className={idx % 2 === 0 ? "bg-card" : "bg-warn/5"}>
                                            <td className="px-3 py-1.5 border border-border text-caption text-muted-foreground">{ch.sno}</td>
                                            <td className="px-3 py-1.5 border border-border text-caption font-medium">{ch.name}</td>
                                            <td className="px-1 py-1 border border-border">
                                                {isView ? (
                                                    <Controller
                                                        control={control}
                                                        name={`sectionF2.charges.${ch.sno}.unit`}
                                                        render={({ field }) => <input {...field} disabled className={tableCellInputClass + " bg-muted"} />}
                                                    />
                                                ) : (
                                                    <select {...register(`sectionF2.charges.${ch.sno}.unit`)} className={tableCellSelectClass}>
                                                        <option value="">Select</option>
                                                        {CHARGE_UNIT_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                                    </select>
                                                )}
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF2.charges.${ch.sno}.rate`)}
                                                    onChange={(e) => {
                                                        setValue(`sectionF2.charges.${ch.sno}.rate`, e.target.value);
                                                        const amount = calculateF2Amount(ch.sno);
                                                        setValue(`sectionF2.charges.${ch.sno}.amount`, amount);
                                                        calculateF2Total();
                                                    }}
                                                    onBlur={(event) => setValue(`sectionF2.charges.${ch.sno}.rate`, formatIntegerWithTwoDecimals(event.currentTarget.value))}
                                                    disabled={isView} placeholder="0.00" className={tableCellInputClass} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF2.charges.${ch.sno}.qty`)}
                                                    onChange={(e) => {
                                                        setValue(`sectionF2.charges.${ch.sno}.qty`, e.target.value);
                                                        const amount = calculateF2Amount(ch.sno);
                                                        setValue(`sectionF2.charges.${ch.sno}.amount`, amount);
                                                        calculateF2Total();
                                                    }}
                                                    disabled={isView} placeholder="e.g. 100" className={tableCellInputClass} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF2.charges.${ch.sno}.duration`)}
                                                    onChange={(e) => {
                                                        setValue(`sectionF2.charges.${ch.sno}.duration`, e.target.value);
                                                        const amount = calculateF2Amount(ch.sno);
                                                        setValue(`sectionF2.charges.${ch.sno}.amount`, amount);
                                                        calculateF2Total();
                                                    }}
                                                    disabled={isView} placeholder="e.g. 3 months" className={tableCellInputClass} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionF2.charges.${ch.sno}.amount`)}
                                                    value={calculateF2Amount(ch.sno)}
                                                    readOnly
                                                    placeholder="0.00" className={tableCellInputClass + " bg-primary/8 text-primary font-semibold cursor-default"} />
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="bg-primary text-primary-foreground font-bold">
                                        <td className="px-3 py-2 border border-primary text-caption" colSpan={5}>TOTAL CHARGES (INR)</td>
                                        <td className="px-1 py-1 border border-primary">
                                            <input {...register("sectionF2.totalAmount")}
                                                onBlur={(event) => setValue("sectionF2.totalAmount", formatIntegerWithTwoDecimals(event.currentTarget.value))}
                                                disabled={isView} placeholder="0.00"
                                                className={tableCellInputClass + " !bg-card/10 !text-white !border-white/30 placeholder-white/50"} />
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ═══ G - VENDOR / WAREHOUSE DETAILS (vendor-editable) ══════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">
                                G.&nbsp;&nbsp;VENDOR / WAREHOUSE DETAILS&nbsp;
                                <span className="font-normal text-caption opacity-80">(TO BE FILLED BY VENDOR)</span>
                            </h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-5 @lg:grid-cols-3">

                            {/* Text fields */}
                            {[
                                { field: "vendorName", label: "Vendor Name" },
                                { field: "contactPerson", label: "Contact Person" },
                                { field: "warehouseName", label: "Warehouse Name" },
                            ].map(({ field, label }) => (
                                <div key={field}>
                                    <label className={labelClass}>{label}</label>
                                    <input {...register(`sectionG.${field}`)} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                                </div>
                            ))}

                            {/* Address - full width */}
                            <div className="col-span-2 @lg:col-span-3">
                                <label className={labelClass}>Address</label>
                                <input {...register("sectionG.address")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Total Area */}
                            <div>
                                <label className={labelClass}>Total Area (sq.ft.)</label>
                                <input type="number" min="0" {...register("sectionG.totalArea")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Working Hours - radio */}
                            <RadioGroup label="Working Hours" options={["24x7", "General Shift", "Two Shift", "Three Shift"]} value={gWorkingHours} onChange={setGWorkingHours} disabled={isView} />

                            {/* Quote Validity - dropdown */}
                            <div>
                                <label className={labelClass}>Quote Validity</label>
                                {isView ? (
                                    <input value={gQuoteValidity} disabled className={readOnlyInputClass} />
                                ) : (
                                    <select value={gQuoteValidity} onChange={(e) => setGQuoteValidity(e.target.value)} className={editableSelectClass}>
                                        <option value="">- Select -</option>
                                        {["7 Days", "15 Days", "30 Days", "60 Days"].map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>

                            {/* Lead Time */}
                            <div>
                                <label className={labelClass}>Lead Time (Days)</label>
                                <input type="number" min="0" {...register("sectionG.leadTime")} disabled={isView} className={isView ? readOnlyInputClass : editableInputClass} />
                            </div>

                            {/* Radio groups */}
                            <RadioGroup label="Pest Control" options={YES_NO_THIRD_PARTY_OPTIONS} value={gPestControl} onChange={setGPestControl} disabled={isView} />
                            <RadioGroup label="ISPS Compliant" options={YES_NO_OPTIONS} value={gIsps} onChange={setGIsps} disabled={isView} />
                            <RadioGroup label="AEO Certified" options={YES_NO_OPTIONS} value={gAeo} onChange={setGAeo} disabled={isView} />
                            <RadioGroup label="CCTV Surveillance" options={YES_NO_OPTIONS} value={gCctv} onChange={setGCctv} disabled={isView} />
                            <RadioGroup label="Fire Fighting System" options={YES_NO_OPTIONS} value={gFireFighting} onChange={setGFireFighting} disabled={isView} />
                        </div>
                    </div>

                    {/* ═══ APPROVAL & AUTHORIZATION ══════════════════════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-body font-bold tracking-wide">APPROVAL &amp; AUTHORIZATION</h2>
                        </div>
                        <div className="p-5 overflow-x-auto">
                            <table className="w-full text-body border-collapse border border-border">
                                <thead>
                                    <tr className="bg-muted">
                                        <th className="px-4 py-2 text-caption font-semibold text-muted-foreground border border-border w-1/4"></th>
                                        <th className="px-4 py-2 text-caption font-semibold text-foreground border border-border text-center">Requested By</th>
                                        <th className="px-4 py-2 text-caption font-semibold text-foreground border border-border text-center">Checked By</th>
                                        <th className="px-4 py-2 text-caption font-semibold text-foreground border border-border text-center">Approved By</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {["Name:", "Signature:", "Date:"].map((row) => (
                                        <tr key={row}>
                                            <td className="px-4 py-3 text-caption font-semibold text-muted-foreground border border-border bg-muted">{row}</td>
                                            <td className="px-4 py-8 border border-border"></td>
                                            <td className="px-4 py-8 border border-border"></td>
                                            <td className="px-4 py-8 border border-border"></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ═══ SUBMIT ═════════════════════════════════════════════════════ */}
                    {!isView && (
                        <div className="bg-card shadow rounded-b-lg p-5 flex items-center justify-between">
                            {error && <p className="text-crit text-body">{error}</p>}
                            <div className="ml-auto">
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-primary-foreground font-semibold px-8 py-2.5 rounded-lg text-body"
                                >
                                    {submitting ? (
                                        <><span className="animate-spin h-4 w-4 border-2 border-card border-t-transparent rounded-full" />Submitting...</>
                                    ) : "Submit RFQ Response"}
                                </button>
                            </div>
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
};

export default PackingLabellingWarehouseRFQForm;
