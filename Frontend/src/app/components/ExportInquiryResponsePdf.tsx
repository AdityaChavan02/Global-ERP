import { formatFinancialOrWeightValue, formatIntegerWithTwoDecimals } from "../utils/numberFormatting";
import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

export interface InquiryPrintData {
  id?: string;
  referenceNumber?: string;
  formType?: string;
  vendorEmail?: string;
  vendorId?: string;
  status?: string;
  submittedAt?: string | null;
  approvedAt?: string | null;
  reviewedBy?: string | null;
  remarks?: string | null;
  inquiry?: any;
  submission?: any;
}

const formTypeLabel = (formType?: string) => {
  if (formType === "AIR_FREIGHT") return "Air Freight Inquiry";
  if (formType === "PACKING_LABELLING_WH_RFQ") return "Packing, Labelling & Warehouse RFQ";
  if (formType === "CUSTOMS_CLEARANCE") return "Customs Clearance Inquiry";
  if (formType === "TRANSPORT" || formType === "ROAD_FREIGHT") return "Transport Inquiry";
  return "Ocean Freight Inquiry";
};

const OCEAN_CHARGE_HEADS = [
  "Base Ocean Freight", "BAF", "CAF", "PSS", "GRI", "EBS", "LSS", "THC - Origin", "THC - Destination", "ISPS Charges",
  "Documentation Fee", "BL Fee / Express BL Fee", "Seal Charges", "VGM Fee", "Container Deposit", "Port / Congestion Surcharge",
  "War Risk", "Piracy Surcharge", "Equipment Repositioning", "Low Water Surcharge", "CFS - Origin", "CFS - Destination",
  "Consolidation Fee", "De-consolidation Fee", "Warehouse / Storage", "Handling Charges", "Reefer Plug-in (per day)",
  "Reefer Monitoring", "ODC Surcharge", "Demurrage (per day)", "Detention (per day)", "Insurance", "Agency Fee",
  "Inland - Door to Port", "Inland - Port to Door", "Customs Clearance", "Other Charges",
];

const AIR_CHARGE_HEADS = [
  "Air Freight Rate", "Fuel Surcharge (FSC)", "Security Surcharge (SSC)", "Screening Charges", "AWB Fee",
  "Documentation Charges", "THC - Origin", "THC - Destination", "Customs Clearance - Origin", "Customs Clearance - Destination",
  "Warehousing / Storage", "X-Ray / Screening", "DG Handling Fee", "Live Animal Handling", "Valuable Cargo Handling",
  "Perishable Handling", "Oversize / Heavy Surcharge", "Inland - Door to Airport", "Inland - Airport to Door",
  "Insurance (CIP)", "Airline Devanning / ULD", "Other Charges",
];

const PL_CHARGE_HEADS = [
  "Packing Material Cost", "Packing Labor Charges", "ISPM-15 Treatment", "VCI Packaging", "Custom Crating (ODC)",
  "Palletization", "Shrink / Stretch Wrap", "Foam Padding / Cushioning", "Labelling - Material", "Labelling - Printing",
  "Labelling - Application", "Barcode Printing", "Metal Tag / Board Printing", "Marking (Stenciling)", "Quality Inspection",
  "Transportation (Door)", "Other Charges",
];

const WH_CHARGE_HEADS = [
  "Storage Rent (sq.ft./month)", "Storage Rent (CBM/month)", "Handling In", "Handling Out", "Loading / Unloading",
  "Labor (per hour)", "Weighment / Measurement", "Palletization", "Shrink Wrapping", "Forklift Charges", "Crane Charges (ODC)",
  "Insurance (per month)", "Security Charges", "Pest Control", "Fire Fighting Surcharge", "Electricity Surcharge",
  "Weekend / Holiday Surcharge", "Overtime", "Documentation / EDI", "Other Charges",
];

const v = (value: any): string => {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.filter(Boolean).join(", ");
  if (typeof value === "object") return Object.entries(value).map(([key, val]) => `${titleCase(key)}: ${v(val)}`).join("; ");
  return String(value);
};

