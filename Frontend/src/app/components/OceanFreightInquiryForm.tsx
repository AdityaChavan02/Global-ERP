import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { inquiryApi } from "../services/apiClient";
import { PortSearchInput } from "./PortSearchInput";
import { ShippingLineInput } from "./ShippingLineInput";
import { IncotermInput } from "./IncotermInput";
import { ContainerTypeSelect } from "./ContainerTypeSelect";
import { PaymentTermSelect } from "./PaymentTermSelect";
import { CurrencySelect } from "./CurrencySelect";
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
interface OceanFreightInquiryFormProps {
  token: string;
  onSubmitSuccess?: () => void;
}

/* ─── Charge heads ───────────────────────────────────────────────────────── */
type RowColor = "white" | "blue" | "pink" | "yellow";
interface ChargeHead { sno: number; name: string; color: RowColor; }

const CHARGE_HEADS: ChargeHead[] = [
  { sno: 1, name: "Base Ocean Freight", color: "white" },
  { sno: 2, name: "BAF (Bunker Adjustment Factor)", color: "white" },
  { sno: 3, name: "CAF (Currency Adjustment Factor)", color: "white" },
  { sno: 4, name: "PSS (Peak Season Surcharge)", color: "white" },
  { sno: 5, name: "GRI (General Rate Increase)", color: "white" },
  { sno: 6, name: "EBS (Emergency Bunker Surcharge)", color: "white" },
  { sno: 7, name: "LSS (Low Sulphur Surcharge)", color: "white" },
  { sno: 8, name: "THC - Origin", color: "blue" },
  { sno: 9, name: "THC - Destination", color: "blue" },
  { sno: 10, name: "ISPS Charges", color: "white" },
  { sno: 11, name: "Documentation Fee", color: "pink" },
  { sno: 12, name: "BL Fee / Express BL Fee", color: "pink" },
  { sno: 13, name: "Seal Charges", color: "pink" },
  { sno: 14, name: "VGM Declaration Fee", color: "white" },
  { sno: 15, name: "Container Deposit", color: "white" },
  { sno: 16, name: "Port Surcharge / Congestion Surcharge", color: "white" },
  { sno: 17, name: "War Risk Premium", color: "white" },
  { sno: 18, name: "Piracy Surcharge", color: "white" },
  { sno: 19, name: "Equipment Repositioning Surcharge", color: "white" },
  { sno: 20, name: "Low Water Surcharge", color: "white" },
  { sno: 21, name: "CFS Charges - Origin", color: "white" },
  { sno: 22, name: "CFS Charges - Destination", color: "white" },
  { sno: 23, name: "Consolidation Fee", color: "white" },
  { sno: 24, name: "De-consolidation Fee", color: "white" },
  { sno: 25, name: "Warehouse / Storage Charges", color: "white" },
  { sno: 26, name: "Handling Charges", color: "yellow" },
  { sno: 27, name: "Reefer Plug-in Charges (per day)", color: "yellow" },
  { sno: 28, name: "Reefer Monitoring Charges", color: "yellow" },
  { sno: 29, name: "ODC Surcharge", color: "white" },
  { sno: 30, name: "Demurrage (per day)", color: "pink" },
  { sno: 31, name: "Detention (per day)", color: "pink" },
  { sno: 32, name: "Insurance (if CIF/CIP)", color: "white" },
  { sno: 33, name: "Agency Fee", color: "white" },
  { sno: 34, name: "Inland Transport (Door to Port)", color: "blue" },
  { sno: 35, name: "Inland Transport (Port to Door)", color: "blue" },
  { sno: 36, name: "Customs Clearance", color: "pink" },
  { sno: 37, name: "Other Surcharges / Charges", color: "white" },
];

// Charge-category tints, on the product palette: port/handling = brand,
// documentation/penalties = critical, reefer = warning.
const ROW_BG: Record<RowColor, string> = {
  white: "bg-card",
  blue: "bg-primary/5",
  pink: "bg-crit/8",
  yellow: "bg-warn/8",
};

// CURRENCIES and CURRENCY_LABELS removed as they are now handled by CurrencySelect

const PER_UNIT_OPTIONS = [
  "Per Container", "Per B/L", "Per Shipment", "Per CBM", "Per W/M", "Per MT",
  "Per KG", "Per Package", "Per Pallet", "Per TEU", "Per FEU",
  "Per Container Per Day", "Flat Rate", "Per ft", "Per sq.m", "Per ton",
  "Per HBL", "Per piece", "Per drum", "Min", "Max",
];

