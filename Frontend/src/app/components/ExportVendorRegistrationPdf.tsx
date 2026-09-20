/**
 * VendorRegistrationPDF
 * Renders the company's Vendor Registration Form (VRF/EXP/01) as a printable HTML page
 * that exactly matches the official form layout shown in the design screenshots.
 *
 * Usage:
 *   const html = buildVendorRegistrationPDFHtml(vendor);
 *   const win = window.open("", "_blank");
 *   win.document.write(html);
 *   win.document.close();
 *   win.focus();
 *   win.print();
 */

// Vite resolves this import to a URL (or inline base64 for small assets).
// We embed it directly in the HTML string so the PDF is fully self-contained
// even when opened in a new blank window with no server context.

import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

export interface VendorPDFData {
  vendorId?: string;
  vendorName: string;
  companyName?: string | null;
  contactPerson?: string | null;
  email: string;
  phone?: string | null;
  approvedAt?: string | null;
  revisionCount?: number;
  registrationData?: {
    companyProfile?: Record<string, any>;
    bankDetails?: Record<string, any>;
    serviceCapabilities?: Record<string, any>;
    experience?: Array<Record<string, any>>;
    financial?: Array<Record<string, any>>;
    personnel?: Array<Record<string, any>>;
    compliance?: Record<string, any>;
  };
}

const v = (val: any): string => {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.filter(Boolean).join(", ");
  return String(val);
};

const cell = (value: any, extra = "") =>
  `<td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;color:#1a1a2e;${extra}">${v(value)}</td>`;

const labelCell = (text: string, extra = "") =>
  `<td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;color:#1a1a2e;background:#eef0f8;white-space:nowrap;${extra}">${text}</td>`;

const sectionHeader = (letter: string, title: string) =>
  `<tr><td colspan="100%" style="background:#010073;color:#fff;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:7px 10px;">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;background:rgba(255,255,255,0.2);border-radius:3px;font-size:10px;font-weight:800;margin-right:8px;">${letter}</span>${title}
    </td></tr>`;

const checkBox = (checked: boolean) =>
  `<span style="display:inline-block;width:11px;height:11px;border:1.5px solid #555;border-radius:2px;margin-right:3px;vertical-align:middle;background:${checked ? "#010073" : "#fff"};position:relative;">
        ${checked ? '<span style="position:absolute;top:-1px;left:1px;color:#fff;font-size:9px;font-weight:900;">&#10003;</span>' : ""}
    </span>`;