const fmt = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const titleCase = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

const sectionHeader = (title: string) =>
  `<tr><td colspan="4" style="background:#010073;color:#fff;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;padding:7px 10px;">${title}</td></tr>`;

const labelCell = (label: string) =>
  `<td style="width:22%;border:1px solid #c8cfe0;padding:5px 8px;font-size:10px;font-weight:700;text-transform:uppercase;background:#eef0f8;">${label}</td>`;

const valueCell = (value: any) =>
  `<td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;color:#1a1a2e;">${Array.isArray(value) && value.some((row) => row && typeof row === "object") ? nestedTable(value) : value && typeof value === "object" ? nestedTable([value]) : v(value)}</td>`;

const isBlank = (value: any) => value === undefined || value === null || value === "";

const nestedTable = (rows: any[]) => {
  const objectRows = rows.filter((row) => row && typeof row === "object" && !Array.isArray(row));
  if (!objectRows.length) return v(rows);
  const keys = Array.from(new Set(objectRows.flatMap((row) => Object.keys(row))));
  return `<table style="width:100%;border-collapse:collapse;margin:2px 0;">
    <tr>${keys.map((key) => `<th style="border:1px solid #c8cfe0;background:#eef0f8;padding:4px 6px;font-size:9px;text-align:left;">${titleCase(key)}</th>`).join("")}</tr>
    ${objectRows.map((row) => `<tr>${keys.map((key) => `<td style="border:1px solid #c8cfe0;padding:4px 6px;font-size:10px;">${v(row[key])}</td>`).join("")}</tr>`).join("")}
  </table>`;
};

const chargeRows = (title: string, charges: any, formType?: string) => {
  const rows = charges?.rows || charges || {};
  const isOcean = formType === "OCEAN_FREIGHT";
  const isAir = formType === "AIR_FREIGHT";
  const heads = title.includes("F1") ? PL_CHARGE_HEADS : title.includes("F2") ? WH_CHARGE_HEADS : isAir ? AIR_CHARGE_HEADS : OCEAN_CHARGE_HEADS;
  const entries = heads.map((head, index) => {
    const key = String(index + 1);
    return [key, { ...((rows as any)[index + 1] || {}), name: head }];
  });
  const headerCells = isOcean
    ? ["S.No.", "Charge Head", "Currency", "Rate", "Rate (INR)", "Qty", "Amount (INR)", "Container Type", "Per Unit", "Validity", "Remarks"]
    : isAir
      ? ["S.No.", "Charge Head", "Basis", "Qty", "Currency", "Rate (USD)", "Rate (INR)", "Amount", "Remarks"]
      : ["S.No.", "Charge Head", "Unit", "Rate (INR)", "Qty / Duration", "Amount (INR)"];
  const rowCells = ([key, row]: any) => {
    const sno = Number(key);
    const head = heads[sno - 1] || row.name || `Charge ${key}`;
    if (isOcean) return [key, head, row.currency, formatIntegerWithTwoDecimals(row.rate), formatIntegerWithTwoDecimals(row.rateInr), row.qty, formatIntegerWithTwoDecimals(row.amount), row.containerType, row.perUnit, row.validity, row.remarks];
    if (isAir) return [
      key, head, row.basis, row.qty, row.currency,
      formatIntegerWithTwoDecimals(row.rateUsd || row.rate),
      formatIntegerWithTwoDecimals(row.rateInr),
      formatIntegerWithTwoDecimals(row.amount),
      row.remarks,
    ];
    return [
      key, head, row.unit,
      formatIntegerWithTwoDecimals(row.rate),
      row.qtyDuration || row.qty || row.duration,
      formatIntegerWithTwoDecimals(row.amount),
    ];
  };
  return `
    <div class="section-wrap">
      <table>
        ${sectionHeader(title)}
        <tr>${headerCells.map((header) => `<th style="border:1px solid #c8cfe0;background:#eef0f8;padding:5px 8px;font-size:10px;text-align:left;text-transform:uppercase;">${header}</th>`).join("")}</tr>
        ${entries.map((entry: any) => `<tr>${rowCells(entry).map((cell) => `<td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:10px;">${v(cell) || "-"}</td>`).join("")}</tr>`).join("")}
        ${(charges?.totalRate || charges?.totalUsd || charges?.totalInr || charges?.totalAmount || charges?.total) ? `<tr style="background:#010073;color:#fff;font-weight:700;">
          <td colspan="${Math.max(2, headerCells.length - 4)}" style="border:1px solid #010073;padding:6px 8px;font-size:10px;">TOTAL</td>
          <td style="border:1px solid #010073;padding:6px 8px;font-size:10px;">${v(charges.totalCurrency)}</td>
          <td style="border:1px solid #010073;padding:6px 8px;font-size:10px;">${v(formatIntegerWithTwoDecimals(charges.totalRate || charges.totalUsd || charges.total))}</td>
          <td style="border:1px solid #010073;padding:6px 8px;font-size:10px;">${v(formatIntegerWithTwoDecimals(charges.totalInr))}</td>
          <td style="border:1px solid #010073;padding:6px 8px;font-size:10px;">${v(formatIntegerWithTwoDecimals(charges.totalAmount))}</td>
        </tr>` : ""}
      </table>
    </div>`;
};

