import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { inquiryApi } from "../services/apiClient";
import { AirportSearchInput } from "./AirportSearchInput";
import { CurrencySelect } from "./CurrencySelect";
import { PaymentTermSelect } from "./PaymentTermSelect";
import { formatFinancialOrWeightValue, formatIntegerWithTwoDecimals } from "../utils/numberFormatting";
import { convertCurrency } from "../utils/currencyConversion";

/* ─── Types ──────────────────────────────────────────────────────────────── */
interface FormData {
    sectionD: any;
    sectionE: any;
    sectionF: any;
    sectionG: any;
    sectionH: any;
}

interface AirFreightInquiryFormProps {
    token: string;
    onSubmitSuccess?: () => void;
}

/* ─── Charge heads ───────────────────────────────────────────────────────── */
const AIR_CHARGE_HEADS = [
    { sno: 1, name: "Air Freight Rate", basis: "Per KG" },
    { sno: 2, name: "Fuel Surcharge (FSC)", basis: "Per KG" },
    { sno: 3, name: "Security Surcharge (SSC)", basis: "Per KG" },
    { sno: 4, name: "Screening Charges", basis: "Per KG / Per Shipment" },
    { sno: 5, name: "AWB Fee (Air Waybill)", basis: "Per AWB" },
    { sno: 6, name: "Documentation Charges", basis: "Per Shipment" },
    { sno: 7, name: "Terminal Handling - Origin (THC)", basis: "Per Shipment" },
    { sno: 8, name: "Terminal Handling - Destination (THC)", basis: "Per Shipment" },
    { sno: 9, name: "Customs Clearance - Origin", basis: "Per Shipment" },
    { sno: 10, name: "Customs Clearance - Destination", basis: "Per Shipment" },
    { sno: 11, name: "Warehousing / Storage", basis: "Per Day / Per KG" },
    { sno: 12, name: "X-Ray / Screening Charges", basis: "Per KG" },
    { sno: 13, name: "Dangerous Goods Handling Fee", basis: "Per Shipment" },
    { sno: 14, name: "Live Animal Handling Fee", basis: "Per Shipment" },
    { sno: 15, name: "Valuable Cargo Handling Fee", basis: "Per Shipment" },
    { sno: 16, name: "Perishable Handling Fee", basis: "Per Shipment" },
    { sno: 17, name: "Oversize / Heavy Cargo Surcharge", basis: "Per KG / Per Shipment" },
    { sno: 18, name: "Inland Transport (Door-Airport)", basis: "Per Shipment" },
    { sno: 19, name: "Inland Transport (Airport-Door)", basis: "Per Shipment" },
    { sno: 20, name: "Insurance (if CIP)", basis: "% of Cargo Value" },
    { sno: 21, name: "Airline Devanning / ULD Build-up", basis: "Per ULD" },
    { sno: 22, name: "Other Charges", basis: "" },
];

/* ─── Option lists ───────────────────────────────────────────────────────── */
const DIRECTION_OPTIONS = ["Export", "Import", "Cross Trade", "Domestic Air Cargo"];
const SERVICE_TYPE_OPTIONS = ["Airport to Airport", "Door to Airport", "Airport to Door", "Door to Door", "Express", "Consolidation", "Charter Service"];
const SERVICE_LEVEL_OPTIONS = ["Standard", "Express", "Priority", "Deferred", "Next Flight Out (NFO)"];
const PREFERRED_AIRLINES = [
    "Emirates SkyCargo", "Qatar Airways Cargo", "Lufthansa Cargo",
    "Singapore Airlines Cargo", "Air India Cargo", "Turkish Cargo",
    "Cathay Pacific Cargo", "Ethiopian Cargo", "FedEx", "DHL Aviation",
    "UPS Airlines", "Other",
];
const COMMODITY_CATEGORIES = [
    "Engineering Goods", "Machinery", "Electronics", "Automobile Parts",
    "Pharmaceuticals", "Chemicals", "Textile Products", "Perishables",
    "Dangerous Goods", "Live Animals", "General Cargo",
];
const CARGO_NATURE_OPTIONS = [
    "General Cargo", "Dangerous Goods (DG)", "Perishable", "Valuable Cargo",
    "Live Animals", "Heavy Lift", "Oversized Cargo", "Temperature Sensitive",
];
const DG_CLASS_OPTIONS = [
    "Not Applicable",
    "Class 1 - Explosives", "Class 2 - Gases",
    "Class 3 - Flammable Liquids", "Class 4 - Flammable Solids",
    "Class 5 - Oxidizers", "Class 6 - Toxic / Infectious",
    "Class 7 - Radioactive", "Class 8 - Corrosives",
    "Class 9 - Miscellaneous",
];
const UNIT_BASIS_OPTIONS = ["Per KG", "Per Shipment", "Per AWB", "Per Package", "Lump Sum"];
const PLACE_OF_RECEIPT_OPTS = ["Factory", "Warehouse", "Port", "Airport", "Customer Premises"];
const PLACE_OF_DELIVERY_OPTS = ["Airport", "Warehouse", "Customer Site", "Distribution Center", "Free Zone"];
const CONNECTIONS_OPTIONS = ["Direct Flight", "1 Transit", "2 Transits", "Flexible Routing"];
const TRANSIT_TIME_OPTIONS = ["Same Day", "1 Day", "2-3 Days", "4-7 Days", "Flexible"];
const CHARGE_BASIS_OPTIONS = ["Per KG", "Per Shipment", "Per AWB", "Per Package", "Per Flight", "Per CBM", "Lump Sum"];
const RATE_VALIDITY_OPTIONS = ["1 Day", "3 Days", "7 Days", "15 Days", "30 Days"];
const AWB_PREFIX_OPTIONS = [
    "098 - Air India", "157 - Qatar Airways", "176 - Emirates",
    "020 - Lufthansa", "160 - Cathay Pacific", "Others",
];
const ADDITIONAL_SERVICES = [
    "Customs Clearance", "Insurance", "Packaging", "Labelling",
    "Palletization", "Cold Chain Handling", "DG Documentation",
    "Door Pickup", "Door Delivery", "Warehousing",
];
const HANDLING_REQUIREMENTS = [
    "Fragile", "Keep Upright", "Temperature Controlled",
    "Shock Sensitive", "Do Not Stack", "Moisture Sensitive",
];
// CURRENCIES array removed as it is now handled by CurrencySelect
// PAYMENT_TERMS_OPTIONS removed as it is now handled by PaymentTermSelect