export function buildVendorRegistrationPDFHtml(vendor: VendorPDFData): string {
  const cp = vendor.registrationData?.companyProfile || {};
  const bank = vendor.registrationData?.bankDetails || {};
  const sc = vendor.registrationData?.serviceCapabilities || {};
  const exp: Array<Record<string, any>> = vendor.registrationData?.experience || Array(4).fill({});
  const fin: Array<Record<string, any>> = vendor.registrationData?.financial || Array(4).fill({});
  const personnel: Array<Record<string, any>> = vendor.registrationData?.personnel || [];
  const compliance: Record<string, any> = vendor.registrationData?.compliance || {};

  const approvedDate = vendor.approvedAt
    ? new Date(vendor.approvedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";

  const logisticsModes = ["Air", "Sea", "Rail", "Road"];
  const selectedModes: string[] = Array.isArray(sc.logisticsModes) ? sc.logisticsModes : [];

  const date = new Date();
  const currentYear = date.getFullYear();
  const startYear = date.getMonth() < 3 ? currentYear - 1 : currentYear;
  const financialYears = Array.from({ length: 4 }, (_, i) => {
      const yr = startYear - i;
      return `FY ${yr}-${(yr + 1).toString().slice(-2)}`;
  });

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

  // Ensure 4 experience entries
  const expRows = Array.from({ length: 4 }, (_, i) => exp[i] || {});
  // Ensure 4 financial entries
  const finRows = Array.from({ length: 4 }, (_, i) => fin[i] || {});
  // Ensure at least 4 personnel rows
  const personnelRows = Array.from({ length: Math.max(4, personnel.length) }, (_, i) => personnel[i] || {});

  const tableStyle = `width:100%;border-collapse:collapse;margin-bottom:0;`;
  const thStyle = `background:#010073;color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;padding:6px 8px;border:1px solid #010073;text-align:center;`;
  const thLeftStyle = `${thStyle}text-align:left;`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Vendor Registration Form - ${v(cp.legalName) || vendor.vendorName}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #1a1a2e; background: #fff; padding: 12px; }
  @page { size: A4; margin: 10mm; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none !important; }
    .page-break { page-break-before: always; }
    /* Fixed border frame - repeats on every printed page */
    .page-border-frame {
      display: block;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      border: 2px solid #010073;
      pointer-events: none;
      z-index: 9999;
    }
  }
  /* Screen preview border */
  .page-border-frame {
    display: none; /* hidden on screen - body outline handles it */
  }
  body {
    outline: 2px solid #010073;
    outline-offset: -2px;
  }
  .page { max-width: 780px; margin: 0 auto; padding: 0; }
  table { width: 100%; border-collapse: collapse; }
  td, th { vertical-align: middle; }
  .section-wrap { margin-bottom: 14px; border: 1px solid #c8cfe0; border-radius: 3px; overflow: hidden; }
  .footer-bar { border-top: 2px solid #010073; margin-top: 18px; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9px; color: #555; }
</style>
</head>
<body>
<div class="page-border-frame"></div>
<div class="page">

  <!-- PRINT BUTTON (hidden on print) -->
  <div class="no-print" style="text-align:right;margin-bottom:12px;display:flex;gap:8px;justify-content:flex-end;">
    <button onclick="window.print()" style="background:#010073;color:#fff;border:none;padding:9px 22px;border-radius:6px;font-size:13px;font-weight:700;cursor:pointer;letter-spacing:0.3px;">Print / Save as PDF</button>
    <button onclick="window.close()" style="background:#f1f5f9;color:#374151;border:1px solid #d1d5db;padding:9px 18px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;">Close</button>
  </div>

  <!-- FORM BORDER WRAPPER (body border handles per-page border) -->

  <!-- HEADER -->
  <table style="margin-bottom:10px;">
    <tr>
      <td style="width:120px;vertical-align:top;font-family:'Squada One',sans-serif;font-size:20px;color:#010073;">global-erp</td>
      <td style="text-align:center;vertical-align:middle;">
        <div style="font-size:14px;font-weight:400;color:#010073;text-transform:uppercase;letter-spacing:0.5px;">${COMPANY_INFO.name}</div>
        <div style="font-size:16px;font-weight:400;color:#010073;text-transform:uppercase;letter-spacing:1px;margin-top:2px;">Vendor Registration Form</div>
        <div style="font-size:9px;color:#666;margin-top:4px;">Export Module - Vendor Onboarding Portal</div>
      </td>
      <td style="width:160px;text-align:right;vertical-align:top;font-size:10px;color:#333;line-height:1.8;">
        <div><strong>Form No:</strong> VRF/EXP/01</div>
        <div><strong>Rev:</strong> 0${vendor.revisionCount || 0}</div>
        <div><strong>Date:</strong> ${approvedDate || "___________"}</div>
        <div><strong>Ref ID:</strong> ${vendor.vendorId || "___________"}</div>
      </td>
    </tr>
  </table>
  <hr style="border:none;border-top:2px solid #010073;margin-bottom:12px;"/>

  <!-- A - COMPANY PROFILE -->
  <div class="section-wrap">
    <table style="${tableStyle}">
      ${sectionHeader("A", "Company Profile")}
      <tr>
        ${labelCell("Legal Name (as per PAN)", "width:220px;")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(cp.legalName)}</td>
      </tr>
      <tr>
        ${labelCell("Trade Name")}
        ${cell(cp.tradeName)}
        ${labelCell("Type of Organization")}
        ${cell(cp.orgType)}
      </tr>
      <tr>
        ${labelCell("Year Established")}
        ${cell(cp.yearEstablished)}
        ${labelCell("Contact Person")}
        ${cell(cp.contactPerson || vendor.contactPerson)}
      </tr>
      <tr>
        ${labelCell("Designation")}
        ${cell(cp.designation)}
        ${labelCell("Mobile Number")}
        ${cell(cp.mobile || vendor.phone)}
      </tr>
      <tr>
        ${labelCell("Email ID")}
        ${cell(cp.email || vendor.email)}
        ${labelCell("Website")}
        ${cell(cp.website)}
      </tr>
      <tr>
        ${labelCell("PAN Number")}
        ${cell(cp.pan)}
        ${labelCell("GSTIN")}
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;font-weight:600;">
          ${cp.gstDetails && cp.gstDetails.length > 0 
            ? cp.gstDetails.map((g: any) => `${g.state ? g.state + ': ' : ''}${g.gstin || ''}`).filter(Boolean).join('<br/>') || '-' 
            : v(cp.gstin)}
        </td>
      </tr>
      <tr>
        ${labelCell("CIN (if applicable)")}
        ${cell(cp.cin)}
        ${labelCell("Udyam (MSME) No.")}
        ${cell(cp.udyam)}
      </tr>
      <tr>
        ${labelCell("EPF Registration No.")}
        ${cell(cp.epf)}
        ${labelCell("ESIC Registration No.")}
        ${cell(cp.esic)}
      </tr>
      <tr>
        ${labelCell("Registered Address")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;min-height:28px;">${v(cp.registeredAddress)}</td>
      </tr>
      <tr>
        ${labelCell("Corporate Address")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;min-height:28px;">${v(cp.corporateAddress)}</td>
      </tr>
    </table>
  </div>

  <!-- B - BANK DETAILS -->
  <div class="section-wrap">
    <table style="${tableStyle}">
      ${sectionHeader("B", "Bank Details")}
      <tr>
        ${labelCell("Bank Name", "width:160px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;width:220px;">${v(bank.bankName)}</td>
        ${labelCell("Branch", "width:120px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(bank.branch)}</td>
      </tr>
      <tr>
        ${labelCell("Account Name", "width:160px;")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(bank.accountName)}</td>
      </tr>
      <tr>
        ${labelCell("Account Number", "width:160px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;width:220px;">${v(bank.accountNumber)}</td>
        ${labelCell("IFSC Code", "width:120px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(bank.ifscCode)}</td>
      </tr>
      <tr>
        ${labelCell("MICR Code", "width:160px;")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(bank.micrCode)}</td>
      </tr>
    </table>
  </div>

  <!-- C - SERVICE CAPABILITIES -->
  <div class="section-wrap">
    <table style="${tableStyle}">
      ${sectionHeader("C", "Service Capabilities")}
      <tr>
        ${labelCell("Mode of Logistics", "width:160px;")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:6px 8px;font-size:11px;">
          ${logisticsModes.map(m => `${checkBox(selectedModes.includes(m))} ${m}`).join("&nbsp;&nbsp;&nbsp;")}
        </td>
      </tr>
      <tr>
        ${labelCell("Services Offered", "width:160px;")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(sc.servicesOffered)}</td>
      </tr>
      <tr>
        ${labelCell("Country Serve", "width:160px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;width:220px;">${v(sc.geographicCoverage)}</td>
        ${labelCell("Warehouse Capacity (sq.ft.)", "width:160px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(sc.warehouseCapacity)}</td>
      </tr>
      <tr>
        ${labelCell("Payment Terms", "width:160px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;width:220px;">${v(sc.paymentTerms)}</td>
        ${labelCell("Credit Limit (INR)", "width:160px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(sc.creditLimit)}</td>
      </tr>
      <tr>
        ${labelCell("Major Clients / References", "width:160px;")}
        <td colspan="3" style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">${v(sc.majorClients)}</td>
      </tr>
    </table>
  </div>

  <!-- D - EXPERIENCE DETAILS -->
  <div class="section-wrap" style="page-break-inside:avoid;">
    <table style="${tableStyle}">
      ${sectionHeader("D", "Experience Details (if you have any experience in project)")}
      <tr>
        <th style="${thLeftStyle}width:160px;">Field</th>
        ${["Client 1", "Client 2", "Client 3", "Client 4"].map(c => `<th style="${thStyle}">${c}</th>`).join("")}
      </tr>
      ${[
      ["Project Name", "projectName"],
      ["Client Name", "clientName"],
      ["Location", "location"],
      ["Work Description", "workDescription"],
      ["Contract Value (INR)", "contractValue"],
      ["Year", "year"],
      ["Completion Status", "completionStatus"],
    ].map(([label, key], ri) => `
      <tr style="background:${ri % 2 === 0 ? "#fff" : "#f7f8fc"};">
        ${labelCell(label)}
        ${expRows.map(e => cell(e[key])).join("")}
      </tr>`).join("")}
    </table>
  </div>

  <!-- E - FINANCIAL DETAILS -->
  <div class="section-wrap" style="page-break-before:always;page-break-inside:avoid;margin-bottom:20px;">
    <table style="${tableStyle}">
      ${sectionHeader("E", "Financial Details")}
      <tr>
        <th style="${thLeftStyle}width:200px;">Financial Metric</th>
        ${financialYears.map(fy => `<th style="${thStyle}width:125px;">${fy}</th>`).join("")}
      </tr>
      <tr style="background:#fff;">
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;font-weight:600;color:#1a1a2e;background:#f7f9fc;width:200px;">Annual Turnover (INR)</td>
        ${finRows.map(f => `<td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;text-align:right;width:125px;">${v(f.turnover)}</td>`).join("")}
      </tr>
      <tr style="background:#fff;">
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;font-weight:600;color:#1a1a2e;background:#f7f9fc;width:200px;">Net Profit (INR)</td>
        ${finRows.map(f => `<td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;text-align:right;width:125px;">${v(f.netProfit)}</td>`).join("")}
      </tr>
      <tr style="background:#fff;">
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;font-weight:600;color:#1a1a2e;background:#f7f9fc;width:200px;">CA Certified</td>
        ${finRows.map(f => `<td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;text-align:center;width:125px;">
          ${checkBox(f.caCertified === "Yes" || f.caCertified === true)} Yes &nbsp;&nbsp;
          ${checkBox(f.caCertified === "No" || f.caCertified === false)} No
        </td>`).join("")}
      </tr>
    </table>
  </div>

  <!-- F - KEY PERSONNEL -->
  <div class="section-wrap" style="page-break-inside:avoid;margin-bottom:20px;">
    <table style="${tableStyle}">
      ${sectionHeader("F", "Key Personnel")}
      <tr>
        <th style="${thStyle}width:50px;">#</th>
        <th style="${thStyle}width:170px;">Designation</th>
        <th style="${thStyle}width:150px;">Qualification</th>
        <th style="${thStyle}width:100px;">Experience</th>
      </tr>
      ${personnelRows.map((p, i) => `
      <tr style="background:${i % 2 === 0 ? "#fff" : "#f7f8fc"};">
        <td style="border:1px solid #c8cfe0;padding:9px 10px;font-size:11px;text-align:center;font-weight:700;color:#555;width:50px;">${i + 1}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:170px;">${v(p.designation)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:150px;">${v(p.qualification)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;text-align:center;width:100px;">${v(p.experience)}</td>
      </tr>`).join("")}
    </table>
  </div>

  <!-- G - COMPLIANCE & DOCUMENTS CHECKLIST -->
  <div class="section-wrap" style="page-break-inside:avoid;margin-bottom:22px;">
    <table style="${tableStyle}">
      ${sectionHeader("G", "Compliance & Documents Checklist")}
      <tr>
        <th style="${thStyle}width:50px;">#</th>
        <th style="${thLeftStyle}width:300px;">Compliance Item / Document</th>
        <th style="${thStyle}width:140px;">Status</th>
        <th style="${thStyle}">Remarks / Reference</th>
      </tr>
      ${complianceItems.map((item, i) => {
      const isAttached = compliance[item] === true || compliance[item] === "Attached";
      const isNA = compliance[item] === false || compliance[item] === "N/A" || compliance[item] === null;
      return `
      <tr style="background:${i % 2 === 0 ? "#fff" : "#f7f8fc"};">
        <td style="border:1px solid #c8cfe0;padding:9px 10px;font-size:11px;text-align:center;font-weight:700;color:#555;width:50px;">${i + 1}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:300px;">${item}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;text-align:center;width:140px;">
          ${checkBox(isAttached)} Attached &nbsp;&nbsp; ${checkBox(isNA)} N/A
        </td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;min-height:26px;"></td>
      </tr>`;
    }).join("")}
    </table>
  </div>

  <!-- DECLARATION -->
  <div class="section-wrap" style="margin-top:22px;margin-bottom:24px;">
    <table style="${tableStyle}">
      <tr>
        <td style="background:#010073;color:#fff;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:8px 12px;">
          Declaration by Vendor
        </td>
      </tr>
      <tr>
        <td style="padding:14px 16px;font-size:10.5px;color:#333;line-height:1.9;border:1px solid #c8cfe0;background:#fafbfc;">
          I / We hereby declare that the information provided in this Vendor Registration Form is <strong>true, complete and correct</strong> to the best of my/our knowledge.
          I / We understand that any false or misleading information may lead to <strong>disqualification or termination</strong> of the vendor relationship.
          I / We agree to abide by the terms and conditions of <strong>${COMPANY_INFO.name}</strong>
        </td>
      </tr>
    </table>
  </div>

  <!-- SIGNATURE BLOCK -->
  <table style="margin-top:30px;margin-bottom:18px;width:100%;">
    <tr>
      <td style="width:36%;vertical-align:bottom;padding-bottom:8px;">
        <div style="border-top:1.5px solid #333;padding-top:10px;font-size:10px;color:#333;line-height:1.9;">
          <strong style="font-size:10.5px;">Signature of Authorised Signatory</strong><br/>
          Name: <span style="display:inline-block;width:150px;border-bottom:1px solid #999;margin-left:6px;">&nbsp;</span><br/>
          Designation: <span style="display:inline-block;width:130px;border-bottom:1px solid #999;margin-left:6px;">&nbsp;</span><br/>
          Date: <span style="display:inline-block;width:140px;border-bottom:1px solid #999;margin-left:6px;">&nbsp;</span>
        </div>
      </td>
      <td style="width:28%;text-align:center;vertical-align:bottom;padding-bottom:8px;">
        <div style="border:2px dashed #aaa;border-radius:6px;padding:26px 14px;font-size:11px;color:#888;margin:0 auto;width:130px;font-weight:600;letter-spacing:0.3px;">
          Company<br/>Seal
        </div>
      </td>
      <td style="width:36%;text-align:right;vertical-align:bottom;padding-bottom:8px;">
        <div style="border-top:1.5px solid #333;padding-top:10px;font-size:10px;color:#333;text-align:right;line-height:1.9;">
          <strong style="font-size:10.5px;">For ${COMPANY_INFO.name}</strong><br/>
          Procurement Officer: <span style="display:inline-block;width:120px;border-bottom:1px solid #999;margin-left:6px;">&nbsp;</span><br/>
          Date: <span style="display:inline-block;width:130px;border-bottom:1px solid #999;margin-left:6px;">&nbsp;</span>
        </div>
      </td>
    </tr>
  </table>

  <!-- FOOTER -->
  <div class="footer-bar">
    <span>${COMPANY_INFO.name} | Vendor Onboarding Portal - Export Module</span>
    <span>Form No. VRF/EXP/01 | Rev 00 | Confidential</span>
    <span>Page 1 of 1</span>
  </div>

  </div><!-- end page -->

</div>
</body>
</html>`;
}

/** Opens the PDF in a new tab and triggers the browser print dialog */
export function printVendorRegistrationForm(vendor: VendorPDFData): void {
  const html = buildVendorRegistrationPDFHtml(vendor);
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  // Small delay so styles render before print dialog opens
  setTimeout(() => win.print(), 600);
}