type FieldDef = { label: string; keys: string[]; date?: boolean };
type SectionDef = { title: string; data: any; fields: FieldDef[]; chargeTitle?: string; chargeData?: any };

const field = (label: string, ...keys: string[]): FieldDef => ({ label, keys });
const dateField = (label: string, ...keys: string[]): FieldDef => ({ label, keys, date: true });

const pick = (data: any, keys: string[]) => {
  for (const key of keys) {
    const value = data?.[key];
    if (!isBlank(value)) return value;
  }
  return "";
};

const displayFieldValue = (data: any, def: FieldDef) => {
  const value = pick(data, def.keys);
  if (def.date && value) return fmt(String(value));
  let displayVal = isBlank(value) ? "-" : formatFinancialOrWeightValue(def.label, value);
  if (displayVal !== "-") {
    const isWeight = /\bweight\b/i.test(def.label) || def.label.toLowerCase().includes("largest piece");
    if (isWeight) {
      const mainKey = def.keys[0];
      const unitVal = data?.[`${mainKey}Unit`] || "KG";
      if (!displayVal.includes(unitVal)) {
        displayVal = `${displayVal} ${unitVal}`;
      }
    }
  }
  return displayVal;
};

const renderFieldSection = (section: SectionDef) => {
  const rows: string[] = [];
  for (let i = 0; i < section.fields.length; i += 2) {
    const left = section.fields[i];
    const right = section.fields[i + 1];
    rows.push(`<tr>
      ${labelCell(left.label)}${valueCell(displayFieldValue(section.data, left))}
      ${right ? labelCell(right.label) + valueCell(displayFieldValue(section.data, right)) : labelCell("") + valueCell("")}
    </tr>`);
  }
  return `<div class="section-wrap"><table>${sectionHeader(section.title)}${rows.join("")}</table></div>`;
};

const approvalFields = [
  field("Requested By", "requestedByName"),
  field("Requested Signature", "requestedBySignature"),
  dateField("Requested Date", "requestedByDate"),
  field("Checked By", "checkedByName"),
  field("Checked Signature", "checkedBySignature"),
  dateField("Checked Date", "checkedByDate"),
  field("Approved By", "approvedByName"),
  field("Approved Signature", "approvedBySignature"),
  dateField("Approved Date", "approvedByDate"),
];