// CONTAINER_TYPES removed as it is now handled by ContainerTypeSelect

// PAYMENT_TERMS_OPTIONS removed as it is now handled by PaymentTermSelect

const SAILING_FREQ_OPTIONS = [
  "Daily", "Weekly", "Bi-Weekly", "Twice Weekly", "Monthly", "On Request",
];

/* ─── Styles ─────────────────────────────────────────────────────────────── */
const sectionHeaderClass = "bg-primary text-white px-6 py-3";
const roInput = "mt-1 block w-full px-3 py-2 bg-muted border border-border rounded text-muted-foreground text-sm";
const edInput = "mt-1 block w-full px-3 py-2 border border-border rounded text-sm focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20";
const edSelect = "mt-1 block w-full px-3 py-2 pr-9 border border-border rounded-md text-sm bg-card text-foreground appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23010073' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_10px_center] focus:border-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed";
const tblInput = "w-full px-2 py-1 border border-border rounded text-xs focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/20";
const tblSelect = "w-full px-2 py-1 pr-6 border border-border rounded text-xs bg-card text-foreground appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23010073' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_6px_center] focus:border-primary/90 focus:outline-none focus:ring-1 focus:ring-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed";
const lbl = "text-foreground text-xs font-semibold uppercase tracking-wide";

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const ReadOnlyField: React.FC<{
  label: string; value?: string; colSpan?: string; multiline?: boolean;
}> = ({ label, value, colSpan, multiline }) => (
  <div className={colSpan || ""}>
    <label className={lbl}>{label}</label>
    {multiline
      ? <textarea value={value || ""} disabled rows={2} className={roInput + " resize-none"} />
      : <input type="text" value={formatFinancialOrWeightValue(label, value)} disabled className={roInput} />}
  </div>
);

