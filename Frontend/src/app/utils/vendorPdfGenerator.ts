/**
 * VendorRegistrationPDF
 * Renders the COMPANY Vendor Registration Form as a printable HTML page
 * matching the fields from the React form state.
 */

import logoSrc from "../../imports/image-1.png";

export interface VendorPDFData {
  vendorId?: string;
  vendorName: string;
  companyName?: string | null;
  contactPerson?: string | null;
  email: string;
  phone?: string | null;
  approvedAt?: string | null;
  registrationData?: {
    companyProfile?: Record<string, any>;
    bankDetails?: Record<string, any>;
    natureOfBusiness?: Record<string, any>;
    experience?: Array<Record<string, any>>;
    financial?: Array<Record<string, any>>;
    equipmentList?: Array<Record<string, any>>;
    personnel?: Array<Record<string, any>>;
    compliance?: Record<string, any>;
    escalationMatrix?: Array<Record<string, any>>;
    uploadedFiles?: Record<string, any>;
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
        ${checked ? '<span style="position:absolute;top:-1px;left:1px;color:#fff;font-size:9px;font-weight:900;">✓</span>' : ""}
    </span>`;

export function buildVendorRegistrationPDFHtml(vendor: VendorPDFData): string {
  const cp = vendor.registrationData?.companyProfile || {};
  const bank = vendor.registrationData?.bankDetails || {};
  const nob = vendor.registrationData?.natureOfBusiness || {};
  
  const exp: Array<Record<string, any>> = vendor.registrationData?.experience || Array(4).fill({});
  const fin: Array<Record<string, any>> = vendor.registrationData?.financial || Array(4).fill({});
  const equip: Array<Record<string, any>> = vendor.registrationData?.equipmentList || Array(4).fill({});
  const personnel: Array<Record<string, any>> = vendor.registrationData?.personnel || [];
  const escalation: Array<Record<string, any>> = vendor.registrationData?.escalationMatrix || [];
  const compliance: Record<string, any> = vendor.registrationData?.compliance || {};

  const approvedDate = vendor.approvedAt
    ? new Date(vendor.approvedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";

  const financialYears = ["FY 2025-26", "FY 2024-25", "FY 2023-24", "FY 2022-23"];

  const allComplianceItems = Array.from(new Set([
    "PAN Copy",
    "GST Certificate",
    "Incorporation Certificate",
    "MSME Certificate",
    "Audited Financials",
    "Work Orders Attached",
    "ISO Certification",
    "Labour License",
    "EPF & ESIC Registration",
    ...Object.keys(compliance).filter(k => k !== 'NDA'),
    ...Object.keys(vendor.registrationData?.uploadedFiles || {}).filter(k => k !== 'NDA')
  ]));

  const expRows = Array.from({ length: 4 }, (_, i) => exp[i] || {});
  const finRows = Array.from({ length: 4 }, (_, i) => fin[i] || {});
  const equipRows = Array.from({ length: 4 }, (_, i) => equip[i] || {});
  const personnelRows = Array.from({ length: Math.max(4, personnel.length) }, (_, i) => personnel[i] || {});
  
  const escalationRows = escalation.length > 0 ? escalation : [
    { srNo: "A", department: "Owners" },
    { srNo: "B", department: "Director" },
    { srNo: "C", department: "Drawings" },
    { srNo: "D", department: "Technical Submittals" },
    { srNo: "E", department: "Billing / Payments" },
    { srNo: "F", department: "Commercials / Quotations" }
  ];

  const tableStyle = `width:100%;border-collapse:collapse;margin-bottom:0;`;
  const thStyle = `background:#010073;color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;padding:6px 8px;border:1px solid #010073;text-align:center;`;
  const thLeftStyle = `${thStyle}text-align:left;`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Vendor Registration Form — ${v(cp.legalName) || vendor.vendorName}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #1a1a2e; background: #fff; padding: 12px; }
  @page { size: A4; margin: 10mm; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none !important; }
    .page-break { page-break-before: always; }
    .page-border-frame {
      display: block; position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      border: 2px solid #010073; pointer-events: none; z-index: 9999;
    }
  }
  .page-border-frame { display: none; }
  body { outline: 2px solid #010073; outline-offset: -2px; }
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

  <div class="no-print" style="text-align:right;margin-bottom:12px;display:flex;gap:8px;justify-content:flex-end;">
    <button onclick="window.print()" style="background:#010073;color:#fff;border:none;padding:9px 22px;border-radius:6px;font-size:13px;font-weight:700;cursor:pointer;letter-spacing:0.3px;">🖨 Print / Save as PDF</button>
    <button onclick="window.close()" style="background:#f1f5f9;color:#374151;border:1px solid #d1d5db;padding:9px 18px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;">✕ Close</button>
  </div>

  <table style="margin-bottom:10px;">
    <tr>
      <td style="width:120px;vertical-align:top;">
        <img src="${logoSrc}" alt="COMPANY Logo" style="width:100px;height:auto;display:block;object-fit:contain;" />
      </td>
      <td style="text-align:center;vertical-align:middle;">
        <div style="font-size:14px;font-weight:400;color:#010073;text-transform:uppercase;letter-spacing:0.5px;">[Company Name]</div>
        <div style="font-size:16px;font-weight:400;color:#010073;text-transform:uppercase;letter-spacing:1px;margin-top:2px;">Vendor Registration Form</div>
      </td>
      <td style="width:160px;text-align:right;vertical-align:top;font-size:10px;color:#333;line-height:1.8;">
        <div><strong>Date:</strong> ${approvedDate || "___________"}</div>
        <div><strong>Ref ID:</strong> ${vendor.vendorId || "___________"}</div>
      </td>
    </tr>
  </table>
  <hr style="border:none;border-top:2px solid #010073;margin-bottom:12px;"/>

  <!-- A — COMPANY PROFILE -->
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
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;width:220px;">
          ${cp.gstDetails && cp.gstDetails.length > 0 
            ? cp.gstDetails.map((g: any, i: number) => `<div>${i > 0 ? i + 1 + '. ' : ''}${v(g.gstin)} ${g.location ? `(${v(g.location)})` : ""}</div>`).join('') 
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

  <!-- B — BANK DETAILS -->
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
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;width:220px;">${v(bank.micrCode)}</td>
        ${labelCell("Cancelled Cheque", "width:120px;")}
        <td style="border:1px solid #c8cfe0;padding:5px 8px;font-size:11px;">
          ${checkBox(bank.cancelledCheque === "Yes" || bank.cancelledCheque === true)} Yes &nbsp;&nbsp;
          ${checkBox(bank.cancelledCheque === "No" || bank.cancelledCheque === false)} No
        </td>
      </tr>
    </table>
  </div>

  <!-- C — NATURE OF BUSINESS -->
  <div class="section-wrap">
    <table style="${tableStyle}">
      ${sectionHeader("C", "Nature of Business")}
      <tr>
        <td style="border:1px solid #c8cfe0;padding:10px 12px;font-size:11px;">
          ${checkBox(nob.civilContractor === "Yes" || nob.civilContractor === true)} Civil Contractor &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.subcontractor === "Yes" || nob.subcontractor === true)} Subcontractor &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.materialSupplier === "Yes" || nob.materialSupplier === true)} Material Supplier &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.equipment === "Yes" || nob.equipment === true)} Equipment &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.consultant === "Yes" || nob.consultant === true)} Consultant &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.serviceProvider === "Yes" || nob.serviceProvider === true)} Service Provider &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.supplier === "Yes" || nob.supplier === true)} Supplier &nbsp;&nbsp;&nbsp;
          ${checkBox(nob.labourContractor === "Yes" || nob.labourContractor === true)} Labour Contractor
          ${nob.otherCategories && nob.otherCategories.length > 0 ? `<br/><br/><strong>Other Categories:</strong> ${nob.otherCategories.join(", ")}` : ""}
        </td>
      </tr>
    </table>
  </div>

  <!-- D — EXPERIENCE DETAILS -->
  <div class="section-wrap" style="page-break-inside:avoid;">
    <table style="${tableStyle}">
      ${sectionHeader("D", "Experience Details")}
      <tr>
        <th style="${thLeftStyle}width:160px;">Field</th>
        ${["Project 1", "Project 2", "Project 3", "Project 4"].map(c => `<th style="${thStyle}">${c}</th>`).join("")}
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

  <!-- E — FINANCIAL DETAILS -->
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

  <!-- F — PLANT, EQUIPMENT & TOOLS -->
  <div class="section-wrap" style="page-break-inside:avoid;margin-bottom:20px;">
    <table style="${tableStyle}">
      ${sectionHeader("F", "Plant, Equipment & Tools")}
      <tr>
        <th style="${thStyle}width:50px;">#</th>
        <th style="${thStyle}width:200px;">Description of Equipment</th>
        <th style="${thStyle}width:120px;">Make / Capacity</th>
        <th style="${thStyle}width:100px;">Quantity</th>
        <th style="${thStyle}">Owned / Hired</th>
      </tr>
      ${equipRows.map((eq, i) => `
      <tr style="background:${i % 2 === 0 ? "#fff" : "#f7f8fc"};">
        <td style="border:1px solid #c8cfe0;padding:9px 10px;font-size:11px;text-align:center;font-weight:700;color:#555;width:50px;">${i + 1}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:200px;">${v(eq.name)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:120px;">${v(eq.capacity)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;text-align:center;width:100px;">${v(eq.quantity)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;">${v(eq.ownedHired)}</td>
      </tr>`).join("")}
    </table>
  </div>

  <!-- G — KEY PERSONNEL -->
  <div class="section-wrap" style="page-break-inside:avoid;margin-bottom:20px;">
    <table style="${tableStyle}">
      ${sectionHeader("G", "Key Personnel")}
      <tr>
        <th style="${thStyle}width:50px;">#</th>
        <th style="${thStyle}width:170px;">Designation</th>
        <th style="${thStyle}width:150px;">Qualification</th>
        <th style="${thStyle}width:100px;">Experience</th>
        <th style="${thStyle}">Certifications</th>
      </tr>
      ${personnelRows.map((p, i) => `
      <tr style="background:${i % 2 === 0 ? "#fff" : "#f7f8fc"};">
        <td style="border:1px solid #c8cfe0;padding:9px 10px;font-size:11px;text-align:center;font-weight:700;color:#555;width:50px;">${i + 1}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:170px;">${v(p.designation)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:150px;">${v(p.qualification)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;text-align:center;width:100px;">${v(p.experience)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;">${v(p.certification)}</td>
      </tr>`).join("")}
    </table>
  </div>

  <!-- H — ESCALATION MATRIX -->
  <div class="section-wrap" style="page-break-inside:avoid;margin-bottom:20px;">
    <table style="${tableStyle}">
      ${sectionHeader("H", "Escalation Matrix / Key Contacts")}
      <tr>
        <th style="${thStyle}width:50px;">Sr.No</th>
        <th style="${thStyle}width:150px;">Department</th>
        <th style="${thStyle}width:170px;">Name of Person</th>
        <th style="${thStyle}width:130px;">Designation</th>
        <th style="${thStyle}width:140px;">Email ID</th>
        <th style="${thStyle}">Mobile No.</th>
      </tr>
      ${escalationRows.map((esc, i) => `
      <tr style="background:${i % 2 === 0 ? "#fff" : "#f7f8fc"};">
        <td style="border:1px solid #c8cfe0;padding:9px 10px;font-size:11px;text-align:center;font-weight:700;color:#555;width:50px;">${v(esc.srNo) || (i + 1)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:150px;">${v(esc.department)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:170px;">${v(esc.nameOfPerson)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:130px;">${v(esc.designation)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;width:140px;">${v(esc.emailId)}</td>
        <td style="border:1px solid #c8cfe0;padding:9px 12px;font-size:11px;color:#1a1a2e;">${v(esc.mobileNo)}</td>
      </tr>`).join("")}
    </table>
  </div>

  <!-- I — COMPLIANCE & DOCUMENTS CHECKLIST -->
  <div class="section-wrap" style="page-break-inside:avoid;margin-bottom:22px;">
    <table style="${tableStyle}">
      ${sectionHeader("I", "Compliance & Documents Checklist")}
      <tr>
        <th style="${thStyle}width:50px;">#</th>
        <th style="${thLeftStyle}width:300px;">Compliance Item / Document</th>
        <th style="${thStyle}width:140px;">Status</th>
        <th style="${thStyle}">Remarks / Reference</th>
      </tr>
      ${allComplianceItems.map((item, i) => {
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
