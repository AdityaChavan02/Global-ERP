/* src/app/utils/payslipDoc.ts
 * Professional company payslip rendering + PDF download engine.
 * Company Brand Colors: Orange (#EA580C / #C2410C) & Black/Charcoal (#1E1E1E / #0F172A).
 * Matches the official Sukhkarta Gen. Engg Cluster Private Limited pay slip format with
 * dual company logos (Engineering Cluster Pune top-left, Sukhakarta Managed top-right).
 */
import type { Payslip } from "../services/payslipApi";
import { formatPayMonth } from "./payslipCalculator";
import { computePf } from "./pfRule";
import { generatePdfFromHtml } from "./pdfGenerator";
import { ENGINEERING_CLUSTER_LOGO, SUKHAKARTA_MANAGED_LOGO } from "../lib/docTemplates/companyLogos";

export const inr = (n: number) =>
  `₹${(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatMoney = (n: number) =>
  (n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Converts a positive number to Indian English currency words.
 * E.g., 20860 -> "INR Twenty Thousand Eight Hundred Sixty Only"
 */
export function numberToWords(num: number): string {
  if (!num || num === 0) return "INR Zero Only";
  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen"
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function inWords(n: number): string {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + a[n % 10] : "");
    if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 !== 0 ? " " + inWords(n % 100) : "");
    if (n < 100000) return inWords(Math.floor(n / 1000)) + " Thousand" + (n % 1000 !== 0 ? " " + inWords(n % 1000) : "");
    if (n < 10000000) return inWords(Math.floor(n / 100000)) + " Lakh" + (n % 100000 !== 0 ? " " + inWords(n % 100000) : "");
    return inWords(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 !== 0 ? " " + inWords(n % 10000000) : "");
  }

  const rounded = Math.round(Math.abs(num));
  return `INR ${inWords(rounded).trim()} Only`;
}

export function buildPayslipHtml(p: Payslip | any): string {
  const monthName = formatPayMonth(p.payMonth, p.payYear);
  const totalDays = p.totalDays || p.workingDays || 30;
  const lopDays = p.lopDays ?? Math.max(0, totalDays - (p.paidDays ?? totalDays));
  const paidDays = p.paidDays ?? Math.max(0, totalDays - lopDays);
  const ratio = (totalDays > 0) ? (paidDays / totalDays) : 1;

  // Derive Gross/Un-prorated salaries if only prorated are provided
  const fullBasic = p.annualCtc ? Math.round((p.annualCtc / 12) * 0.5) : Math.round((p.basicSalary || 0) / (ratio || 1));
  const fullHra = p.annualCtc ? Math.round((p.annualCtc / 12) * 0.2) : Math.round((p.hra || 0) / (ratio || 1));
  const fullSpecial = p.annualCtc ? Math.round((p.annualCtc / 12) * 0.3) : Math.round((p.flexiAllowance || 0) / (ratio || 1));
  const fullOvertime = p.overtime || 0;
  const fullGross = fullBasic + fullHra + fullSpecial + fullOvertime;

  const fullEpf = p.epf || computePf(fullBasic);
  const fullPt = p.pt || (fullGross > 0 ? 200 : 0);
  const fullEsi = p.esi || (p.esi > 0 ? Math.round(fullGross * 0.0075) : 0);
  const fullTds = p.tds || 0;
  const advance = p.advance ?? p.advanceDeduction ?? 0;
  const fullDeductions = fullEpf + fullPt + fullEsi + fullTds + advance;

  const actualBasic = p.basicSalary ?? p.earnings?.find((e: any) => e.name.toLowerCase().includes("basic"))?.amount ?? Math.round(fullBasic * ratio);
  const actualHra = p.hra ?? p.earnings?.find((e: any) => e.name.toLowerCase().includes("hra"))?.amount ?? Math.round(fullHra * ratio);
  const actualSpecial = p.flexiAllowance ?? p.earnings?.find((e: any) => e.name.toLowerCase().includes("special") || e.name.toLowerCase().includes("flexi"))?.amount ?? Math.round(fullSpecial * ratio);
  const actualConveyance = p.conveyance ?? p.earnings?.find((e: any) => e.name.toLowerCase().includes("conveyance"))?.amount ?? 0;
  const actualMedical = p.medicalAllowance ?? p.earnings?.find((e: any) => e.name.toLowerCase().includes("medical"))?.amount ?? 0;
  const actualOvertime = p.overtime ?? p.earnings?.find((e: any) => e.name.toLowerCase().includes("overtime") || e.name.toLowerCase().includes("ot"))?.amount ?? 0;
  const actualGrossEarnings = p.grossEarnings ?? (actualBasic + actualHra + actualSpecial + actualConveyance + actualMedical + actualOvertime);

  const actualEpf = p.epf ?? p.deductions?.find((d: any) => d.name.toLowerCase().includes("pf") || d.name.toLowerCase().includes("epf"))?.amount ?? computePf(actualBasic);
  const actualPt = p.pt ?? p.deductions?.find((d: any) => d.name.toLowerCase().includes("pt") || d.name.toLowerCase().includes("professional"))?.amount ?? (actualGrossEarnings > 0 ? 200 : 0);
  const actualEsi = p.esi ?? p.deductions?.find((d: any) => d.name.toLowerCase().includes("esi"))?.amount ?? 0;
  const actualTds = p.tds ?? p.deductions?.find((d: any) => d.name.toLowerCase().includes("tds") || d.name.toLowerCase().includes("income tax"))?.amount ?? 0;
  const actualDeductions = p.totalDeductions ?? (actualEpf + actualPt + actualEsi + actualTds + advance);
  const netAmount = p.netPayable ?? (actualGrossEarnings - actualDeductions);

  const netWords = numberToWords(netAmount);

  // Days and leave account. Worked, holiday and leave days are shown apart but every paid
  // day carries the same per-day amount (monthly gross / days in month).
  const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const holidayDays = num(p.holidayDays);
  const weeklyOffDays = num(p.weeklyOffDays);
  const clTaken = num(p.clTaken);
  const workedDays = p.workedDays != null ? num(p.workedDays) : Math.max(0, paidDays - holidayDays - weeklyOffDays - clTaken);
  const perDayRate = p.perDayRate != null ? num(p.perDayRate) : (totalDays > 0 ? Math.round(((actualGrossEarnings - actualOvertime) / Math.max(paidDays, 1)) * 100) / 100 : 0);
  const clEarned = num(p.clEarned);
  const clBalance = num(p.clBalance);
  const clAmount = num(p.clAmount);
  const showLeaveAccount = p.clEarned != null || p.clBalance != null || p.clTaken != null;
  const arrearDays = num(p.arrearDays);
  const arrearAdjusted = num(p.arrearAdjusted);
  const arrearBalance = num(p.arrearBalance);
  const dayCell = (label: string, value: number | string) =>
    `<td class="info-label">${label}</td><td class="info-val"><strong>${value}</strong></td>`;

  // Formatting employee attributes with graceful fallbacks
  const empNoDisplay = p.empNo || p.employeeCode || p.employeeNumber || "-";
  const empNameDisplay = p.employeeName || p.name || "-";
  const functionDisplay = p.department || p.function || "Engineering";
  const designationDisplay = p.designation || functionDisplay || "Staff";
  const locationDisplay = p.location || "Bhosari, Pune";
  const bankAccountDisplay = p.bankAccount || p.bankAccountNumber || "-";
  const bankNameDisplay = p.bankName ? `${p.bankName}${p.bankBranch ? `, ${p.bankBranch}` : ""}` : "-";
  const dojDisplay = p.dateOfJoining || p.doj || "-";
  const panDisplay = p.pan || p.panNo || "-";
  const uanDisplay = p.uan || p.uanNumber || "-";
  const pfDisplay = p.pfNumber || uanDisplay || "-";
  const isContractor = p.isContractor || p.contractorId || p.employmentType === "CONTRACTOR_LABOR";
  const esiDisplay = p.esiNumber || (isContractor && actualEsi === 0 ? "NA" : "-");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Pay Slip - ${empNameDisplay} - ${monthName}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      color: #111827;
      background: #ffffff;
      font-size: 10px;
      line-height: 1.35;
    }
    .payslip-page {
      width: 100%;
      max-width: 760px;
      margin: 0 auto;
      border: 1.5px solid #000000;
      padding: 12px 16px 14px 16px;
      background: #ffffff;
      box-sizing: border-box;
    }
    .header-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
    }
    .header-table td {
      vertical-align: middle !important;
      padding: 0;
    }
    .logo-left-cell {
      width: 140px;
      text-align: left;
    }
    .logo-left-img {
      max-width: 135px;
      max-height: 52px;
      object-fit: contain;
    }
    .company-center-cell {
      text-align: center;
      padding: 0 8px;
    }
    .company-title {
      font-size: 13.5px;
      font-weight: 800;
      color: #000000;
      letter-spacing: 0.3px;
      line-height: 1.2;
    }
    .company-address {
      font-size: 9px;
      color: #4b5563;
      line-height: 1.3;
      margin-top: 2px;
    }
    .payslip-badge {
      display: inline-block;
      margin-top: 4px;
      padding: 2.5px 12px;
      background: #000000;
      color: #ffffff;
      font-weight: 700;
      font-size: 10.5px;
      letter-spacing: 0.8px;
      border-radius: 2px;
    }
    .logo-right-cell {
      width: 140px;
      text-align: right;
    }
    .logo-right-img {
      max-width: 135px;
      max-height: 48px;
      object-fit: contain;
    }
    .section-header {
      background: #000000 !important;
      color: #ffffff !important;
      font-weight: 700;
      font-size: 9.5px;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      padding: 4px 8px;
      vertical-align: middle !important;
    }
    .info-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
      font-size: 9.5px;
    }
    .info-table td {
      border: 1px solid #d1d5db;
      padding: 4px 6px;
      vertical-align: middle !important;
      line-height: 1.3;
    }
    .info-label {
      width: 18%;
      color: #4b5563;
      font-weight: 600;
      background: #f9fafb;
    }
    .info-val {
      width: 32%;
      color: #000000;
      font-weight: 600;
    }
    .salary-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
      margin-bottom: 8px;
    }
    .salary-table th {
      background-color: #000000 !important;
      color: #ffffff !important;
      font-weight: 700;
      padding: 5px 8px;
      border: 1px solid #000000;
      text-align: left;
      font-size: 9.5px;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      vertical-align: middle !important;
    }
    .salary-table td {
      padding: 4.5px 8px;
      border: 1px solid #d1d5db;
      color: #111827;
      vertical-align: middle !important;
      line-height: 1.3;
    }
    .salary-table tr:nth-child(even):not(.total-row):not(.net-row) td {
      background-color: #fbfbfb;
    }
    .text-right {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .total-row td {
      font-weight: 700;
      background-color: #f3f4f6 !important;
      border-top: 1.5px solid #000000;
      border-bottom: 1.5px solid #000000;
      color: #000000;
      vertical-align: middle !important;
      padding: 5px 8px;
    }
    .net-container {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
    }
    .net-container td {
      border: 1.5px solid #000000;
      padding: 6px 12px;
      vertical-align: middle !important;
    }
    .net-label-cell {
      background: #000000;
      color: #ffffff;
      font-weight: 700;
      font-size: 11px;
      letter-spacing: 0.5px;
      width: 30%;
    }
    .net-amount-cell {
      background: #f9fafb;
      color: #000000;
      font-weight: 800;
      font-size: 13.5px;
      font-family: 'Segoe UI', monospace;
    }
    .words-box {
      font-size: 9.5px;
      padding: 5px 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 2px;
      margin-bottom: 10px;
    }
    .signatory-container {
      margin-top: 8px;
      width: 100%;
    }
    .sign-left {
      float: left;
      width: 50%;
      font-size: 8.5px;
      color: #6b7280;
      line-height: 1.4;
      padding-top: 24px;
    }
    .sign-right {
      float: right;
      text-align: center;
      width: 250px;
    }
    .sign-company {
      font-size: 9.5px;
      font-weight: 700;
      color: #000000;
      margin-bottom: 30px;
    }
    .sign-line {
      font-size: 9.5px;
      font-weight: 700;
      color: #000000;
      border-top: 1px dashed #4b5563;
      padding-top: 4px;
      display: inline-block;
      width: 170px;
    }
    .clear { clear: both; }
  </style>
</head>
<body>
  <div class="payslip-page">
    <!-- Header with 2 Logos -->
    <table class="header-table">
      <tr>
        <td class="logo-left-cell">
          <img src="${ENGINEERING_CLUSTER_LOGO}" alt="Engineering Cluster Pune" class="logo-left-img" />
        </td>
        <td class="company-center-cell">
          <div class="company-title">SUKHKARTA GEN. ENGG CLUSTER PRIVATE LIMITED</div>
          <div class="company-address">
            J535, Near Gavali Matha, MIDC, Bhosari, Pune, Pimpri-Chinchwad, Maharashtra 411026
          </div>
          <div class="payslip-badge">
            PAY SLIP FOR THE MONTH OF ${monthName.toUpperCase()}
          </div>
        </td>
        <td class="logo-right-cell">
          <img src="${SUKHAKARTA_MANAGED_LOGO}" alt="Managed by Sukhakarta" class="logo-right-img" />
        </td>
      </tr>
    </table>

    <!-- Employee Information & Attendance Details Grid -->
    <table class="info-table">
      <tr>
        <td colspan="4" class="section-header">EMPLOYEE SUMMARY & ATTENDANCE PARTICULARS</td>
      </tr>
      <tr>
        <td class="info-label">Employee ID</td>
        <td class="info-val font-mono">${empNoDisplay}</td>
        <td class="info-label">Employee Name</td>
        <td class="info-val">${empNameDisplay}</td>
      </tr>
      <tr>
        <td class="info-label">Designation</td>
        <td class="info-val">${designationDisplay}</td>
        <td class="info-label">Department</td>
        <td class="info-val">${functionDisplay}</td>
      </tr>
      <tr>
        <td class="info-label">Date of Joining</td>
        <td class="info-val">${dojDisplay}</td>
        <td class="info-label">Location</td>
        <td class="info-val">${locationDisplay}</td>
      </tr>
      <tr>
        <td class="info-label">Bank A/C No.</td>
        <td class="info-val font-mono">${bankAccountDisplay}</td>
        <td class="info-label">Bank & Branch</td>
        <td class="info-val">${bankNameDisplay}</td>
      </tr>
      <tr>
        <td class="info-label">PAN Number</td>
        <td class="info-val font-mono">${panDisplay}</td>
        <td class="info-label">PF UAN / No.</td>
        <td class="info-val font-mono">${uanDisplay}</td>
      </tr>
      <tr>
        <td class="info-label">ESI Number</td>
        <td class="info-val font-mono">${esiDisplay}</td>
        <td class="info-label">Tax Regime</td>
        <td class="info-val">Regular Tax Regime</td>
      </tr>
      <tr style="background: #fdfaf6;">
        <td class="info-label" style="background: #fef3c7; color: #92400e;">Total Days in Month</td>
        <td class="info-val" style="color: #92400e;">${totalDays}</td>
        <td class="info-label" style="background: #fef3c7; color: #92400e;">Paid / Worked Days</td>
        <td class="info-val" style="color: #92400e;"><strong>${paidDays}</strong> <span style="font-size:8.5px; font-weight:normal; color:#6b7280;">(LOP: ${lopDays} days)</span></td>
      </tr>
    </table>

    <!-- Days breakdown and casual-leave account -->
    <table class="info-table">
      <tr>
        <td colspan="6" class="section-header">DAYS AND LEAVE ACCOUNT</td>
      </tr>
      <tr>
        ${dayCell("Total worked days", `${workedDays} / ${totalDays}`)}
        ${dayCell("Paid holidays", holidayDays)}
        ${dayCell("Weekly offs", weeklyOffDays)}
      </tr>
      <tr>
        ${dayCell("Arrear days", `${arrearDays} (adjusted ${arrearAdjusted}, left ${arrearBalance})`)}
        ${dayCell("Loss of pay days", lopDays)}
        ${dayCell("Total paid days", `${paidDays} / ${totalDays}`)}
      </tr>
      ${showLeaveAccount ? `<tr>
        ${dayCell("Total leave earned", clEarned)}
        ${dayCell("Leave taken", clTaken)}
        <td colspan="2"></td>
      </tr>` : ""}
    </table>

    <!-- Earnings and Deductions Table with Black Headers -->
    <table class="salary-table">
      <thead>
        <tr>
          <th style="width: 34%;">EARNINGS</th>
          <th style="width: 16%;" class="text-right">AMOUNT (₹)</th>
          <th style="width: 34%;">DEDUCTIONS</th>
          <th style="width: 16%;" class="text-right">AMOUNT (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Basic Salary</td>
          <td class="text-right">${formatMoney(actualBasic)}</td>
          <td>Provident Fund (EPF)</td>
          <td class="text-right">${formatMoney(actualEpf)}</td>
        </tr>
        <tr>
          <td>House Rent Allowance (HRA)</td>
          <td class="text-right">${formatMoney(actualHra)}</td>
          <td>Professional Tax (PT)</td>
          <td class="text-right">${formatMoney(actualPt)}</td>
        </tr>
        <tr>
          <td>Special / Flexi Allowance</td>
          <td class="text-right">${formatMoney(actualSpecial)}</td>
          <td>ESI Contribution</td>
          <td class="text-right">${formatMoney(actualEsi)}</td>
        </tr>
        <tr>
          <td>Conveyance Allowance</td>
          <td class="text-right">${formatMoney(actualConveyance)}</td>
          <td>Income Tax (TDS)</td>
          <td class="text-right">${formatMoney(actualTds)}</td>
        </tr>
        <tr>
          <td>Medical Allowance</td>
          <td class="text-right">${formatMoney(actualMedical)}</td>
          <td>Salary Advance / Loan</td>
          <td class="text-right">${formatMoney(advance)}</td>
        </tr>
        <tr>
          <td>Overtime / Other Earnings</td>
          <td class="text-right">${formatMoney(actualOvertime)}</td>
          <td>Other Deductions</td>
          <td class="text-right">0.00</td>
        </tr>
        <tr class="total-row">
          <td>TOTAL GROSS EARNINGS</td>
          <td class="text-right">₹ ${formatMoney(actualGrossEarnings)}</td>
          <td>TOTAL DEDUCTIONS</td>
          <td class="text-right">₹ ${formatMoney(actualDeductions)}</td>
        </tr>
      </tbody>
    </table>

    <!-- Prominent Net Amount Container -->
    <table class="net-container">
      <tr>
        <td class="net-label-cell">NET PAYABLE AMOUNT</td>
        <td class="net-amount-cell">
          ₹ ${formatMoney(netAmount)}
          <span style="font-size: 9px; font-weight: normal; color: #4b5563; margin-left: 8px;">
            (Gross ₹${formatMoney(actualGrossEarnings)} − Deductions ₹${formatMoney(actualDeductions)})
          </span>
        </td>
      </tr>
    </table>

    <!-- Amount in Words -->
    <div class="words-box">
      <span style="font-weight: 700; color: #374151;">Amount in Words:</span>
      <span style="font-weight: 600; margin-left: 6px; color: #111827;">${netWords}</span>
    </div>

    <!-- Signatory Footer -->
    <div class="signatory-container">
      <div class="sign-left">
        Note: This is a computer-generated payslip and does not require a physical signature.<br/>
        Generated via GlobalERP HRMS on ${new Date().toLocaleDateString("en-GB")}.
      </div>
      <div class="sign-right">
        <div class="sign-company">For SUKHKARTA GEN. ENGG CLUSTER PVT. LTD.</div>
        <div class="sign-line">Authorized Signatory</div>
      </div>
      <div class="clear"></div>
    </div>
  </div>
</body>
</html>`;
}