const buildSections = (formType: string | undefined, inquiry: any, submission: any): SectionDef[] => {
  const sA = inquiry.sectionA || {};
  const sB = inquiry.sectionB || {};
  const sC = inquiry.sectionC || {};
  const sDInq = inquiry.sectionD || {};
  const sD = submission.sectionD || {};
  const sE = submission.sectionE || {};
  const sF = submission.sectionF || {};
  const sF1 = submission.sectionF1 || {};
  const sF2 = submission.sectionF2 || {};
  const sG = submission.sectionG || {};
  const sH = submission.sectionH || {};

  if (formType === "AIR_FREIGHT") {
    return [
      { title: "A. Inquiry Details (Admin-Filled)", data: sA, fields: [
        field("Ref. No.", "inquiryRefNo"), field("Direction", "direction", "shipmentDirection"),
        field("Service Type", "serviceType"), field("Service Level", "serviceLevel"),
        field("Preferred Airline", "preferredAirline"), field("AWB Prefix", "awbPrefix"),
        field("IATA Agent Code", "iataAgentCode"), dateField("Validity Required Till", "validityRequiredTill"),
      ] },
      { title: "B. Cargo Details (Admin-Filled)", data: sB, fields: [
        field("Commodity", "commodityDescription"), field("No. of Packages", "noOfPackages"),
        field("Gross Weight", "totalGrossWeight"), field("Largest Piece", "largestPiece"),
        field("Volume (CBM)", "totalVolume"), field("Chargeable Weight", "chargeableWeight"),
        field("Dimensions", "dimensions"), field("Cargo Nature", "cargoNature"),
        field("DG Classification", "dgClassification"), field("Unit Basis", "unitBasis"),
      ] },
      { title: "C. Routing / Schedule (Admin-Filled)", data: sC, fields: [
        field("Airport of Origin", "airportOfOrigin"), field("Airport of Destination", "airportOfDestination"),
        field("Place of Receipt", "placeOfReceipt"), field("Place of Delivery", "placeOfDelivery"),
        dateField("Preferred Flight Date", "preferredFlightDate"), dateField("Required Delivery Date", "requiredDeliveryDate"),
        field("Connections", "connections"), field("Transit Time", "transitTime"),
      ] },
      { title: "D. Air Freight Rate Quotation (Vendor-Filled)", data: sD, fields: [], chargeTitle: "D. Air Freight Rate Quotation (Vendor-Filled)", chargeData: sD.charges },
      { title: "E. Flight & Schedule Details (Vendor-Filled)", data: sE, fields: [
        field("Airline / Flight No.", "airlineFlightNo"), field("AWB Prefix", "awbPrefix"),
        field("Chargeable Weight", "chargeableWeight"), field("Departure", "departure"),
        field("Arrival", "arrival"), field("Transit Time", "transitTime"),
        field("Connections", "connections"), field("Rate Validity", "rateValidity"),
        field("Dimensions", "dimensions"),
      ] },
      { title: "F. Air Freight Agent Details (Vendor-Filled)", data: sF, fields: [
        field("Company", "companyName"), field("Contact Person", "contactPerson"),
        field("Phone", "phone"), field("Email", "email"),
        field("IATA Agent Code", "iataAgentCode"), field("Quote Ref. No.", "quoteReferenceNo"),
        field("DG Shipment", "dgShipment"), field("Insurance Required", "insuranceRequired"),
        field("Customs Clearance", "customsRequired"), field("Screening Required", "screeningRequired"),
        field("Additional Services", "additionalServices"), field("Handling Requirements", "handlingRequirements"),
      ] },
      { title: "G. Terms & Conditions (Vendor-Filled)", data: sG, fields: [
        field("Rate Validity", "rateValidity"), field("Payment Terms", "paymentTerms"),
        field("Free Storage Days", "freeStorageDays"), field("Service Level", "serviceLevel"),
        field("Special Conditions", "specialConditions"),
      ] },
      { title: "H. Approval & Authorization (Vendor-Filled)", data: sH, fields: approvalFields },
    ];
  }

  if (formType === "PACKING_LABELLING_WH_RFQ") {
    return [
      { title: "A. Inquiry Details (Admin-Filled)", data: sA, fields: [
        field("Ref. No.", "inquiryRefNo"), field("Shipment Reference", "shipmentReference"),
        field("Warehouse Type", "warehouseType"), field("Purpose", "purpose"),
        field("Service Type", "serviceType"), dateField("Validity Required Till", "validityRequiredTill"),
      ] },
      { title: "B. Cargo & Packing Specifications (Admin-Filled)", data: sB, fields: [
        field("Commodity", "commodityDescription"), field("Quantity", "totalQuantity"),
        field("Unit", "unit"), field("Gross Weight", "grossWeight"),
        field("Dimensions", "dimensions"), field("Packing Material", "packingMaterial"),
        field("ISPM-15", "ispm15Compliance"), field("UN Packaging Code", "unPackagingCode"),
        field("Export Destination", "exportDestination"), field("Special Packing Instructions", "specialPackingInstructions", "specialPackingInstructionsOther"),
      ] },
      { title: "C. Labelling Requirements (Admin-Filled)", data: sC, fields: [
        field("Label Type", "labelType"), field("Label Material", "labelMaterial"),
        field("Label Size (mm)", "labelSize"), field("Total Labels", "totalLabels"),
        field("Labels per Package", "labelsPerPackage"), field("Colors", "colors"),
        field("Barcode Required", "barcodeRequired"), field("Compliance Marks", "complianceMarks"),
        field("Label Content Details", "labelContentDetails"),
      ] },
      { title: "D. Storage Requirements (Admin-Filled)", data: sDInq, fields: [
        field("Total Area (sq.ft.)", "totalArea"), field("Volume (CBM)", "totalVolume"),
        field("Approx. Weight", "approxWeight"), field("No. of Packages", "noOfPackages"),
        dateField("Storage From", "storageDurationFrom"), dateField("Storage To", "storageDurationTo"),
        field("Cargo Nature", "cargoNature"), field("Temperature", "temperatureRequirement"),
        field("Stacking Allowed", "stackingAllowed"),
      ] },
      { title: "E. Warehouse Facility Details (Vendor-Filled)", data: sE, fields: [
        field("Warehouse Name & Address", "warehouseNameAddress"), field("Warehouse Type", "warehouseType"),
        field("Total Area (sq.ft.)", "totalArea"), field("Covered Area (sq.ft.)", "coveredArea"),
        field("Working Hours", "workingHours"), field("Quote Validity", "quoteValidity"),
        field("Lead Time (Days)", "leadTime"), field("CCTV Surveillance", "cctvSurveillance"),
        field("Fire Fighting System", "fireFightingSystem"), field("AEO Certified", "aeoCertified"),
        field("ISPS Compliant", "ispsCompliant"), field("Pest Control", "pestControl"),
      ] },
      { title: "F1. Packing & Labelling Charges (Vendor-Filled)", data: sF1, fields: [], chargeTitle: "F1. Packing & Labelling Charges (Vendor-Filled)", chargeData: sF1.charges },
      { title: "F2. Warehouse Charges (Vendor-Filled)", data: sF2, fields: [], chargeTitle: "F2. Warehouse Charges (Vendor-Filled)", chargeData: sF2.charges },
      { title: "G. Vendor / Warehouse Details (Vendor-Filled)", data: sG, fields: [
        field("Vendor Name", "vendorName"), field("Contact Person", "contactPerson"),
        field("Warehouse Name", "warehouseName"), field("Address", "address"),
        field("Total Area (sq.ft.)", "totalArea"), field("Pest Control", "pestControl"),
        field("ISPS Compliant", "ispsCompliant"), field("AEO Certified", "aeoCertified"),
        field("Working Hours", "workingHours"), field("CCTV Surveillance", "cctvSurveillance"),
        field("Fire Fighting System", "fireFightingSystem"), field("Quote Validity", "quoteValidity"),
        field("Lead Time (Days)", "leadTime"),
      ] },
      { title: "H. Approval & Authorization (Vendor-Filled)", data: sH, fields: approvalFields },
    ];
  }

  return [
    { title: "A. Inquiry Details (Admin-Filled)", data: sA, fields: [
      field("Ref. No.", "inquiryRefNo"), field("Direction", "direction", "shipmentDirection"),
      field("Service Type", "serviceType"), field("Service Level", "serviceLevel"),
      field("Carrier Name", "carrierName"), field("Freight Mode", "freightMode"),
      field("Service Contract Ref.", "serviceContractRef"), dateField("Validity Required Till", "validityRequiredTill"),
    ] },
    { title: "B. Cargo Details (Admin-Filled)", data: sC, fields: [
      field("Commodity", "commodityDescription"), field("HS Code", "hsCode"),
      field("Net Weight", "totalNetWeight"), field("Gross Weight", "totalGrossWeight"),
      field("Volume (CBM)", "totalVolume"), field("Packages", "noOfPackages"),
      field("Package Type", "packageType"), field("Cargo Nature", "cargoNature"),
      field("DG Class", "dgClass"), field("Stackable", "stackable"),
      field("Cargo Class", "cargoClass"), field("Dimensions", "dimensionRows"),
      field("Container Requirements", "containerRequirements"),
    ] },
    { title: "C. Routing / Schedule (Admin-Filled)", data: sB, fields: [
      field("Place of Receipt", "placeOfReceipt"), field("Place of Delivery", "placeOfDelivery"),
      field("POL", "portOfLoading"), field("POD", "portOfDischarge"),
      dateField("Preferred ETD", "preferredEtd"), dateField("Required ETA", "requiredEta"),
      field("Incoterm", "incoterm"), field("Shipping Line", "preferredShippingLine"),
      field("CFS Origin", "cfsOrigin"), field("CFS Destination", "cfsDestination"),
      field("Preferred Route", "preferredRoute"), field("Transshipment", "transshipment"),
    ] },
    { title: "D. Rate Quotation (Vendor-Filled)", data: sD, fields: [], chargeTitle: "D. Rate Quotation (Vendor-Filled)", chargeData: sD.charges },
    { title: "E. Transit & Schedule (Vendor-Filled)", data: sE, fields: [
      field("Vessel / Voyage", "vesselName"), dateField("ETD", "etd"),
      dateField("ETA", "eta"), field("Transit Time (Days)", "transitTimeDays"),
      field("Sailing Frequency", "sailingFrequency"), field("Transshipment", "transshipment"),
      field("Transshipment Port", "transshipmentPort"), field("Cutoff - Gate In", "cutoffGateIn"),
      field("Cutoff - Shipping Bill", "cutoffShippingBill"), field("Cutoff - SI", "cutoffSiInstructions"),
      field("Cutoff - VGM", "cutoffVgm"),
    ] },
    { title: "F. Terms & Conditions (Vendor-Filled)", data: sF, fields: [
      field("Rate Validity", "rateValidity"), field("Payment Terms", "paymentTerms"),
      field("Free Days - Demurrage", "freeDaysDemurrage"), field("Free Days - Detention", "freeDaysDetention"),
      field("Special Conditions", "specialConditions"),
    ] },
    { title: "G. Freight Forwarder / NVOCC Details (Vendor-Filled)", data: sG, fields: [
      field("Company", "companyName"), field("Contact Person", "contactPerson"),
      field("Designation", "designation"), field("Email", "email"),
      field("Phone", "phone"), field("Quote Ref. No.", "quoteReferenceNo"),
      field("Service Contract Ref.", "serviceContractRef"),
    ] },
    { title: "H. Approval & Authorization (Vendor-Filled)", data: sH, fields: approvalFields },
  ];
};