const AuthCard: React.FC<{
  title: string; nameKey: string; sigKey: string; dateKey: string;
  isView: boolean; register: any;
}> = ({ title, nameKey, sigKey, dateKey, isView, register }) => (
  <div className="border border-border rounded-lg p-4">
    <h4 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wide">{title}</h4>
    <div className="space-y-3">
      {[
        { label: "Name", key: nameKey, type: "text" },
        { label: "Signature", key: sigKey, type: "text" },
        { label: "Date", key: dateKey, type: isView ? "text" : "date" },
      ].map(({ label, key, type }) => (
        <div key={key}>
          <label className="text-xs text-muted-foreground">{label}</label>
          <input type={type} {...register(key)} disabled={isView}
            className={isView ? roInput : edInput} />
        </div>
      ))}
    </div>
  </div>
);

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════════════ */
export const OceanFreightInquiryForm: React.FC<OceanFreightInquiryFormProps> = ({ token, onSubmitSuccess }) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inquiryData, setInquiryData] = useState<any>(null);
  const [formMode, setFormMode] = useState<"EDIT" | "VIEW">("EDIT");
  const [rejectionRemarks, setRejectionRemarks] = useState<string | null>(null);
  const [applyAllCurrency, setApplyAllCurrency] = useState(false);
  const [convertingRates, setConvertingRates] = useState<Set<string>>(new Set());

  const { register, handleSubmit, reset, setValue, watch } = useForm<FormData>();
  const firstRowCurrency = watch("sectionD.charges.1.currency");

  useEffect(() => {
    if (applyAllCurrency && firstRowCurrency) {
      CHARGE_HEADS.forEach((ch) => setValue(`sectionD.charges.${ch.sno}.currency` as any, firstRowCurrency));
      setValue("sectionD.totalCurrency" as any, firstRowCurrency);
    }
  }, [firstRowCurrency, applyAllCurrency, setValue]);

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
          reset({ sectionD: sub.sectionD, sectionE: sub.sectionE, sectionF: sub.sectionF, sectionG: sub.sectionG, sectionH: sub.sectionH });
          if (sub.remarks) setRejectionRemarks(sub.remarks);
        }
      } catch { setError("Failed to load inquiry form. Please try again."); }
      finally { setLoading(false); }
    };
    if (token) load();
  }, [token, reset]);

  /* ─── Submit ──────────────────────────────────────────────────────────── */
  const onSubmit = async (data: FormData) => {
    try {
      setSubmitting(true);
      const res: any = await inquiryApi.submitResponse(token, {
        sectionD: data.sectionD, sectionE: data.sectionE,
        sectionF: data.sectionF, sectionG: data.sectionG, sectionH: data.sectionH,
      });
      if (res.success) { setFormMode("VIEW"); setSubmitted(true); setError(null); onSubmitSuccess?.(); }
      else setError(res.message || "Failed to submit form");
    } catch (err: any) { setError(err.message || "Failed to submit form"); }
    finally { setSubmitting(false); }
  };

  /* ─── Guards ──────────────────────────────────────────────────────────── */
  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-muted">
      <div className="text-center">
        <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
        <p className="text-lg text-muted-foreground">Loading Ocean Freight Inquiry form...</p>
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
  const containerRows = sC?.containerRequirements || [];
  const dimensionRows = sC?.dimensionRows || [];
  const isView = formMode === "VIEW";

  /* ═══ RENDER ══════════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-muted py-6">
      <div className="max-w-[1200px] mx-auto px-4">

        {/* ══ HEADER ════════════════════════════════════════════════════════ */}
        <div className="bg-primary text-primary-foreground rounded-t-lg flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-5">
            <div className="rounded bg-card px-3 py-2" style={{ fontFamily: "Squada One, sans-serif", fontSize: "1.1rem" }}>
              global-erp
            </div>
            <div className="border-l border-card/30 pl-5">
              <h1 className="text-xl font-bold">Ocean Freight Inquiry Form</h1>
              <p className="text-xs opacity-70">
                Your Company Name &nbsp;|&nbsp; FCL - 20/40/ODC &amp; LCL Consolidation (NVOCC) &nbsp;|&nbsp; Export-Import &amp; Logistics Division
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

          {/* ══ A - INQUIRY DETAILS (read-only) ═══════════════════════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">A.&nbsp;&nbsp;INQUIRY DETAILS</h2>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <ReadOnlyField label="Inquiry Ref. No." value={sA.inquiryRefNo} />
              <ReadOnlyField label="Service Type" value={sA.serviceType} />
              <ReadOnlyField label="Carrier Name" value={sA.carrierName} />
              <ReadOnlyField label="Service Contract Ref." value={sA.serviceContractRef} />
              <ReadOnlyField label="Freight Mode" value={sA.freightMode} />
              <ReadOnlyField
                label="Validity Required Till"
                value={sA.validityRequiredTill ? new Date(sA.validityRequiredTill).toLocaleDateString("en-GB") : ""}
              />
              <ReadOnlyField label="Shipment Direction" value={sA.shipmentDirection} colSpan="col-span-2" />
            </div>
          </div>

          {/* ══ B - ROUTING DETAILS (read-only) ═══════════════════════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">B.&nbsp;&nbsp;ROUTING DETAILS</h2>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <div><label className={lbl}>Place of Receipt</label><PortSearchInput value={sB.placeOfReceipt || ""} onChange={() => { }} disabled className={roInput} /></div>
              <div><label className={lbl}>Place of Delivery</label><PortSearchInput value={sB.placeOfDelivery || ""} onChange={() => { }} disabled className={roInput} /></div>
              <div><label className={lbl}>Port of Loading (POL)</label><PortSearchInput value={sB.portOfLoading || ""} onChange={() => { }} disabled className={roInput} /></div>
              <div><label className={lbl}>Port of Discharge (POD)</label><PortSearchInput value={sB.portOfDischarge || ""} onChange={() => { }} disabled className={roInput} /></div>
              <ReadOnlyField label="CFS of Origin" value={sB.cfsOrigin} />
              <div className="col-span-2"><label className={lbl}>Preferred Route (Via)</label><PortSearchInput value={sB.preferredRoute || ""} onChange={() => { }} disabled className={roInput} /></div>
              <ReadOnlyField label="Preferred ETD" value={sB.preferredEtd ? new Date(sB.preferredEtd).toLocaleDateString("en-GB") : ""} />
              <ReadOnlyField label="Required ETA" value={sB.requiredEta ? new Date(sB.requiredEta).toLocaleDateString("en-GB") : ""} />
              <ReadOnlyField label="Transshipment" value={sB.transshipment} />
              <div><label className={lbl}>Incoterm</label><IncotermInput value={sB.incoterm || ""} onChange={() => { }} disabled className={roInput} /></div>
              <div className="col-span-2 md:col-span-4"><label className={lbl}>Preferred Shipping Line</label><ShippingLineInput value={sB.preferredShippingLine || ""} onChange={() => { }} disabled className={roInput} /></div>
            </div>
          </div>

          {/* ══ C - CARGO & CONTAINER DETAILS (read-only) ════════════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">C.&nbsp;&nbsp;CARGO &amp; CONTAINER DETAILS</h2>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <ReadOnlyField label="Commodity Description" value={sC.commodityDescription} colSpan="col-span-2 md:col-span-4" multiline />
              <ReadOnlyField label="HS Code" value={sC.hsCode} />
              <ReadOnlyField label="Total Net Weight (KG)" value={sC.totalNetWeight} />
              <ReadOnlyField label="Total Gross Weight (KG)" value={sC.totalGrossWeight} />
              <ReadOnlyField label="Total Volume (CBM)" value={sC.totalVolume} />
              <ReadOnlyField label="No. of Packages" value={sC.noOfPackages} />
              <ReadOnlyField label="Package Type" value={sC.packageType} />
              <ReadOnlyField label="Cargo Nature" value={sC.cargoNature} />
              <ReadOnlyField label="DG Class" value={sC.dgClass} />
              <ReadOnlyField label="Stackable" value={sC.stackable} />
              <ReadOnlyField label="Cargo Class" value={sC.cargoClass} />
            </div>

            {/* Container / Unit Requirements Table */}
            <div className="px-5 pb-4">
              <p className="text-xs font-semibold text-primary underline mb-2 mt-1">Container / Unit Requirements</p>
              <div className="overflow-x-auto border border-border rounded">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                      {["S.No.", "Container Type", "Qty", "Tare Wt (kg)", "Cargo Wt (kg)", "Commodity", "Temperature", "Special Req."].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(containerRows.length > 0 ? containerRows : [{}]).map((row: any, i: number) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-primary/5" : "bg-card"}>
                        <td className="px-3 py-1.5 text-muted-foreground/70">{i + 1}</td>
                        {(["containerType", "qty", "tareWt", "cargoWt", "commodity", "temperature", "specialReq"] as const).map(f => (
                          <td key={f} className="px-2 py-1.5">
                            <input disabled value={row[f] || ""} className={roInput + " !mt-0 !py-1"} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dimensions Table */}
            <div className="px-5 pb-5">
              <p className="text-xs font-semibold text-primary underline mb-2">Dimensions</p>
              <div className="overflow-x-auto border border-border rounded">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                      {["S.No.", "No. of Packages", "Length", "Width", "Height", "Unit"].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(dimensionRows.length > 0 ? dimensionRows : [{}]).map((row: any, i: number) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-primary/5" : "bg-card"}>
                        <td className="px-3 py-1.5 text-muted-foreground/70">{i + 1}</td>
                        {(["noOfPackages", "length", "width", "height", "unit"] as const).map(f => (
                          <td key={f} className="px-2 py-1.5">
                            <input disabled value={row[f] || ""} className={roInput + " !mt-0 !py-1"} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ══ D - RATE QUOTATION (vendor-editable) ════════════════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">
                D.&nbsp;&nbsp;RATE QUOTATION&nbsp;
                <span className="font-normal text-xs opacity-80">(TO BE FILLED BY CHA / FREIGHT FORWARDER / NVOCC / SHIPPING LINE)</span>
              </h2>
            </div>

            {/* Colour legend */}
            <div className="flex flex-wrap items-center gap-4 px-6 py-2 border-b border-border bg-muted text-xs text-muted-foreground">
              <span className="font-semibold">Legend:</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded bg-primary/15 border border-primary/30"></span>Port / Handling Charges</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded bg-crit/15 border border-crit/30"></span>Documentation / Penalties</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded bg-warn/15 border border-warn/30"></span>Reefer Charges</span>
            </div>

            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-primary text-primary-foreground [&_th]:bg-primary [&_th]:text-primary-foreground [&_th]:normal-case [&_th]:tracking-normal">
                    <th className="px-3 py-2 text-left text-xs font-semibold w-10 border border-primary">S.No.</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold border border-primary">Charge Head</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">
                      Currency
                      {!isView && (
                        <div className="flex items-center justify-center gap-1 mt-1 font-normal text-caption normal-case">
                          <input type="checkbox" id="apply-all-curr" checked={applyAllCurrency}
                            onChange={(e) => setApplyAllCurrency(e.target.checked)}
                            className="h-3 w-3 accent-white cursor-pointer" />
                          <label htmlFor="apply-all-curr" className="cursor-pointer select-none">apply to all</label>
                        </div>
                      )}
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-24 border border-primary">Rate</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Rate (INR)</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-20 border border-primary">Qty</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Amount (INR)</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Container Type</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Per Unit</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-28 border border-primary">Validity</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold w-32 border border-primary">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {CHARGE_HEADS.map((ch, idx) => (
                    <tr key={ch.sno} className={ROW_BG[ch.color]}>
                      <td className="px-3 py-1.5 border border-border text-xs text-muted-foreground/70 text-center">{ch.sno}</td>
                      <td className="px-3 py-1.5 border border-border text-xs font-medium text-foreground">{ch.name}</td>
                      <td className="px-1 py-1 border border-border">
                        <CurrencySelect
                          value={(watch(`sectionD.charges.${ch.sno}.currency` as any) as string) || ""}
                          onChange={(v) => {
                            setValue(`sectionD.charges.${ch.sno}.currency` as any, v);
                            // Auto-convert rate when currency changes
                            const currentRate = watch(`sectionD.charges.${ch.sno}.rate` as any) as string;
                            if (currentRate) {
                              handleCurrencyAndRateChange(ch.sno, v, currentRate);
                            }
                          }}
                          disabled={isView}
                          compact
                        />
                      </td>
                      <td className="px-1 py-1 border border-border">
                        <input
                          {...register(`sectionD.charges.${ch.sno}.rate` as any)}
                          onBlur={(event) => {
                            setValue(`sectionD.charges.${ch.sno}.rate` as any, formatIntegerWithTwoDecimals(event.currentTarget.value));
                            // Auto-convert rate when it changes
                            const currency = watch(`sectionD.charges.${ch.sno}.currency` as any) as string;
                            if (currency && currency !== "INR") {
                              handleCurrencyAndRateChange(ch.sno, currency, event.currentTarget.value);
                            } else if (currency === "INR") {
                              setValue(`sectionD.charges.${ch.sno}.rateInr` as any, formatIntegerWithTwoDecimals(event.currentTarget.value));
                            }
                          }}
                          disabled={isView}
                          placeholder="0.00"
                          className={tblInput}
                        />
                      </td>
                      {/* Rate (INR) - converted from Rate based on Currency */}
                      <td className="px-1 py-1 border border-border relative">
                        <input
                          {...register(`sectionD.charges.${ch.sno}.rateInr` as any)}
                          onBlur={(event) => setValue(`sectionD.charges.${ch.sno}.rateInr` as any, formatIntegerWithTwoDecimals(event.currentTarget.value))}
                          disabled={isView || convertingRates.has(`charge-${ch.sno}`)}
                          placeholder="0.00"
                          className={tblInput + (convertingRates.has(`charge-${ch.sno}`) ? " opacity-50" : "")}
                        />
                        {convertingRates.has(`charge-${ch.sno}`) && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="animate-spin h-3 w-3 border-2 border-primary border-t-transparent rounded-full" />
                          </div>
                        )}
                      </td>
                      {/* Qty */}
                      <td className="px-1 py-1 border border-border">
                        <input
                          {...register(`sectionD.charges.${ch.sno}.qty` as any)}
                          onBlur={(event) => {
                            setValue(`sectionD.charges.${ch.sno}.qty` as any, formatIntegerWithTwoDecimals(event.currentTarget.value));
                            // Auto-update amount when qty changes
                            setTimeout(() => {
                              const amount = calculateAmount(ch.sno);
                              setValue(`sectionD.charges.${ch.sno}.amount` as any, amount);
                            }, 0);
                          }}
                          disabled={isView}
                          placeholder="1"
                          type="number"
                          min="0"
                          step="any"
                          className={tblInput}
                        />
                      </td>
                      {/* Amount (INR) = Qty × Rate (INR) (read-only, auto-calculated) */}
                      <td className="px-1 py-1 border border-border">
                        <input
                          readOnly
                          value={calculateAmount(ch.sno)}
                          placeholder="-"
                          className={tblInput + " bg-primary/8 text-primary font-semibold cursor-default"}
                        />
                      </td>
                      <td className="px-1 py-1 border border-border">
                        {isView ? (
                          <input
                            {...register(`sectionD.charges.${ch.sno}.containerType` as any)}
                            disabled
                            className={tblInput}
                          />
                        ) : (
                          <ContainerTypeSelect
                            value={(watch(`sectionD.charges.${ch.sno}.containerType` as any) as string) || ""}
                            onChange={(v) => setValue(`sectionD.charges.${ch.sno}.containerType` as any, v)}
                            compact
                          />
                        )}
                      </td>
                      <td className="px-1 py-1 border border-border">
                        <select {...register(`sectionD.charges.${ch.sno}.perUnit` as any)} disabled={isView} className={tblSelect}>
                          <option value="">- Select -</option>
                          {PER_UNIT_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </td>
                      <td className="px-1 py-1 border border-border">
                        <input type={isView ? "text" : "date"} {...register(`sectionD.charges.${ch.sno}.validity` as any)} disabled={isView} className={tblInput} />
                      </td>
                      <td className="px-1 py-1 border border-border">
                        <input {...register(`sectionD.charges.${ch.sno}.remarks` as any)} disabled={isView} className={tblInput} />
                      </td>
                    </tr>
                  ))}
                  {/* Total row */}
                  <tr className="bg-primary text-primary-foreground font-bold">
                    <td className="px-3 py-2 border border-primary text-xs" colSpan={9}>TOTAL ESTIMATED COST (INR)</td>
                    <td className="px-2 py-1 border border-primary text-right font-mono text-sm">
                      {(() => {
                        const total = CHARGE_HEADS.reduce((sum, ch) => {
                          const rateInr = parseFloat((watch(`sectionD.charges.${ch.sno}.rateInr` as any) as string) || "0");
                          const qty = parseFloat((watch(`sectionD.charges.${ch.sno}.qty` as any) as string) || "0");
                          return sum + (isNaN(rateInr) || isNaN(qty) ? 0 : rateInr * qty);
                        }, 0);
                        return total > 0 ? total.toFixed(2) : "0.00";
                      })()}
                    </td>
                    <td className="px-3 py-2 border border-primary"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* ══ E - TRANSIT & SCHEDULE (vendor-editable) ════════════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">
                E.&nbsp;&nbsp;TRANSIT &amp; SCHEDULE INFORMATION&nbsp;
                <span className="font-normal text-xs opacity-80">(TO BE FILLED BY SERVICE PROVIDER)</span>
              </h2>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <div className="col-span-2">
                <label className={lbl}>Vessel Name / Voyage</label>
                <input type="text" {...register("sectionE.vesselName")} disabled={isView}
                  placeholder="e.g. MSC OSCAR - Voyage 032W"
                  className={isView ? roInput : edInput} />
              </div>
              {/* Sailing Frequency dropdown */}
              <div>
                <label className={lbl}>Sailing Frequency</label>
                {isView ? (
                  <input {...register("sectionE.sailingFrequency")} disabled className={roInput} />
                ) : (
                  <select {...register("sectionE.sailingFrequency")} className={edSelect}>
                    <option value="">- Select -</option>
                    {SAILING_FREQ_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                )}
              </div>
              {/* Transshipment radio-style select */}
              <div>
                <label className={lbl}>Transshipment</label>
                {isView ? (
                  <input {...register("sectionE.transshipment")} disabled className={roInput} />
                ) : (
                  <select {...register("sectionE.transshipment")} className={edSelect}>
                    <option value="">- Select -</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                )}
              </div>
              <div>
                <label className={lbl}>ETD</label>
                <input type={isView ? "text" : "date"} {...register("sectionE.etd")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>ETA</label>
                <input type={isView ? "text" : "date"} {...register("sectionE.eta")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Transit Time (Days)</label>
                <input type="text" {...register("sectionE.transitTimeDays")} disabled={isView}
                  placeholder="e.g. 18-21" className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Transshipment Port</label>
                <input type="text" {...register("sectionE.transshipmentPort")} disabled={isView}
                  placeholder="e.g. Colombo, Singapore"
                  className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Cutoff - Gate In</label>
                <input type={isView ? "text" : "date"} {...register("sectionE.cutoffGateIn")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Cutoff - Shipping Bill</label>
                <input type={isView ? "text" : "date"} {...register("sectionE.cutoffShippingBill")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Cutoff - SI Instructions</label>
                <input type={isView ? "text" : "date"} {...register("sectionE.cutoffSiInstructions")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Cutoff - VGM</label>
                <input type={isView ? "text" : "date"} {...register("sectionE.cutoffVgm")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
            </div>
          </div>

          {/* ══ F - TERMS & CONDITIONS (vendor-editable) ════════════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">F.&nbsp;&nbsp;TERMS &amp; CONDITIONS</h2>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <div>
                <label className={lbl}>Rate Validity</label>
                <input type={isView ? "text" : "date"} {...register("sectionF.rateValidity")} disabled={isView}
                  className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Payment Terms</label>
                {isView ? (
                  <input {...register("sectionF.paymentTerms")} disabled className={roInput} />
                ) : (
                  <PaymentTermSelect
                    value={(watch("sectionF.paymentTerms") as string) || ""}
                    onChange={(v) => setValue("sectionF.paymentTerms" as any, v)}
                  />
                )}
              </div>
              <div>
                <label className={lbl}>Free Days - Demurrage</label>
                <input type="number" min="0" {...register("sectionF.freeDaysDemurrage")} disabled={isView}
                  placeholder="e.g. 5" className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Free Days - Detention</label>
                <input type="number" min="0" {...register("sectionF.freeDaysDetention")} disabled={isView}
                  placeholder="e.g. 7" className={isView ? roInput : edInput} />
              </div>
              <div className="col-span-2 md:col-span-4">
                <label className={lbl}>Special Conditions / Remarks</label>
                <textarea rows={3} {...register("sectionF.specialConditions")} disabled={isView}
                  className={isView ? roInput + " resize-none" : edInput + " resize-none"} />
              </div>
            </div>
          </div>

          {/* ══ G - FREIGHT FORWARDER / NVOCC DETAILS (vendor-editable) ═ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">
                G.&nbsp;&nbsp;FREIGHT FORWARDER / CONSOLIDATOR / NVOCC DETAILS&nbsp;
                <span className="font-normal text-xs opacity-80">(TO BE FILLED BY SERVICE PROVIDER)</span>
              </h2>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
              <div>
                <label className={lbl}>Company Name</label>
                <input type="text" {...register("sectionG.companyName")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Contact Person</label>
                <input type="text" {...register("sectionG.contactPerson")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Designation</label>
                <input type="text" {...register("sectionG.designation")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Email</label>
                <input type="email" {...register("sectionG.email")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Phone</label>
                <input type="tel" {...register("sectionG.phone")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div>
                <label className={lbl}>Quote Reference No.</label>
                <input type="text" {...register("sectionG.quoteReferenceNo")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
              <div className="col-span-2 md:col-span-3">
                <label className={lbl}>Service Contract Ref.</label>
                <input type="text" {...register("sectionG.serviceContractRef")} disabled={isView} className={isView ? roInput : edInput} />
              </div>
            </div>
          </div>

          {/* ══ H - APPROVAL & AUTHORIZATION (vendor-editable) ══════════ */}
          <div className="bg-card shadow mb-0.5 overflow-hidden">
            <div className={sectionHeaderClass}>
              <h2 className="text-sm font-bold tracking-wide">H.&nbsp;&nbsp;APPROVAL &amp; AUTHORIZATION</h2>
            </div>
            <div className="p-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <AuthCard
                title="Requested By"
                nameKey="sectionH.requestedByName"
                sigKey="sectionH.requestedBySignature"
                dateKey="sectionH.requestedByDate"
                isView={isView} register={register}
              />
              <AuthCard
                title="Checked By"
                nameKey="sectionH.checkedByName"
                sigKey="sectionH.checkedBySignature"
                dateKey="sectionH.checkedByDate"
                isView={isView} register={register}
              />
              <AuthCard
                title="Approved By"
                nameKey="sectionH.approvedByName"
                sigKey="sectionH.approvedBySignature"
                dateKey="sectionH.approvedByDate"
                isView={isView} register={register}
              />
            </div>
          </div>

          {/* ══ SUBMIT ════════════════════════════════════════════════════ */}
          {!isView && (
            <div className="bg-card shadow rounded-b-lg p-5 flex items-center justify-between">
              {error && <p className="text-crit text-sm">{error}</p>}
              <div className="ml-auto">
                <button type="submit" disabled={submitting}
                  className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-primary-foreground font-semibold px-8 py-2.5 rounded-lg text-sm">
                  {submitting
                    ? <><span className="animate-spin h-4 w-4 border-2 border-card border-t-transparent rounded-full" /> Submitting...</>
                    : "Submit Ocean Freight Response"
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