/** `{Employee Name}_{Month Year}.pdf` - the filename the payslip downloads as. */
export function payslipFileName(p: Payslip | any): string {
  const name = (p.employeeName || p.empNo || "employee").replace(/\s+/g, " ").trim();
  return `${name}_${formatPayMonth(p.payMonth, p.payYear)}.pdf`;
}

/** Open the payslip PDF in a new browser tab; a popup-blocked fallback
 *  downloads it directly. */
export async function previewPayslip(p: Payslip | any): Promise<void> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  const url = URL.createObjectURL(file);
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Render the payslip to a PDF blob URL (for an in-app viewer). */
export async function payslipBlobUrl(p: Payslip | any): Promise<string> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  return URL.createObjectURL(file);
}

/** Download one payslip straight to disk. */
export async function downloadPayslip(p: Payslip | any): Promise<void> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Every payslip, zipped, each named `{Employee Name}_{Month Year}.pdf`. */
export async function downloadAllPayslips(payslips: (Payslip | any)[]): Promise<void> {
  if (!payslips || payslips.length === 0) return;
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const p of payslips) {
    const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
    zip.file(payslipFileName(p), await file.arrayBuffer());
  }
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const who = ((payslips[0] && payslips[0].employeeName) || "employees").replace(/[^a-z0-9_-]/gi, "_");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Payslips_${who}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