export function buildInquiryResponsePDFHtml(data: InquiryPrintData): string {
  const inquiry = data.inquiry || {};
  const submission = data.submission || data;
  const formType = data.formType || inquiry.formType;
  const approvedAt = data.approvedAt || submission.approvedAt;
  const sections = buildSections(formType, inquiry, submission);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>${formTypeLabel(formType)} - ${v(data.referenceNumber || inquiry.referenceNumber)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #1a1a2e; background: #fff; padding: 12px; outline: 2px solid #010073; outline-offset: -2px; }
  @page { size: A4; margin: 10mm; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .no-print { display:none!important; } .page-border-frame { display:block; position:fixed; inset:0; border:2px solid #010073; pointer-events:none; z-index:9999; } }
  .page-border-frame { display:none; }
  .page { max-width: 780px; margin: 0 auto; }
  table { width:100%; border-collapse:collapse; }
  td, th { vertical-align:middle; }
  .section-wrap { margin-bottom:14px; border:1px solid #c8cfe0; border-radius:3px; overflow:hidden; }
  .footer-bar { border-top:2px solid #010073; margin-top:18px; padding-top:6px; display:flex; justify-content:space-between; font-size:9px; color:#555; }
</style>
</head>
<body>
<div class="page-border-frame"></div>
<div class="page">
  <div class="no-print" style="text-align:right;margin-bottom:12px;display:flex;gap:8px;justify-content:flex-end;">
    <button onclick="window.print()" style="background:#010073;color:#fff;border:none;padding:9px 22px;border-radius:6px;font-size:13px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
    <button onclick="window.close()" style="background:#f1f5f9;color:#374151;border:1px solid #d1d5db;padding:9px 18px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;">Close</button>
  </div>
  <table style="margin-bottom:10px;">
    <tr>
      <td style="width:120px;vertical-align:top;font-family:'Squada One',sans-serif;font-size:20px;color:#010073;">global-erp</td>
      <td style="text-align:center;vertical-align:middle;">
        <div style="font-size:14px;font-weight:400;color:#010073;text-transform:uppercase;">${COMPANY_INFO.name}</div>
        <div style="font-size:16px;font-weight:400;color:#010073;text-transform:uppercase;letter-spacing:1px;margin-top:2px;">${formTypeLabel(formType)}</div>
        <div style="font-size:9px;color:#666;margin-top:4px;">Approved Vendor Response Print</div>
      </td>
      <td style="width:170px;text-align:right;vertical-align:top;font-size:10px;color:#333;line-height:1.8;">
        <div><strong>Ref:</strong> ${v(data.referenceNumber || inquiry.referenceNumber)}</div>
        <div><strong>Status:</strong> ${v(data.status || submission.status)}</div>
        <div><strong>Approved:</strong> ${fmt(approvedAt)}</div>
        <div><strong>Vendor:</strong> ${v(data.vendorEmail || submission.vendorEmail)}</div>
      </td>
    </tr>
  </table>
  <hr style="border:none;border-top:2px solid #010073;margin-bottom:12px;"/>
  <div class="section-wrap"><table>${sectionHeader("Approval Information")}<tr>${labelCell("Approved By")}${valueCell(data.reviewedBy || submission.reviewedBy)}${labelCell("Approval Date")}${valueCell(fmt(approvedAt))}</tr><tr>${labelCell("Remarks")}${valueCell(data.remarks || submission.remarks)}${labelCell("Submission Date")}${valueCell(fmt(data.submittedAt || submission.submittedAt))}</tr></table></div>
  ${sections.map((section) => section.chargeTitle ? chargeRows(section.chargeTitle, section.chargeData, formType) : renderFieldSection(section)).join("")}
  <div class="footer-bar"><span>${COMPANY_INFO.name} | Export Inquiry Archive</span><span>Generated ${fmt(new Date().toISOString())}</span></div>
</div>
</body>
</html>`;
}

export function printInquiryResponse(data: InquiryPrintData): void {
  const html = buildInquiryResponsePDFHtml(data);
  const win = window.open("", "_blank", "width=1000,height=800");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 600);
}