/* ─── Styles ─────────────────────────────────────────────────────────────── */
const sectionHeaderClass = "bg-primary text-white px-6 py-3";
const roInput = "mt-1 block w-full px-3 py-2 bg-muted border border-border rounded text-muted-foreground text-sm";
const edInput = "mt-1 block w-full px-3 py-2 border border-border rounded text-sm focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20";
const edSelect = "mt-1 block w-full px-3 py-2 pr-9 border border-border rounded-md text-sm bg-card text-foreground appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23010073' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_10px_center] focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed";
const tblInput = "w-full px-2 py-1 border border-border rounded text-sm focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/20";
const tblSelect = "w-full px-2 py-1 pr-6 border border-border rounded text-sm bg-card text-foreground appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23010073' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_6px_center] focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed";
const lbl = "text-foreground text-xs font-semibold uppercase tracking-wide";
const subLbl = "text-xs text-muted-foreground";

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const ReadOnlyField: React.FC<{ label: string; value?: string; colSpan?: string; multiline?: boolean }> = ({
    label, value, colSpan, multiline,
}) => (
    <div className={colSpan || ""}>
        <label className={lbl}>{label}</label>
        {multiline
            ? <textarea value={value || ""} disabled rows={2} className={roInput + " resize-none"} />
            : <input type="text" value={formatFinancialOrWeightValue(label, value)} disabled className={roInput} />}
    </div>
);

/* Radio group helper */
const RadioGroup: React.FC<{
    label: string; name: string; options: string[];
    value: string; onChange: (v: string) => void; disabled?: boolean;
    colSpan?: string;
}> = ({ label, name, options, value, onChange, disabled, colSpan }) => (
    <div className={colSpan || ""}>
        <label className={lbl}>{label}</label>
        <div className="flex flex-wrap gap-3 mt-2">
            {options.map((opt) => (
                <label key={opt} className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
                    <input
                        type="radio" name={name} value={opt}
                        checked={value === opt}
                        onChange={() => !disabled && onChange(opt)}
                        disabled={disabled}
                        className="accent-primary"
                    />
                    {opt}
                </label>
            ))}
        </div>
    </div>
);

