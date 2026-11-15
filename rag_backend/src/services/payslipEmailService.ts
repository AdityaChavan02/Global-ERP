import pdf from "html-pdf-node";
import { sendEmail } from "./mailService";
import { ENGINEERING_CLUSTER_LOGO, SUKHAKARTA_MANAGED_LOGO } from "../config/companyLogos";
import { computePf } from "../utils/payrollRules";

const inr = (n: number) =>
    `₹${(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatMoney = (n: number) =>
    (n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function numberToWords(num: number): string {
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

export const sendPayslipEmail = async (
    email: string,
    employeeName: string,
    empNo: string,
    payMonth: number,
    payYear: number,
    payslipData: any
) => {
    try {
        const monthNames = [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"
        ];
        const monthName = monthNames[payMonth - 1];
        const ratio = (payslipData.paidDays && payslipData.totalDays && payslipData.totalDays > 0)
            ? (payslipData.paidDays / payslipData.totalDays)
            : 1;

        const fullBasic = payslipData.annualCtc ? Math.round((payslipData.annualCtc / 12) * 0.5) : Math.round(payslipData.basicSalary / (ratio || 1));
        const fullHra = payslipData.annualCtc ? Math.round((payslipData.annualCtc / 12) * 0.2) : Math.round(payslipData.hra / (ratio || 1));
        const fullSpecial = payslipData.annualCtc ? Math.round((payslipData.annualCtc / 12) * 0.3) : Math.round(payslipData.flexiAllowance / (ratio || 1));
        const fullGross = fullBasic + fullHra + fullSpecial + (payslipData.overtime || 0);

        const fullEpf = payslipData.epf || computePf(fullBasic);
        const fullPt = payslipData.pt || (fullGross > 0 ? 200 : 0);
        const fullEsi = payslipData.esi || (payslipData.esi > 0 ? Math.round(fullGross * 0.0075) : 0);
        const fullTds = payslipData.tds || 0;
        const advance = payslipData.advance || 0;
        const fullDeductions = fullEpf + fullPt + fullEsi + fullTds + advance;

        const actualBasic = payslipData.basicSalary || Math.round(fullBasic * ratio);
        const actualHra = payslipData.hra || Math.round(fullHra * ratio);
        const actualSpecial = payslipData.flexiAllowance || Math.round(fullSpecial * ratio);
        const actualOvertime = payslipData.overtime || 0;
        const actualGrossEarnings = payslipData.grossEarnings || (actualBasic + actualHra + actualSpecial + actualOvertime);

        const actualEpf = payslipData.epf || computePf(actualBasic);
        const actualPt = payslipData.pt || (actualGrossEarnings > 0 ? 200 : 0);
        const actualEsi = payslipData.esi || 0;
        const actualTds = payslipData.tds || 0;
        const actualDeductions = payslipData.totalDeductions || (actualEpf + actualPt + actualEsi + actualTds + advance);
        const netAmount = payslipData.netPayable || (actualGrossEarnings - actualDeductions);
        const netWords = numberToWords(netAmount);

        const empNoDisplay = empNo || payslipData.empNo || "-";
        const functionDisplay = payslipData.department || payslipData.function || "Engineering";
        const designationDisplay = payslipData.designation || functionDisplay || "Staff";
        const locationDisplay = payslipData.location || "Bhosari";
        const bankDetailsDisplay = payslipData.bankAccount
            ? [payslipData.bankAccount, payslipData.bankName, payslipData.bankBranch].filter(Boolean).join(", ")
            : "-";
        const dojDisplay = payslipData.dateOfJoining || payslipData.doj || "-";
        const panDisplay = payslipData.pan || payslipData.panNo || "-";
        const uanDisplay = payslipData.uan || payslipData.uanNumber || "-";
        const pfDisplay = payslipData.pfNumber || "-";
        const esiDisplay = payslipData.esiNumber || (actualEsi > 0 ? "-" : "NA");

        // Days and casual-leave account (every paid day carries the same per-day amount).
        const n = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
        const totalDaysN = n(payslipData.totalDays) || 30;
        const paidDaysN = payslipData.paidDays != null ? n(payslipData.paidDays) : totalDaysN;
        const holidayDays = n(payslipData.holidayDays);
        const weeklyOffDays = n(payslipData.weeklyOffDays);
        const clTaken = n(payslipData.clTaken);
        const workedDays = payslipData.workedDays != null ? n(payslipData.workedDays) : Math.max(0, paidDaysN - holidayDays - weeklyOffDays - clTaken);
        const perDayRate = paidDaysN > 0 ? Math.round(((actualGrossEarnings - actualOvertime) / paidDaysN) * 100) / 100 : 0;
        const showLeaveAccount = payslipData.clEarned != null || payslipData.clBalance != null || payslipData.clTaken != null;
        const dayCell = (label: string, value: number | string) =>
            `<td class="info-label">${label}</td><td class="info-val"><strong>${value}</strong></td>`;
        const arrearDays = n(payslipData.arrearDays);
        const arrearAdjusted = n(payslipData.arrearAdjusted);
        const arrearBalance = n(payslipData.arrearBalance);
        const pranDisplay = payslipData.pran || "NA";

        // 1. Build the HTML template
        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Pay Slip - ${employeeName} - ${monthName} ${payYear}</title>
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
      margin-bottom: 8px;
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
            PAY SLIP FOR THE MONTH OF ${monthName.toUpperCase()} ${payYear}
          </div>
        </td>
        <td class="logo-right-cell">
          <img src="${SUKHAKARTA_MANAGED_LOGO}" alt="Managed by Sukhakarta" class="logo-right-img" />
        </td>
      </tr>
    </table>

    <table class="info-table">
      <tr>
        <td colspan="4" class="section-header">EMPLOYEE SUMMARY & ATTENDANCE PARTICULARS</td>
      </tr>
      <tr>
        <td class="info-label">Employee ID</td>
        <td class="info-val font-mono">${empNoDisplay}</td>
        <td class="info-label">Employee Name</td>
        <td class="info-val">${employeeName}</td>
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
        <td class="info-val font-mono">${bankDetailsDisplay}</td>
        <td class="info-label">PAN Number</td>
        <td class="info-val font-mono">${panDisplay}</td>
      </tr>
      <tr>
        <td class="info-label">PF UAN / No.</td>
        <td class="info-val font-mono">${uanDisplay}</td>
        <td class="info-label">ESI Number</td>
        <td class="info-val font-mono">${esiDisplay}</td>
      </tr>
      <tr style="background: #fdfaf6;">
        <td class="info-label" style="background: #fef3c7; color: #92400e;">Total Days in Month</td>
        <td class="info-val" style="color: #92400e;">${payslipData.totalDays || 30}</td>
        <td class="info-label" style="background: #fef3c7; color: #92400e;">Paid / Worked Days</td>
        <td class="info-val" style="color: #92400e;"><strong>${payslipData.paidDays || 30}</strong> <span style="font-size:8.5px; font-weight:normal; color:#6b7280;">(LOP: ${payslipData.lopDays || 0} days)</span></td>
      </tr>
    </table>

    <table class="info-table">
      <tr>
        <td colspan="6" class="section-header">DAYS AND LEAVE ACCOUNT &nbsp;<span style="font-weight:normal; text-transform:none;">(each paid day = ₹${formatMoney(perDayRate)})</span></td>
      </tr>
      <tr>
        ${dayCell("Total worked days", `${workedDays} / ${totalDaysN}`)}
        ${dayCell("Paid holidays", holidayDays)}
        ${dayCell("Weekly offs", weeklyOffDays)}
      </tr>
      <tr>
        ${dayCell("Arrear days", `${arrearDays} (adjusted ${arrearAdjusted}, left ${arrearBalance})`)}
        ${dayCell("Loss of pay days", n(payslipData.lopDays))}
        ${dayCell("Total paid days", `${paidDaysN} / ${totalDaysN}`)}
      </tr>
      ${showLeaveAccount ? `<tr>
        ${dayCell("Casual leave earned", n(payslipData.clEarned))}
        ${dayCell("Taken this month", clTaken)}
        ${dayCell("Balance leave", n(payslipData.clBalance))}
      </tr>
      <tr>
        <td class="info-label" colspan="2">Amount for leave taken</td>
        <td class="info-val" colspan="2"><strong>₹${formatMoney(n(payslipData.clAmount))}</strong></td>
        <td class="info-label">Balance worth</td>
        <td class="info-val">₹${formatMoney(Math.round(n(payslipData.clBalance) * perDayRate))}</td>
      </tr>` : ""}
    </table>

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
          <td class="text-right">${formatMoney(payslipData.conveyance || 0)}</td>
          <td>Income Tax (TDS)</td>
          <td class="text-right">${formatMoney(actualTds)}</td>
        </tr>
        <tr>
          <td>Medical Allowance</td>
          <td class="text-right">${formatMoney(payslipData.medicalAllowance || 0)}</td>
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

    <div class="words-box">
      <span style="font-weight: 700; color: #374151;">Amount in Words:</span>
      <span style="font-weight: 600; margin-left: 6px; color: #111827;">${netWords}</span>
    </div>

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

        const options = { format: 'A4' };
        const file = { content: html };
        
        console.log(`[PayslipEmailService] Generating PDF for ${empNo}...`);
        const pdfBuffer = await pdf.generatePdf(file, options);
        
        const emailTemplate = {
            subject: `Your Payslip for ${monthName} ${payYear} - Sukhkarta Gen. Engg Cluster Pvt. Ltd.`,
            html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e1e1e;">
                <h2 style="color: #ea580c;">Payslip Available</h2>
                <p>Dear ${employeeName},</p>
                <p>Your payslip for <strong>${monthName} ${payYear}</strong> is attached to this email.</p>
                <br />
                <p>Best regards,</p>
                <p><strong>HR & Payroll Department</strong><br/>Sukhkarta Gen. Engg Cluster Pvt. Ltd.</p>
            </div>
            `,
            attachments: [
                {
                    filename: `Payslip_${employeeName.replace(/\s+/g, '_')}_${monthName}_${payYear}.pdf`,
                    content: pdfBuffer,
                    contentType: "application/pdf"
                }
            ]
        };

        await sendEmail({
            to: email,
            subject: emailTemplate.subject,
            html: emailTemplate.html,
            attachments: emailTemplate.attachments,
            department: "HR"
        });
        console.log(`[PayslipEmailService] Successfully sent payslip email to ${email}`);
    } catch (error) {
        console.error(`[PayslipEmailService] Failed to send payslip email to ${email}:`, error);
    }
};
