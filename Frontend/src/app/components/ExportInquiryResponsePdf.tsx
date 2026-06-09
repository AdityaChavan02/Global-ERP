import logoSrc from "../../imports/image-1.png";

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

const v = (value: any): string => {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.filter(Boolean).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const fmt = (value?: string | null) => value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

const titleCase = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

const sectionHeader = (title: string) =>
  `<tr><td colspan="4" style="background:#010073;color:#fff;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;padding:7px 10px;">${title}</td></tr>`;

const labelCell = (label: string) =>
  `<td style="width:22%;border:1px solid #c8cfe0;padding:5px 8px;font-size:10px;font-weight:700;text-transform:uppercase;background:#eef0f8;">${label}</td>`;

const valueCell = (value: any) =>
  `<td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;color:#1a1a2e;">${v(value)}</td>`;

const objectRows = (data: Record<string, any> = {}) => {
  const entries = Object.entries(data).filter(([, value]) => value !== undefined && value !== null && value !== "");
  if (!entries.length) return `<tr>${valueCell("No data available")}</tr>`;
  const rows: string[] = [];
  for (let i = 0; i < entries.length; i += 2) {
    const [k1, v1] = entries[i];
    const [k2, v2] = entries[i + 1] || ["", ""];
    rows.push(`<tr>${labelCell(titleCase(k1))}${valueCell(v1)}${k2 ? labelCell(titleCase(k2)) + valueCell(v2) : labelCell("") + valueCell("")}</tr>`);
  }
  return rows.join("");
};

const chargeRows = (charges: any) => {
  const rows = charges?.rows || charges || {};
  const entries = Object.entries(rows).filter(([, value]: any) => value && typeof value === "object" && (value.rate || value.amount || value.unit));
  if (!entries.length) return "";
  return `
    <div class="section-wrap">
      <table>
        ${sectionHeader("Vendor Charges")}
        <tr>
          ${labelCell("S.No.")}${labelCell("Unit")}${labelCell("Rate")}${labelCell("Amount")}
        </tr>
        ${entries.map(([key, row]: any) => `<tr>${valueCell(key)}${valueCell(row.unit)}${valueCell(row.rate)}${valueCell(row.amount)}</tr>`).join("")}
        ${charges?.total ? `<tr>${labelCell("Total")}${valueCell("")}${valueCell("")}${valueCell(charges.total)}</tr>` : ""}
      </table>
    </div>`;
};

export function buildInquiryResponsePDFHtml(data: InquiryPrintData): string {
  const inquiry = data.inquiry || {};
  const submission = data.submission || data;
  const formType = data.formType || inquiry.formType;
  const approvedAt = data.approvedAt || submission.approvedAt;

  const inquirySections = [
    ["A. Inquiry Information", inquiry.sectionA],
    ["B. Inquiry Details", inquiry.sectionB],
    ["C. Routing / Cargo Details", inquiry.sectionC],
    ...(inquiry.sectionD ? [["D. Additional Inquiry Details", inquiry.sectionD]] : []),
  ];
  const vendorSections = [
    ["Vendor Response - Section D", submission.sectionD],
    ["Vendor Response - Section E", submission.sectionE],
    ["Vendor Response - Section F", submission.sectionF],
    ["Vendor Response - Section F1", submission.sectionF1],
    ["Vendor Response - Section F2", submission.sectionF2],
    ["Vendor Details", submission.sectionG],
    ["Approval & Authorization", submission.sectionH],
  ].filter(([, section]) => section && Object.keys(section).length > 0);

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
      <td style="width:120px;vertical-align:top;"><img src="${logoSrc}" alt="COMPANY Logo" style="width:100px;height:auto;display:block;object-fit:contain;" /></td>
      <td style="text-align:center;vertical-align:middle;">
        <div style="font-size:14px;font-weight:400;color:#010073;text-transform:uppercase;">[Company Name]</div>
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
  ${inquirySections.map(([title, section]) => `<div class="section-wrap"><table>${sectionHeader(title as string)}${objectRows(section as any)}</table></div>`).join("")}
  ${vendorSections.map(([title, section]) => `${chargeRows((section as any)?.charges)}<div class="section-wrap"><table>${sectionHeader(title as string)}${objectRows(section as any)}</table></div>`).join("")}
  <div class="footer-bar"><span>[Company Name] | Export Inquiry Archive</span><span>Generated ${fmt(new Date().toISOString())}</span></div>
</div>
</body>
</html>`;
}

export function printInquiryResponse(data: InquiryPrintData): void {
  const html = buildInquiryResponsePDFHtml(data);
  const win = window.open("", "_blank", "noopener,noreferrer,width=1000,height=800");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 600);
}