/* Multi-select chips helper */
const ChipSelect: React.FC<{
    label: string; options: string[];
    value: string[]; onChange: (v: string[]) => void; disabled?: boolean;
    colSpan?: string;
}> = ({ label, options, value, onChange, disabled, colSpan }) => (
    <div className={colSpan || ""}>
        <label className={lbl}>{label}</label>
        <div className="flex flex-wrap gap-1.5 mt-2">
            {options.map((opt) => {
                const sel = value.includes(opt);
                return (
                    <button
                        key={opt} type="button"
                        disabled={disabled}
                        onClick={() => !disabled && onChange(sel ? value.filter((v) => v !== opt) : [...value, opt])}
                        className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors
                            ${sel ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/90"}
                            ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                    >{opt}</button>
                );
            })}
        </div>
    </div>
);

/* Auth card */
const AuthCard: React.FC<{ title: string; prefix: string; isView: boolean; register: any }> = ({
    title, prefix, isView, register,
}) => (
    <div className="border border-border rounded-lg p-4">
        <h4 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wide">{title}</h4>
        <div className="space-y-3">
            {[
                { label: "Name", field: "Name", type: "text" },
                { label: "Signature", field: "Signature", type: "text" },
                { label: "Date", field: "Date", type: isView ? "text" : "date" },
            ].map(({ label, field, type }) => (
                <div key={field}>
                    <label className={subLbl}>{label}</label>
                    <input type={type} {...register(`sectionH.${prefix}${field}`)} disabled={isView}
                        className={isView ? roInput : edInput} />
                </div>
            ))}
        </div>
    </div>
);

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════════════ */
export const AirFreightInquiryForm: React.FC<AirFreightInquiryFormProps> = ({ token, onSubmitSuccess }) => {

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [inquiryData, setInquiryData] = useState<any>(null);
    const [formMode, setFormMode] = useState<"EDIT" | "VIEW">("EDIT");
    const [rejectionRemarks, setRejectionRemarks] = useState<string | null>(null);
    const [applyAllCurrency, setApplyAllCurrency] = useState(false);
    const [conversionRates, setConversionRates] = useState<{ [key: string]: number }>({});
    const [convertingRates, setConvertingRates] = useState<Set<string>>(new Set());

    /* vendor-side controlled state (react-hook-form doesn't handle chips/radios well) */
    const [dgShipment, setDgShipment] = useState("");
    const [insuranceRequired, setInsuranceRequired] = useState("");
    const [customsRequired, setCustomsRequired] = useState("");
    const [screeningRequired, setScreeningRequired] = useState("");
    const [additionalServices, setAdditionalServices] = useState<string[]>([]);
    const [handlingReqs, setHandlingReqs] = useState<string[]>([]);

    const { register, handleSubmit, reset, watch, setValue } = useForm<FormData>();
    const firstCurrency = watch("sectionD.charges.1.currency");

    /* apply-all currency shortcut */
    useEffect(() => {
        if (applyAllCurrency && firstCurrency) {
            AIR_CHARGE_HEADS.forEach((ch) =>
                setValue(`sectionD.charges.${ch.sno}.currency` as any, firstCurrency)
            );
            setValue("sectionD.totalCurrency" as any, firstCurrency);
        }
    }, [firstCurrency, applyAllCurrency, setValue]);

    /* ─── Handle currency change and conversion ────────────────── */
    const handleCurrencyAndRateChange = async (chargeIndex: number, newCurrency: string, currentRate: string) => {
        try {
            const rateNum = parseFloat(currentRate) || 0;

            if (newCurrency === "INR" || rateNum === 0) {
                // If INR or no rate, just update rate INR with the current rate
                setValue(`sectionD.charges.${chargeIndex}.rateInr` as any, formatIntegerWithTwoDecimals(currentRate));
                return;
            }

            // Mark this charge as converting
            setConvertingRates(prev => new Set([...prev, `charge-${chargeIndex}`]));

            // Convert the rate to INR
            const convertedRate = await convertCurrency(rateNum, newCurrency, "INR");

            if (convertedRate > 0) {
                setValue(`sectionD.charges.${chargeIndex}.rateInr` as any, formatIntegerWithTwoDecimals(convertedRate.toString()));
                setConversionRates(prev => ({ ...prev, [`charge-${chargeIndex}`]: convertedRate }));
            } else {
                setError("Failed to fetch currency conversion rate. Please check your rate manually.");
            }
        } catch (err) {
            console.error("Currency conversion error:", err);
            setError("Error converting currency. Please try again.");
        } finally {
            setConvertingRates(prev => {
                const newSet = new Set(prev);
                newSet.delete(`charge-${chargeIndex}`);
                return newSet;
            });
        }
    };

    /* ─── Auto-calculate Amount (INR) = Qty * Rate (INR) ────────── */
    const calculateAmount = (chargeIndex: number) => {
        const qty = parseFloat(watch(`sectionD.charges.${chargeIndex}.qty` as any) as any) || 0;
        const rateInr = parseFloat(watch(`sectionD.charges.${chargeIndex}.rateInr` as any) as any) || 0;
        const amount = qty * rateInr;
        return formatIntegerWithTwoDecimals(amount.toString());
    };

    /* ─── Load ────────────────────────────────────────────────────────────── */
    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true);
                const res: any = await inquiryApi.getInquiryByToken(token);
                if (!res.success) { setError(res.message || "Failed to load inquiry"); return; }
                const { inquiry, submission: sub, formMode: mode } = res.data;
                setInquiryData(inquiry);
                setFormMode(mode);
                if (sub) {
                    reset({
                        sectionD: sub.sectionD,
                        sectionE: sub.sectionE,
                        sectionF: sub.sectionF,
                        sectionG: sub.sectionG,
                        sectionH: sub.sectionH,
                    });
                    if (sub.remarks) setRejectionRemarks(sub.remarks);
                    // restore chip/radio state
                    setDgShipment(sub.sectionF?.dgShipment || "");
                    setInsuranceRequired(sub.sectionF?.insuranceRequired || "");
                    setCustomsRequired(sub.sectionF?.customsRequired || "");
                    setScreeningRequired(sub.sectionF?.screeningRequired || "");
                    setAdditionalServices(sub.sectionF?.additionalServices || []);
                    setHandlingReqs(sub.sectionF?.handlingRequirements || []);
                }
            } catch (err) {
                setError("Failed to load inquiry form. Please try again.");
            } finally {
                setLoading(false);
            }
        };
        if (token) load();
    }, [token, reset]);

    /* ─── Submit ──────────────────────────────────────────────────────────── */
    const onSubmit = async (data: FormData) => {
        try {
            setSubmitting(true);
            const res: any = await inquiryApi.submitResponse(token, {
                sectionD: data.sectionD,
                sectionE: data.sectionE,
                sectionF: {
                    ...data.sectionF,
                    dgShipment,
                    insuranceRequired,
                    customsRequired,
                    screeningRequired,
                    additionalServices,
                    handlingRequirements: handlingReqs,
                },
                sectionG: data.sectionG,
                sectionH: data.sectionH,
            });
            if (res.success) {
                setFormMode("VIEW"); setSubmitted(true); setError(null); onSubmitSuccess?.();
            } else {
                setError(res.message || "Failed to submit form");
            }
        } catch (err: any) {
            setError(err.message || "Failed to submit form");
        } finally {
            setSubmitting(false);
        }
    };

    /* ─── Loading / Error states ──────────────────────────────────────────── */
    if (loading) return (
        <div className="flex items-center justify-center min-h-screen bg-muted">
            <div className="text-center">
                <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
                <p className="text-lg text-muted-foreground">Loading Air Freight Inquiry form...</p>
            </div>
        </div>
    );
    if (error && !inquiryData) return (
        <div className="flex items-center justify-center min-h-screen bg-muted">
            <div className="bg-card rounded-lg shadow-lg p-8 text-center max-w-md">
                <div className="text-crit text-5xl mb-4 font-bold">!</div>
                <h1 className="text-xl font-bold text-foreground mb-2">Error</h1>
                <p className="text-muted-foreground">{error}</p>
            </div>
        </div>
    );

    const sA = inquiryData?.sectionA || {};
    const sB = inquiryData?.sectionB || {};
    const sC = inquiryData?.sectionC || {};
    const isView = formMode === "VIEW";

    /* ═══ RENDER ══════════════════════════════════════════════════════════════ */
    return (
        <div className="min-h-screen bg-muted py-6">
            <div className="max-w-[1200px] mx-auto px-4">

                {/* ══ HEADER ════════════════════════════════════════════════════ */}
                <div className="bg-primary text-primary-foreground rounded-t-lg flex items-center justify-between px-6 py-4">
                    <div className="flex items-center gap-5">
                        <div className="rounded bg-card px-3 py-2" style={{ fontFamily: "Squada One, sans-serif", fontSize: "1.1rem" }}>
                            global-erp
                        </div>
                        <div className="border-l border-card/30 pl-5">
                            <h1 className="text-xl font-bold">Air Freight Inquiry Form</h1>
                            <p className="text-xs opacity-70">
                                Your Company Name &nbsp;|&nbsp; EPC &amp; Merchandise Exporter &nbsp;|&nbsp; Export-Import &amp; Logistics Supply Chain Division
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-6 text-right text-sm shrink-0">
                        <div><span className="block text-caption uppercase opacity-60">Ref. No.</span><span className="font-bold">{inquiryData?.referenceNumber || "-"}</span></div>
                        <div><span className="block text-caption uppercase opacity-60">Revision</span><span className="font-bold">Rev 01</span></div>
                        <div><span className="block text-caption uppercase opacity-60">Date</span><span className="font-bold">{new Date().toLocaleDateString("en-GB")}</span></div>
                    </div>
                </div>

                {/* ── Status banners ─────────────────────────────────────────────── */}
                {!isView && !submitted && inquiryData?.expiresAt && (
                    <div className="bg-warn-soft border-l-4 border-warn p-4">
                        <p className="text-warn font-semibold text-sm">
                            This form will expire on {new Date(inquiryData.expiresAt).toLocaleString("en-GB")}. Please submit your response before this deadline.
                        </p>
                    </div>
                )}
                {(isView || submitted) && (
                    <div className="bg-good-soft border-l-4 border-good p-4">
                        <p className="text-good font-semibold">Form submitted successfully. You can view your response below but cannot make further changes.</p>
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

                    {/* ══ A - INQUIRY DETAILS (read-only) ════════════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">A.&nbsp;&nbsp;INQUIRY DETAILS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
                            <ReadOnlyField label="Inquiry Ref. No." value={sA.inquiryRefNo} />
                            <ReadOnlyField label="Direction" value={sA.direction} />
                            <ReadOnlyField label="Service Type" value={sA.serviceType} />
                            <ReadOnlyField label="Service Level" value={sA.serviceLevel} />
                            <ReadOnlyField label="Preferred Airline" value={sA.preferredAirline} />
                            <ReadOnlyField label="AWB Prefix" value={sA.awbPrefix} />
                            <ReadOnlyField label="IATA Agent Code" value={sA.iataAgentCode} />
                            <ReadOnlyField
                                label="Validity Required Till"
                                value={sA.validityRequiredTill ? new Date(sA.validityRequiredTill).toLocaleDateString("en-GB") : ""}
                            />
                        </div>
                    </div>

                    {/* ══ B - CARGO DETAILS (read-only) ══════════════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">B.&nbsp;&nbsp;AIR FREIGHT CARGO DETAILS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
                            <ReadOnlyField label="Commodity Description" value={sB.commodityDescription} colSpan="col-span-2 md:col-span-4" multiline />
                            <ReadOnlyField label="No. of Packages" value={sB.noOfPackages} />
                            <ReadOnlyField label="Total Gross Weight (KG)" value={sB.totalGrossWeight} />
                            <ReadOnlyField label="Largest Piece (KG)" value={sB.largestPiece} />
                            <ReadOnlyField label="Total Volume (CBM)" value={sB.totalVolume} />
                            <ReadOnlyField label="Chargeable Weight (KG)" value={sB.chargeableWeight} />
                            <ReadOnlyField label="Dimensions (L×W×H cm)" value={sB.dimensions} />
                            <ReadOnlyField label="Unit Basis" value={sB.unitBasis} />
                            <ReadOnlyField label="Cargo Nature" value={sB.cargoNature} />
                            <ReadOnlyField label="DG Classification" value={sB.dgClassification} />
                            {/* conditional read-only extras */}
                            {sB.temperatureRange && <ReadOnlyField label="Temperature Range" value={sB.temperatureRange} />}
                            {sB.coldChainRequired && <ReadOnlyField label="Cold Chain Requirement" value={sB.coldChainRequired} />}
                            {sB.largestPieceDims && <ReadOnlyField label="Largest Piece Dims" value={sB.largestPieceDims} />}
                        </div>
                    </div>

                    {/* ══ C - ROUTING & SCHEDULE (read-only) ════════════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">C.&nbsp;&nbsp;ROUTING &amp; SCHEDULE</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
                            <ReadOnlyField label="Airport of Origin" value={sC.airportOfOrigin} />
                            <ReadOnlyField label="Airport of Destination" value={sC.airportOfDestination} />
                            <ReadOnlyField label="Place of Receipt" value={sC.placeOfReceipt} />
                            <ReadOnlyField label="Place of Delivery" value={sC.placeOfDelivery} />
                            <ReadOnlyField
                                label="Preferred Flight Date"
                                value={sC.preferredFlightDate ? new Date(sC.preferredFlightDate).toLocaleDateString("en-GB") : ""}
                            />
                            <ReadOnlyField
                                label="Required Delivery Date"
                                value={sC.requiredDeliveryDate ? new Date(sC.requiredDeliveryDate).toLocaleDateString("en-GB") : ""}
                            />
                            <ReadOnlyField label="Connections" value={sC.connections} />
                            <ReadOnlyField label="Transit Time" value={sC.transitTime} />
                        </div>
                    </div>

                    {/* ══ D - AIR FREIGHT RATE QUOTATION (vendor-editable) ══════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">
                                D.&nbsp;&nbsp;AIR FREIGHT RATE QUOTATION&nbsp;
                                <span className="font-normal text-xs opacity-80">(TO BE FILLED BY AIRLINE / AGENT / FORWARDER)</span>
                            </h2>
                        </div>
                        <div className="px-6 py-2 bg-primary/5 border-b border-primary/15 text-xs text-primary">
                            <strong>Note:</strong> Rates are based on Chargeable Weight = max(Gross Weight, CBM × 167 KG).
                            DG shipments require DGD. Rates subject to space confirmation.
                        </div>
                        <div className="overflow-x-auto min-w-0">
                            <table className="w-full text-sm border-collapse">
                                <thead>
                                    <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                                        <th className="px-3 py-2 text-left text-xs font-semibold w-10 border border-primary">S.No.</th>
                                        <th className="px-3 py-2 text-left text-xs font-semibold border border-primary">Charge Head</th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-36 border border-primary">Basis</th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-16 border border-primary">Qty</th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-24 border border-primary">
                                            Currency
                                            {!isView && (
                                                <div className="flex items-center justify-center gap-1 mt-1 font-normal text-caption normal-case">
                                                    <input type="checkbox" id="apply-all-cur" checked={applyAllCurrency}
                                                        onChange={(e) => setApplyAllCurrency(e.target.checked)}
                                                        className="h-3 w-3 accent-white cursor-pointer" />
                                                    <label htmlFor="apply-all-cur" className="cursor-pointer select-none">apply to all</label>
                                                </div>
                                            )}
                                        </th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-24 border border-primary">Rate</th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-24 border border-primary">Rate (INR)</th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Amount(INR)</th>
                                        <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Remarks</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {AIR_CHARGE_HEADS.map((ch, idx) => (
                                        <tr key={ch.sno} className={idx % 2 === 0 ? "bg-card" : "bg-primary/5"}>
                                            <td className="px-3 py-1.5 border border-border text-xs text-muted-foreground text-center">{ch.sno}</td>
                                            <td className="px-3 py-1.5 border border-border text-xs font-medium">{ch.name}</td>
                                            {/* Basis - dropdown */}
                                            <td className="px-1 py-1 border border-border">
                                                {isView ? (
                                                    <input {...register(`sectionD.charges.${ch.sno}.basis` as any)} disabled className={tblInput} />
                                                ) : (
                                                    <select {...register(`sectionD.charges.${ch.sno}.basis` as any)} className={tblSelect}
                                                        defaultValue={ch.basis}>
                                                        <option value="">-</option>
                                                        {CHARGE_BASIS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                                    </select>
                                                )}
                                            </td>
                                            {/* Qty column */}
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionD.charges.${ch.sno}.qty` as any)}
                                                    onBlur={(event) => {
                                                        setValue(`sectionD.charges.${ch.sno}.qty` as any, formatIntegerWithTwoDecimals(event.currentTarget.value));
                                                        // Auto-update amount when qty changes
                                                        setTimeout(() => {
                                                            const amount = calculateAmount(ch.sno);
                                                            setValue(`sectionD.charges.${ch.sno}.amount` as any, amount);
                                                        }, 0);
                                                    }}
                                                    disabled={isView} placeholder="0.00" className={tblInput} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <CurrencySelect
                                                    value={(watch(`sectionD.charges.${ch.sno}.currency` as any) as string) || ""}
                                                    onChange={(v) => {
                                                        setValue(`sectionD.charges.${ch.sno}.currency` as any, v);
                                                        // Auto-convert rate when currency changes
                                                        const currentRate = watch(`sectionD.charges.${ch.sno}.rateUsd` as any) as string;
                                                        if (currentRate) {
                                                            handleCurrencyAndRateChange(ch.sno, v, currentRate);
                                                        }
                                                    }}
                                                    disabled={isView}
                                                    compact
                                                />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionD.charges.${ch.sno}.rateUsd` as any)}
                                                    onBlur={(event) => {
                                                        setValue(`sectionD.charges.${ch.sno}.rateUsd` as any, formatIntegerWithTwoDecimals(event.currentTarget.value));
                                                        // Auto-convert rate when it changes
                                                        const currency = watch(`sectionD.charges.${ch.sno}.currency` as any) as string;
                                                        if (currency && currency !== "INR") {
                                                            handleCurrencyAndRateChange(ch.sno, currency, event.currentTarget.value);
                                                        } else if (currency === "INR") {
                                                            setValue(`sectionD.charges.${ch.sno}.rateInr` as any, formatIntegerWithTwoDecimals(event.currentTarget.value));
                                                        }
                                                    }}
                                                    disabled={isView} placeholder="0.00" className={tblInput} />
                                            </td>
                                            <td className="px-1 py-1 border border-border relative">
                                                <input {...register(`sectionD.charges.${ch.sno}.rateInr` as any)}
                                                    onBlur={(event) => setValue(`sectionD.charges.${ch.sno}.rateInr` as any, formatIntegerWithTwoDecimals(event.currentTarget.value))}
                                                    disabled={isView || convertingRates.has(`charge-${ch.sno}`)}
                                                    placeholder="0.00"
                                                    className={tblInput + (convertingRates.has(`charge-${ch.sno}`) ? " opacity-50" : "")} />
                                                {convertingRates.has(`charge-${ch.sno}`) && (
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                        <div className="animate-spin h-3 w-3 border-2 border-primary border-t-transparent rounded-full" />
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionD.charges.${ch.sno}.amount` as any)}
                                                    value={calculateAmount(ch.sno)}
                                                    readOnly
                                                    placeholder="0.00" className={tblInput + " bg-primary/8 text-primary font-semibold cursor-default"} />
                                            </td>
                                            <td className="px-1 py-1 border border-border">
                                                <input {...register(`sectionD.charges.${ch.sno}.remarks` as any)} disabled={isView} className={tblInput} />
                                            </td>
                                        </tr>
                                    ))}
                                    {/* Total row */}
                                    <tr className="bg-primary text-primary-foreground font-bold">
                                        <td className="px-3 py-2 border border-primary text-xs" colSpan={9}>TOTAL ESTIMATED COST (INR)</td>
                                        <td className="px-1 py-1 border border-primary">
                                            <input {...register("sectionD.totalAmount" as any)}
                                                readOnly
                                                placeholder="0.00"
                                                className={tblInput + " !bg-card/10 !text-white !border-white/30"} />
                                        </td>
                                        <td className="px-3 py-2 border border-primary"></td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ══ E - FLIGHT & SCHEDULE DETAILS (vendor-editable) ════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">
                                E.&nbsp;&nbsp;FLIGHT &amp; SCHEDULE DETAILS&nbsp;
                                <span className="font-normal text-xs opacity-80">(TO BE FILLED BY AGENT)</span>
                            </h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
                            {/* Airline / Flight No. - dropdown + manual */}
                            <div className="col-span-2">
                                <label className={lbl}>Airline / Flight No.</label>
                                <input type="text" list="airline-list" {...register("sectionE.airlineFlightNo")} disabled={isView}
                                    placeholder="Select or type airline + flight no." className={isView ? roInput : edInput} />
                                <datalist id="airline-list">
                                    {PREFERRED_AIRLINES.map((a) => <option key={a} value={a} />)}
                                </datalist>
                            </div>
                            {/* AWB Prefix dropdown */}
                            <div>
                                <label className={lbl}>AWB Prefix</label>
                                {isView ? (
                                    <input type="text" {...register("sectionE.awbPrefix")} disabled className={roInput} />
                                ) : (
                                    <select {...register("sectionE.awbPrefix")} className={edSelect}>
                                        <option value="">- Select -</option>
                                        {AWB_PREFIX_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>
                            <div>
                                <label className={lbl}>Chargeable Weight (KG)</label>
                                <input type="text" inputMode="decimal" {...register("sectionE.chargeableWeight")}
                                    onBlur={(event) => setValue("sectionE.chargeableWeight", formatIntegerWithTwoDecimals(event.currentTarget.value))}
                                    disabled={isView}
                                    className={isView ? roInput : edInput} />
                            </div>
                            {/* Dates */}
                            <div>
                                <label className={lbl}>Preferred Flight Date</label>
                                <input type={isView ? "text" : "date"} {...register("sectionE.preferredFlightDate")} disabled={isView}
                                    className={isView ? roInput : edInput} />
                            </div>
                            <div>
                                <label className={lbl}>Required Delivery Date</label>
                                <input type={isView ? "text" : "date"} {...register("sectionE.requiredDeliveryDate")} disabled={isView}
                                    className={isView ? roInput : edInput} />
                            </div>
                            <div>
                                <label className={lbl}>Departure</label>
                                <input type={isView ? "text" : "date"} {...register("sectionE.departure")} disabled={isView}
                                    className={isView ? roInput : edInput} />
                            </div>
                            <div>
                                <label className={lbl}>Arrival</label>
                                <input type={isView ? "text" : "date"} {...register("sectionE.arrival")} disabled={isView}
                                    className={isView ? roInput : edInput} />
                            </div>
                            {/* Rate Validity dropdown */}
                            <div>
                                <label className={lbl}>Rate Validity</label>
                                {isView ? (
                                    <input type="text" {...register("sectionE.rateValidity")} disabled className={roInput} />
                                ) : (
                                    <select {...register("sectionE.rateValidity")} className={edSelect}>
                                        <option value="">- Select -</option>
                                        {RATE_VALIDITY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>
                            <div>
                                <label className={lbl}>Transit Time</label>
                                <input type="text" {...register("sectionE.transitTime")} disabled={isView}
                                    placeholder="e.g. 48 hrs" className={isView ? roInput : edInput} />
                            </div>
                            <div>
                                <label className={lbl}>Connections (Via Airport)</label>
                                {isView ? (
                                    <input type="text" {...register("sectionE.connections")} disabled className={roInput} />
                                ) : (
                                    <AirportSearchInput
                                        value={watch("sectionE.connections") || ""}
                                        onChange={(v) => setValue("sectionE.connections" as any, v)}
                                        placeholder="Search via / transit airport..."
                                        mode="airport"
                                        className={edInput}
                                    />
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className={lbl}>Dimensions (L × W × H cm)</label>
                                <input type="text" {...register("sectionE.dimensions")} disabled={isView}
                                    placeholder="e.g. 120 × 80 × 90" className={isView ? roInput : edInput} />
                            </div>
                        </div>
                    </div>

                    {/* ══ F - AIR FREIGHT AGENT DETAILS (vendor-editable) ════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">
                                F.&nbsp;&nbsp;AIR FREIGHT AGENT DETAILS&nbsp;
                                <span className="font-normal text-xs opacity-80">(TO BE FILLED BY AGENT)</span>
                            </h2>
                        </div>
                        <div className="p-5 space-y-5">
                            {/* Basic details */}
                            <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
                                <div>
                                    <label className={lbl}>Company Name</label>
                                    <input type="text" {...register("sectionF.companyName")} disabled={isView}
                                        className={isView ? roInput : edInput} />
                                </div>
                                <div>
                                    <label className={lbl}>Contact Person</label>
                                    <input type="text" {...register("sectionF.contactPerson")} disabled={isView}
                                        className={isView ? roInput : edInput} />
                                </div>
                                <div>
                                    <label className={lbl}>Phone</label>
                                    <input type="tel" {...register("sectionF.phone")} disabled={isView}
                                        className={isView ? roInput : edInput} />
                                </div>
                                <div>
                                    <label className={lbl}>Email</label>
                                    <input type="email" {...register("sectionF.email")} disabled={isView}
                                        className={isView ? roInput : edInput} />
                                </div>
                                <div>
                                    <label className={lbl}>IATA Agent Code</label>
                                    {isView ? (
                                        <input type="text" {...register("sectionF.iataAgentCode")} disabled className={roInput} />
                                    ) : (
                                        <AirportSearchInput
                                            value={watch("sectionF.iataAgentCode") || ""}
                                            onChange={(v) => setValue("sectionF.iataAgentCode" as any, v)}
                                            placeholder="Search IATA code or airport..."
                                            mode="iata"
                                            className={edInput}
                                        />
                                    )}
                                </div>
                                <div>
                                    <label className={lbl}>Quote Reference No.</label>
                                    <input type="text" {...register("sectionF.quoteReferenceNo")} disabled={isView}
                                        className={isView ? roInput : edInput} />
                                </div>
                            </div>

                            {/* ── YES / NO radio fields ── */}
                            <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4 border-t pt-4">
                                <RadioGroup
                                    label="Dangerous Goods Shipment" name="dgShipment"
                                    options={["Yes", "No"]} value={dgShipment}
                                    onChange={setDgShipment} disabled={isView}
                                />
                                <RadioGroup
                                    label="Insurance Required" name="insuranceRequired"
                                    options={["Yes", "No"]} value={insuranceRequired}
                                    onChange={setInsuranceRequired} disabled={isView}
                                />
                                <RadioGroup
                                    label="Customs Clearance Required" name="customsRequired"
                                    options={["Yes", "No"]} value={customsRequired}
                                    onChange={setCustomsRequired} disabled={isView}
                                />
                                <RadioGroup
                                    label="Screening Required" name="screeningRequired"
                                    options={["Yes", "No"]} value={screeningRequired}
                                    onChange={setScreeningRequired} disabled={isView}
                                />
                            </div>

                            {/* ── Multi-select chips ── */}
                            <div className="border-t pt-4 space-y-4">
                                <ChipSelect
                                    label="Additional Services"
                                    options={ADDITIONAL_SERVICES}
                                    value={additionalServices}
                                    onChange={setAdditionalServices}
                                    disabled={isView}
                                />
                                <ChipSelect
                                    label="Handling Requirements"
                                    options={HANDLING_REQUIREMENTS}
                                    value={handlingReqs}
                                    onChange={setHandlingReqs}
                                    disabled={isView}
                                />
                            </div>
                        </div>
                    </div>

                    {/* ══ G - TERMS & CONDITIONS (vendor-editable) ═══════════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">G.&nbsp;&nbsp;TERMS &amp; CONDITIONS</h2>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
                            <div>
                                <label className={lbl}>Rate Validity</label>
                                {isView ? (
                                    <input type="text" {...register("sectionG.rateValidity")} disabled className={roInput} />
                                ) : (
                                    <select {...register("sectionG.rateValidity")} className={edSelect}>
                                        <option value="">- Select -</option>
                                        {RATE_VALIDITY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>
                            <div>
                                <label className={lbl}>Payment Terms</label>
                                {isView ? (
                                    <input type="text" {...register("sectionG.paymentTerms")} disabled className={roInput} />
                                ) : (
                                    <PaymentTermSelect
                                        value={(watch("sectionG.paymentTerms") as string) || ""}
                                        onChange={(v) => setValue("sectionG.paymentTerms" as any, v)}
                                    />
                                )}
                            </div>
                            <div>
                                <label className={lbl}>Free Storage Days</label>
                                <input type="number" min="0" {...register("sectionG.freeStorageDays")} disabled={isView}
                                    placeholder="e.g. 3" className={isView ? roInput : edInput} />
                            </div>
                            <div>
                                <label className={lbl}>Service Level</label>
                                {isView ? (
                                    <input type="text" {...register("sectionG.serviceLevel")} disabled className={roInput} />
                                ) : (
                                    <select {...register("sectionG.serviceLevel")} className={edSelect}>
                                        <option value="">- Select -</option>
                                        {SERVICE_LEVEL_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                )}
                            </div>
                            <div className="col-span-2 md:col-span-4">
                                <label className={lbl}>Special Conditions / Remarks</label>
                                <textarea rows={3} {...register("sectionG.specialConditions")} disabled={isView}
                                    className={isView ? roInput + " resize-none" : edInput + " resize-none"} />
                            </div>
                        </div>
                    </div>

                    {/* ══ H - APPROVAL & AUTHORIZATION (vendor-editable) ════════ */}
                    <div className="bg-card shadow mb-0.5 overflow-hidden">
                        <div className={sectionHeaderClass}>
                            <h2 className="text-sm font-bold tracking-wide">H.&nbsp;&nbsp;APPROVAL &amp; AUTHORIZATION</h2>
                        </div>
                        <div className="p-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                            <AuthCard title="Requested By" prefix="requestedBy" isView={isView} register={register} />
                            <AuthCard title="Checked By" prefix="checkedBy" isView={isView} register={register} />
                            <AuthCard title="Approved By" prefix="approvedBy" isView={isView} register={register} />
                        </div>
                    </div>

                    {/* ══ SUBMIT ════════════════════════════════════════════════ */}
                    {!isView && (
                        <div className="bg-card shadow rounded-b-lg p-5 flex items-center justify-between">
                            {error && <p className="text-crit text-sm">{error}</p>}
                            <div className="ml-auto">
                                <button type="submit" disabled={submitting}
                                    className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-primary-foreground font-semibold px-8 py-2.5 rounded-lg text-sm">
                                    {submitting
                                        ? <><span className="animate-spin h-4 w-4 border-2 border-card border-t-transparent rounded-full" /> Submitting...</>
                                        : "Submit Air Freight Response"
                                    }
                                </button>
                            </div>
                        </div>
                    )}
                </form>

                {/* Footer */}
                <div className="text-center py-4 text-xs text-muted-foreground/70 uppercase tracking-wider">
                    Confidential - Your Company Name | Mumbai, India
                </div>
            </div>
        </div>
    );
};

export default AirFreightInquiryForm;
