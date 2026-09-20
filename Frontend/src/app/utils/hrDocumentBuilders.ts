/**
 * HR document HTML builders - relocated out of AdminDashboard.tsx so the
 * new hrms/ components (OnboardingHrms, PayslipGenerationHrms) do not need
 * to import from a page component. Pure string-template functions: each
 * one takes form/payslip data and returns a printable HTML document,
 * consumed via openPrintableWindow()/generatePdfFromHtml() by callers.
 */
import { StoredOnboardingForm, FormState } from "../components/OnboardingFormModal";
import esicLogo from "../../imports/image-17.jpg";
import sharedLogo from "../../imports/image-16.png";
import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

export const buildPayslipHtml = (data: {
  employeeCode: string;
  employeeName: string;
  dateOfJoining: string;
  designation: string;
  workingDays: number;
  lopDays: number;
  bankName: string;
  bankAccount: string;
  uan: string;
  pan: string;
  payMonth: string;
  earnings: { name: string; amount: number; ytd: number }[];
  deductions: { name: string; amount: number; ytd: number }[];
  employerContributes: { name: string; amount: number; ytd: number }[];
}) => {
  const totalEarnings = data.earnings.reduce((sum, item) => sum + item.amount, 0);
  const totalDeductions = data.deductions.reduce((sum, item) => sum + item.amount, 0);
  const totalEmployer = data.employerContributes.reduce((sum, item) => sum + item.amount, 0);
  const totalMonthlyEarnings = totalEarnings + totalEmployer;
  const netPayable = totalEarnings - totalDeductions;

  const renderRow = (item: { name: string; amount: number; ytd: number }) => `
    <tr>
      <td style="padding: 6px 4px; border-bottom: 1px solid #f1f5f9; color: #334155;">${item.name}</td>
      <td style="padding: 6px 4px; border-bottom: 1px solid #f1f5f9; text-align: right; color: #0f172a; font-weight: 600;">${item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      <td style="padding: 6px 4px; border-bottom: 1px solid #f1f5f9; text-align: right; color: #64748b;">${item.ytd.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
    </tr>
  `;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Pay Slip - ${data.employeeName}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      padding: 40px;
      color: #1e293b;
      background-color: #fff;
      max-width: 850px;
      margin: 0 auto;
      line-height: 1.5;
    }
    .header {
      display: flex;
      align-items: center;
      border-bottom: 2px solid #010073;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .logo {
      height: 55px;
      margin-right: 20px;
      object-fit: contain;
    }
    .company-info {
      flex-grow: 1;
    }
    .company-name {
      font-size: 15px;
      font-weight: 800;
      color: #010073;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .company-address {
      font-size: 10px;
      color: #334155;
      margin-top: 3px;
      font-weight: 600;
    }
    .pay-title {
      font-size: 13px;
      font-weight: 700;
      color: #010073;
      margin-bottom: 15px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .section-title {
      font-size: 12px;
      font-weight: 800;
      color: #010073;
      margin-bottom: 10px;
    }
    .grid-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    .grid-table td {
      padding: 4px 8px;
      font-size: 10.5px;
      vertical-align: middle;
    }
    .grid-table td.label {
      font-weight: 600;
      color: #475569;
      width: 18%;
    }
    .grid-table td.value {
      font-weight: 700;
      color: #0f172a;
      width: 32%;
    }
    .details-container {
      display: flex;
      gap: 30px;
      margin-bottom: 15px;
    }
    .details-column {
      flex: 1;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    .details-table th {
      font-weight: 800;
      color: #010073;
      border-bottom: 1px solid #cbd5e1;
      padding: 6px 4px;
      text-align: left;
    }
    .details-table td {
      padding: 6px 4px;
      border-bottom: 1px solid #f1f5f9;
    }
    .total-row {
      font-weight: 800;
      color: #0f172a;
    }
    .total-row td {
      border-top: 1px solid #cbd5e1 !important;
      border-bottom: 1px solid #cbd5e1 !important;
      padding-top: 8px !important;
      padding-bottom: 8px !important;
    }
    .net-payable-banner {
      background-color: #f0f4ff;
      border-radius: 6px;
      padding: 10px;
      text-align: center;
      font-size: 12.5px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 25px;
      margin-bottom: 15px;
      border: 1px solid #dbeafe;
    }
    .footer {
      text-align: center;
      font-size: 10px;
      color: #64748b;
      margin-top: 25px;
      font-weight: 550;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="company-info">
      <div class="company-name">${COMPANY_INFO.name}</div>
      <div class="company-address">${COMPANY_INFO.addressLines[0]}</div>
    </div>
  </div>

  <div class="pay-title">Pay Slip for Month ${data.payMonth}</div>

  <div class="section-title">Employee Pay Summary</div>
  <table class="grid-table">
    <tr>
      <td class="label">Employee Code</td>
      <td class="value">: ${data.employeeCode}</td>
      <td class="label">Employee Name</td>
      <td class="value">: ${data.employeeName}</td>
    </tr>
    <tr>
      <td class="label">Date of Joining</td>
      <td class="value">: ${data.dateOfJoining}</td>
      <td class="label">Designation</td>
      <td class="value">: ${data.designation}</td>
    </tr>
    <tr>
      <td class="label">Working Days</td>
      <td class="value">: ${data.workingDays}</td>
      <td class="label">LOP Days</td>
      <td class="value">: ${data.lopDays}</td>
    </tr>
    <tr>
      <td class="label">Bank Name</td>
      <td class="value">: ${data.bankName}</td>
      <td class="label">Bank Account Number</td>
      <td class="value">: ${data.bankAccount}</td>
    </tr>
    <tr>
      <td class="label">UAN</td>
      <td class="value">: ${data.uan}</td>
      <td class="label">PAN</td>
      <td class="value">: ${data.pan}</td>
    </tr>
  </table>

  <div class="details-container">
    <!-- Earnings Column -->
    <div class="details-column">
      <table class="details-table">
        <thead>
          <tr>
            <th style="width: 50%;">Earnings</th>
            <th style="text-align: right; width: 25%;">Amount</th>
            <th style="text-align: right; width: 25%;">YTD</th>
          </tr>
        </thead>
        <tbody>
          ${data.earnings.map(renderRow).join("")}
          <tr class="total-row">
            <td>Gross Wages</td>
            <td style="text-align: right;">${totalEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td style="text-align: right;">-</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Deductions Column -->
    <div class="details-column">
      <table class="details-table">
        <thead>
          <tr>
            <th style="width: 50%;">Deductions</th>
            <th style="text-align: right; width: 25%;">(-)Amount</th>
            <th style="text-align: right; width: 25%;">YTD</th>
          </tr>
        </thead>
        <tbody>
          ${data.deductions.map(renderRow).join("")}
          <tr class="total-row">
            <td>Gross Deductions</td>
            <td style="text-align: right;">${totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td style="text-align: right;">-</td>
          </tr>
        </tbody>
      </table>

      <!-- Employer Contributions Sub-table -->
      <table class="details-table" style="margin-top: 15px;">
        <thead>
          <tr>
            <th style="width: 50%;">Employer Contributes</th>
            <th style="text-align: right; width: 25%;">(+)Amount</th>
            <th style="text-align: right; width: 25%;">YTD</th>
          </tr>
        </thead>
        <tbody>
          ${data.employerContributes.map(renderRow).join("")}
          <tr class="total-row">
            <td>Total Employer Contributes</td>
            <td style="text-align: right;">${totalEmployer.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td style="text-align: right;">-</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <div style="display: flex; justify-content: flex-end; font-size: 11.5px; font-weight: 800; margin-top: 15px; color: #010073; border-top: 1px solid #cbd5e1; padding-top: 10px;">
    <span>Total Monthly Earnings : ${totalMonthlyEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
  </div>

  <div class="net-payable-banner">
    Total Net Payable ₹ ${netPayable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
  </div>

  <div class="footer">
    This is a system generated payslip
  </div>
</body>
</html>
  `;
};



const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const escapeAttr = (value: string) => escapeHtml(value).replace(/"/g, "&quot;");

const ensureRows = <T,>(rows: T[] | undefined, length: number, factory: () => T) => {
  const safe = rows ? [...rows] : [];
  while (safe.length < length) safe.push(factory());
  return safe.slice(0, length);
};

export const toFormState = (stored: StoredOnboardingForm): FormState => ({
  ...stored,
  photo: null,
  photoDataUrl: stored.photoDataUrl ?? null,
});

const formatDate = (value?: string) => value ?? "";

export const buildEmployeeFormHtml = (form: StoredOnboardingForm) => {
  const family = ensureRows(form.family, 8, () => ({ relation: "", fullName: "", occupation: "", dob: "", bloodGroup: "" }));
  const education = ensureRows(form.education, 4, () => ({ course: "", institute: "", yearFrom: "", yearTo: "", grade: "" }));
  const training = ensureRows(form.training, 3, () => ({ institute: "", program: "", location: "", datesAttended: "", conductedBy: "" }));
  const employment = ensureRows(form.employment, 6, () => ({ organization: "", location: "", designation: "", ctc: "", from: "", to: "" }));
  const languages = ensureRows(form.languages, 5, () => ({ language: "", read: false, write: false, speak: false }));
  const references = ensureRows(form.references, 3, () => ({ name: "", designation: "", phone: "" }));
  const photoHtml = form.photoDataUrl
    ? `<img src="${form.photoDataUrl}" alt="Photograph" />`
    : `<span>PHOTOGRAPH</span>`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${COMPANY_INFO.name} - Employee Information Form</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 12.5px; color: #000; background: #fff; }
  .screen-wrapper { display: flex; flex-direction: column; align-items: center; padding: 0; gap: 0; }
  .page { width: 780px; background: #fff; border: 2px solid #000; padding: 28px 32px 36px; position: relative; box-sizing: border-box; }
  input[type="text"], input[type="date"], input[type="email"], select, textarea {
    width: 100%; border: none; outline: none; font-size: 12px;
    font-family: Arial, sans-serif; padding: 2px 2px; background: transparent; color: #000;
  }
  textarea { resize: vertical; min-height: 30px; }
  input[type="checkbox"] { cursor: pointer; }
  .header-row { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 10px; }
  .logo-area { display: flex; flex-direction: column; gap: 2px; }
  .logo-area img { height: 34px; width: auto; object-fit: contain; }
  .logo-sub { font-size: 9.5px; color: #888; letter-spacing: 2px; }
  .company-center { text-align: center; flex: 1; padding-top: 4px; }
  .company-name { font-size: 12.5px; font-weight: bold; }
  .form-title { font-size: 21.5px; font-weight: 900; letter-spacing: 1px; margin-top: 2px; }
  .photo-box { width: 90px; height: 100px; border: 1px solid #000; display: flex; align-items: center; justify-content: center; font-size: 10.5px; text-align: center; flex-shrink: 0; position: relative; }
  .photo-box img { width: 100%; height: 100%; object-fit: cover; }
  .form-table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 28px !important; }
  .form-table td, .form-table th { border: 1px solid #000; padding: 3px 5px; vertical-align: middle; }
  .form-table .section-head { background: #c0c0c0; text-align: center; font-weight: bold; font-size: 12.5px; letter-spacing: 0.5px; padding: 4px; }
  .form-table .label-cell { font-weight: bold; font-size: 11.5px; white-space: nowrap; width: 110px; }
  .form-table .value-cell { min-width: 80px; }
  .yellow-th { background: #ffff99; font-weight: bold; font-size: 11.5px; text-align: center; }
  .pg-title { text-align: center; font-size: 17.5px; font-weight: 900; margin-bottom: 12px; letter-spacing: 0.5px; }
  .declaration-text { font-size: 11.5px; text-align: center; font-weight: bold; margin: 8px 0 4px; padding: 0 10px; line-height: 1.6; }
  .office-table td { border: none; padding: 4px 6px; font-size: 12px; }
  .sig-line { border-bottom: 1px solid #000; display: inline-block; min-width: 160px; }
  .sig-block { text-align: center; font-size: 11.5px; margin-top: 4px; }
  .auth-block { text-align: center; font-size: 12px; margin-top: 6px; font-weight: bold; }
  .page-footer { display: flex; justify-content: space-between; font-size: 10.5px; color: #555; position: absolute; bottom: 8px; left: 32px; right: 32px; }
  @media print {
    @page {
      size: A4;
      margin: 5mm;
    }
    body {
      background: #fff !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .screen-wrapper {
      padding: 0 !important;
      gap: 0 !important;
    }
    .page {
      width: 200mm !important;
      height: 287mm !important;
      margin: 0 auto !important;
      border: 2px solid #000 !important;
      padding: 10mm 12mm 14mm 12mm !important;
      page-break-after: always !important;
      page-break-inside: avoid !important;
      box-shadow: none !important;
      box-sizing: border-box !important;
      position: relative !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: flex-start !important;
      gap: 15px !important;
    }
    .page:last-child {
      page-break-after: avoid !important;
    }
    input[type="text"], input[type="date"], input[type="email"], select, textarea {
      border-bottom: none !important;
    }
    .page-footer {
      position: absolute !important;
      bottom: 8mm !important;
      left: 12mm !important;
      right: 12mm !important;
      margin: 0 !important;
    }
    .form-table {
      margin-bottom: 12px !important;
    }
    .form-table td, .form-table th {
      padding: 3px 5px !important;
      font-size: 11px !important;
    }
  }
</style>
</head>
<body>
<div class="screen-wrapper">
  <div class="page" id="page1">
    <div class="header-row">
      <div class="logo-area"></div>
      <div class="company-center">
        <div class="company-name">${COMPANY_INFO.name}</div>
        <div class="form-title">EMPLOYEE INFORMATION FORM</div>
      </div>
      <div class="photo-box">${photoHtml}</div>
    </div>

    <table class="form-table">
      <colgroup>
        <col style="width:14%"/><col style="width:26%"/><col style="width:20%"/><col style="width:26%"/><col style="width:14%"/>
      </colgroup>
      <tr>
        <td class="label-cell">Name</td>
        <td colspan="4"><input type="text" value="${escapeAttr(form.name || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Nationality</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.nationality || "")}"/></td>
        <td class="label-cell">Employee Number</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.employeeNumber || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Reporting Manager</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.reportingManager || "")}"/></td>
        <td class="label-cell">Department</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.department || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Date of Birth</td>
        <td class="value-cell"><input type="date" value="${escapeAttr(formatDate(form.dateOfBirth))}"/></td>
        <td class="label-cell">Grade</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.grade || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Marital Status</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.maritalStatus || "")}"/></td>
        <td class="label-cell">Designation</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.designation || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">PAN No.</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.panNo || "")}"/></td>
        <td class="label-cell">Blood Group</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.bloodGroup || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Aadhaar</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.aadhaar || "")}"/></td>
        <td class="label-cell">Wedding Anniversary</td>
        <td colspan="2" class="value-cell"><input type="date" value="${escapeAttr(formatDate(form.weddingAnniversary))}"/></td>
      </tr>

      <tr><td colspan="5" class="section-head">ADDRESS</td></tr>
      <tr>
        <td colspan="2" class="label-cell" style="font-style:italic; font-weight:bold;">PRESENT</td>
        <td colspan="3" class="label-cell" style="font-style:italic; font-weight:bold;">PERMANENT</td>
      </tr>
      <tr>
        <td colspan="2"><textarea rows="2">${escapeHtml(form.presentAddress || "")}</textarea></td>
        <td colspan="3"><textarea rows="2">${escapeHtml(form.permanentAddress || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Telephone No:</td>
        <td><input type="text" value="${escapeAttr(form.presentTelephone || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Telephone No:</td>
        <td colspan="2"><input type="text" value="${escapeAttr(form.permanentTelephone || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Mobile No:</td>
        <td><input type="text" value="${escapeAttr(form.presentMobile || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Mobile No:</td>
        <td colspan="2"><input type="text" value="${escapeAttr(form.permanentMobile || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Personal Email ID -</td>
        <td><input type="email" value="${escapeAttr(form.presentEmail || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Personal Email ID -</td>
        <td colspan="2"><input type="email" value="${escapeAttr(form.permanentEmail || "")}"/></td>
      </tr>

      <tr><td colspan="5" class="section-head">EMERGENCY CONTACT DETAILS</td></tr>
      <tr>
        <td class="label-cell">Contact Person</td>
        <td><input type="text" value="${escapeAttr(form.emergencyContactPerson || "")}"/></td>
        <td class="label-cell">Mobile No.</td>
        <td colspan="2"><input type="text" value="${escapeAttr(form.emergencyMobile || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">ADDRESS</td>
        <td colspan="4"><textarea rows="2">${escapeHtml(form.emergencyAddress || "")}</textarea></td>
      </tr>

      <tr><td colspan="5" class="section-head">FAMILY PARTICULARS</td></tr>
      <tr>
        <th class="yellow-th">Relation</th>
        <th class="yellow-th">Full Name</th>
        <th class="yellow-th">Occupation</th>
        <th class="yellow-th">Date of Birth</th>
        <th class="yellow-th">Blood Group</th>
      </tr>
      ${family.map((m) => `
        <tr>
          <td style="font-weight:bold; white-space:nowrap; padding:3px 5px;">${escapeHtml(m.relation || "")}</td>
          <td style="padding:2px;"><input type="text" value="${escapeAttr(m.fullName || "")}"/></td>
          <td style="padding:2px;"><input type="text" value="${escapeAttr(m.occupation || "")}"/></td>
          <td style="padding:2px;"><input type="date" value="${escapeAttr(formatDate(m.dob))}"/></td>
          <td style="padding:2px;"><input type="text" value="${escapeAttr(m.bloodGroup || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <div class="page-footer">
      <span>Confidential</span><span>Page 1 of 4</span>
    </div>
  </div>

  <div class="page" id="page2">
    <div class="pg-title">EMPLOYEE INFORMATION FORM</div>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="5" class="section-head">EDUCATIONAL QUALIFICATIONS&nbsp;<span style="font-weight:normal;">(Beginning with most recent qualification)</span></td></tr>
      <tr>
        <th class="yellow-th">Course / Degree / Specialization</th>
        <th class="yellow-th">Name and Location of Institute</th>
        <th class="yellow-th" colspan="2">Year</th>
        <th class="yellow-th">Grade / Percentage</th>
      </tr>
      <tr>
        <td></td><td></td>
        <td class="yellow-th" style="font-size:9px; width:7%;">From</td>
        <td class="yellow-th" style="font-size:9px; width:7%;">To</td>
        <td></td>
      </tr>
      ${education.map((row) => `
        <tr>
          <td><input type="text" value="${escapeAttr(row.course || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.institute || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.yearFrom || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.yearTo || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.grade || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="5" class="section-head">RELEVANT TRAINING: List the various Development Programs / Professional training courses attended</td></tr>
      <tr>
        <th class="yellow-th">Institute / Organization</th>
        <th class="yellow-th">Training / Development Program attended</th>
        <th class="yellow-th">Location</th>
        <th class="yellow-th">Dates attended</th>
        <th class="yellow-th">Conducted by</th>
      </tr>
      ${training.map((row) => `
        <tr>
          <td><input type="text" value="${escapeAttr(row.institute || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.program || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.location || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.datesAttended || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.conductedBy || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <table class="form-table">
      <tr><td colspan="7" class="section-head">EMPLOYMENT HISTORY</td></tr>
      <tr>
        <th class="yellow-th">Sl No</th>
        <th class="yellow-th">Name of the Organization</th>
        <th class="yellow-th">Location</th>
        <th class="yellow-th">Designation</th>
        <th class="yellow-th">Annual CTC</th>
        <th class="yellow-th" colspan="2">Duration</th>
      </tr>
      <tr>
        <td></td><td></td><td></td><td></td><td></td>
        <td class="yellow-th" style="font-size:9px; width:8%;">To</td>
        <td class="yellow-th" style="font-size:9px; width:8%;">From</td>
      </tr>
      ${employment.map((row, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><input type="text" value="${escapeAttr(row.organization || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.location || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.designation || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.ctc || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.to || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.from || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <div class="page-footer"><span>Confidential</span><span>Page 2 of 4</span></div>
  </div>

  <div class="page" id="page3">
    <div class="pg-title">EMPLOYEE INFORMATION FORM</div>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="4" class="section-head">PASSPORT / DRIVING DETAILS</td></tr>
      <tr>
        <th class="yellow-th" colspan="2">Passport Details</th>
        <th class="yellow-th" colspan="2">Driving License Details</th>
      </tr>
      <tr>
        <td class="label-cell" style="width:14%; font-style:italic;">Passport No.</td>
        <td style="width:36%;"><input type="text" value="${escapeAttr(form.passportNo || "")}"/></td>
        <td class="label-cell" style="width:18%; font-style:italic;">Driving License No.</td>
        <td><input type="text" value="${escapeAttr(form.licenseNo || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Issue Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.passportIssueDate))}"/></td>
        <td class="label-cell" style="font-style:italic;">Issue Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.licenseIssueDate))}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Expiry Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.passportExpiry))}"/></td>
        <td class="label-cell" style="font-style:italic;">Expiry Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.licenseExpiry))}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Place / Country of issue</td>
        <td><input type="text" value="${escapeAttr(form.passportIssuedAt || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Place / Country of Issue</td>
        <td><input type="text" value="${escapeAttr(form.licenseIssuedAt || "")}"/></td>
      </tr>
    </table>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="2" class="section-head">ADDITIONAL INFORMATION</td></tr>
      <tr>
        <td class="label-cell" style="font-weight:bold; width:30%;">Computer Proficiency</td>
        <td><textarea rows="2">${escapeHtml(form.computerProficiency || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-weight:bold;">Special Training</td>
        <td><textarea rows="2">${escapeHtml(form.specialTraining || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-weight:bold;">Thesis / Project Undertaken</td>
        <td><textarea rows="2">${escapeHtml(form.thesisProject || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-weight:bold;">Any other information you would like to give</td>
        <td><textarea rows="2">${escapeHtml(form.otherInfo || "")}</textarea></td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td colspan="4" class="section-head">LANGUAGES KNOWN</td></tr>
      <tr>
        <th class="yellow-th" style="width:40%;">Language</th>
        <th class="yellow-th">Read</th>
        <th class="yellow-th">Write</th>
        <th class="yellow-th">Speak</th>
      </tr>
      ${languages.map((row) => `
        <tr>
          <td><input type="text" value="${escapeAttr(row.language || "")}"/></td>
          <td style="text-align:center;"><input type="checkbox" ${row.read ? "checked" : ""} /></td>
          <td style="text-align:center;"><input type="checkbox" ${row.write ? "checked" : ""} /></td>
          <td style="text-align:center;"><input type="checkbox" ${row.speak ? "checked" : ""} /></td>
        </tr>
      `).join("")}
    </table>

    <div class="page-footer"><span>Confidential</span><span>Page 3 of 4</span></div>
  </div>

  <div class="page" id="page4">
    <div class="pg-title">EMPLOYEE INFORMATION FORM</div>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="2" class="section-head">OTHER INFORMATION</td></tr>
      <tr>
        <td class="label-cell" style="width:55%;">Hobbies &amp; Interest</td>
        <td><input type="text" value="${escapeAttr(form.hobbies || "")}"/></td>
      </tr>
      <tr>
        <td>Are you convicted for any crime?</td>
        <td style="text-align:center;">
          <label><input type="radio" ${form.crimeConvicted === "Yes" ? "checked" : ""}/> Yes</label>&nbsp;&nbsp;
          <label><input type="radio" ${form.crimeConvicted === "No" ? "checked" : ""}/> No</label>
        </td>
      </tr>
      <tr>
        <td>If 'yes', please give details</td>
        <td><input type="text" value="${escapeAttr(form.crimeDetails || "")}"/></td>
      </tr>
      <tr>
        <td>Are you suffering from any major illness?</td>
        <td style="text-align:center;">
          <label><input type="radio" ${form.majorIllness === "Yes" ? "checked" : ""}/> Yes</label>&nbsp;&nbsp;
          <label><input type="radio" ${form.majorIllness === "No" ? "checked" : ""}/> No</label>
        </td>
      </tr>
      <tr>
        <td>If 'yes', please give details</td>
        <td><input type="text" value="${escapeAttr(form.illnessDetails || "")}"/></td>
      </tr>
      <tr>
        <td>Had you applied in our company in past?</td>
        <td style="text-align:center;">
          <label><input type="radio" ${form.appliedBefore === "Yes" ? "checked" : ""}/> Yes</label>&nbsp;&nbsp;
          <label><input type="radio" ${form.appliedBefore === "No" ? "checked" : ""}/> No</label>
        </td>
      </tr>
      <tr>
        <td>If 'yes', you were interviewed for which position?</td>
        <td><input type="text" value="${escapeAttr(form.appliedForPosition || "")}"/></td>
      </tr>
    </table>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="4" class="section-head">REFERENCES ( other than relatives)</td></tr>
      <tr>
        <th class="yellow-th" style="width:6%;">S No.</th>
        <th class="yellow-th">Name &amp; Address</th>
        <th class="yellow-th">Designation &amp;Organization</th>
        <th class="yellow-th">Phone No/ E-mail</th>
      </tr>
      ${references.map((row, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><input type="text" value="${escapeAttr(row.name || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.designation || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.phone || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <div style="text-align:center; font-size:12px; font-weight:bold; margin-bottom:6px; letter-spacing:0.5px;">DECLARATION</div>
    <div class="declaration-text">
      I hereby solemnly declare that the information furnished above, is true and if found incorrect, &nbsp; even<br/>
      after appointment, my services may be terminated without prior notice, as breach of trust.
    </div>

    <table class="office-table" style="width:100%; margin-top:10px;">
      <tr>
        <td style="width:50%;">Place :&nbsp; <span class="sig-line" style="min-width:120px;"><input type="text" value="${escapeAttr(form.place || "")}" style="width:120px;"/></span></td>
        <td style="text-align:right; padding-right:20px;">
          <div style="display:inline-block; text-align:right;">
            <span class="sig-line" style="min-width:180px;">&nbsp;</span>
          </div>
        </td>
      </tr>
      <tr>
        <td>Date :&nbsp; <span class="sig-line" style="min-width:120px;"><input type="date" value="${escapeAttr(formatDate(form.date))}" style="width:120px;"/></span></td>
        <td style="text-align:center; font-size:10px;">Signature of Applicant</td>
      </tr>
    </table>

    <table class="form-table" style="margin-top:14px;">
      <tr><td colspan="4" class="section-head">FOR OFFICE USE ONLY</td></tr>
      <tr>
        <td>Interviewed on <input type="text" style="width:100px;"/></td>
        <td colspan="3">Selected / Not Selected &nbsp; <input type="text" style="width:80px;"/></td>
      </tr>
      <tr>
        <td>Selected as <input type="text" style="width:100px;"/></td>
        <td>in <input type="text" style="width:80px;"/></td>
        <td colspan="2">Dept. <input type="text" style="width:80px;"/></td>
      </tr>
      <tr>
        <td colspan="2">Salary offered Rs. <input type="text" style="width:100px;"/></td>
        <td colspan="2">Per annum CTC. <input type="text" style="width:80px;"/></td>
      </tr>
      <tr>
        <td>Will Join on <input type="date" style="width:110px;"/></td>
        <td colspan="3">Remarks <input type="text" style="width:200px;"/></td>
      </tr>
    </table>

    <div class="auth-block" style="margin-top:20px;">Authorized Signatory</div>

    <div class="page-footer"><span>Confidential</span><span>Page 4 of 4</span></div>
  </div>
</div>
<script>
  window.onload = function() { setTimeout(function() { window.print(); }, 400); };
</script>
</body>
</html>
`;
};

export const buildESIFormHtml = (form: any) => {
  const presentPin = ensureRows(form.presentPin, 6, () => "");
  const permanentPin = ensureRows(form.permanentPin, 6, () => "");
  const nominees = ensureRows(form.nominees, 1, () => ({ name: "", relationship: "", address: "" }));
  const family = ensureRows(form.family, 4, () => ({ name: "", dob: "", relationship: "", residingWith: "", town: "", state: "" }));

  const pinBoxesHtml = (pin: string[]) => {
    return `
      <div style="display: flex; gap: 2px; margin-top: 4px; align-items: center;">
        ${pin.map(digit => `<div style="border: 1px solid #000; width: 18px; height: 18px; text-align: center; font-family: serif; font-size: 11px; line-height: 18px;">${escapeHtml(digit || "")}</div>`).join("")}
      </div>
    `;
  };

  const photoHtml = form.photoDataUrl
    ? `<img src="${form.photoDataUrl}" alt="photo" style="width: 100%; height: 100%; object-fit: cover;" />`
    : `<span style="font-size: 8.5px; color: #555; text-align: center;">Space for<br />photograph</span>`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>ESI Form - 1</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 11px; color: #000; background: #fff; padding: 20px; }
  .esic-page { width: 820px; background: #fff; border: 1px solid #888; padding: 20px 24px; margin: 0 auto; box-sizing: border-box; }
  table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 8px; }
  td, th { border: 1px solid #000; padding: 2px 4px; vertical-align: top; }
  input[type="text"], input[type="date"], input[type="email"], select, textarea {
    width: 100%; border: none; outline: none; font-size: 9.5px;
    font-family: 'Times New Roman', Times, serif; background: transparent; color: #000;
  }
  textarea { resize: none; }
  .th-header { background: #eee; font-weight: bold; text-align: center; font-size: 9px; }
  .bold-num { font-weight: bold; text-align: center; width: 20px; }
  .sig-line { border-bottom: 1px solid #000; display: inline-block; width: 180px; height: 18px; }
  @media print {
    @page { size: A4; margin: 0; }
    body { background: #fff; padding: 0; }
    .esic-page { border: none; padding: 10mm 12mm 12mm 12mm; width: 210mm; height: 297mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: avoid; page-break-inside: avoid; }
    td, th { padding: 1.5px 3px !important; font-size: 8px !important; }
    input, textarea, p, span { font-size: 8px !important; }
  }
</style>
</head>
<body>
<div class="esic-page">
  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
    <div style="display: flex; align-items: center; gap: 8px;">
      <div style="width: 56px; height: 56px; border-radius: 50%; border: 1px solid #555; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #fff;">
        <img src="${esicLogo}" alt="ESIC logo" style="max-width: 100%; max-height: 100%; object-fit: contain;" />
      </div>
      <span style="font-weight: bold; font-size: 13px;">Employer's Code No.</span>
    </div>
    <div style="border: 1px solid #000; width: 300px; height: 26px; text-align: center; font-size: 11px; line-height: 26px; font-weight: bold;">
      ${escapeHtml(form.employerCode || "")}
    </div>
    <div style="text-align: right;">
      <div style="font-weight: bold; font-size: 13px; letter-spacing: 0.5px;">DECLARATION FORM</div>
      <div style="font-weight: bold; font-size: 12px;">FORM - 1</div>
    </div>
  </div>

  <table>
    <tr>
      <td style="width: 55%; padding: 0;">
        <div style="font-weight: bold; padding: 4px; font-size: 11px;">(A) Insured Person's Particulars</div>
        <table style="border: none; margin: 0; width: 100%;">
          <tr>
            <td class="bold-num" style="border-left: none; border-top: none;">1</td>
            <td style="width: 100px; border-top: none;">Insurance No.</td>
            <td style="border-right: none; border-top: none;">${escapeHtml(form.insuranceNo || "")}</td>
          </tr>
          <tr>
            <td class="bold-num" style="border-left: none;">2</td>
            <td>Name<br/><span style="font-size: 10px;">(in block capital)</span></td>
            <td style="border-right: none;">${escapeHtml(form.name || "")}</td>
          </tr>
          <tr>
            <td class="bold-num" style="border-left: none;">3</td>
            <td>Father's/<br/>Husband's Name</td>
            <td style="border-right: none;">${escapeHtml(form.fatherHusbandName || "")}</td>
          </tr>
          <tr>
            <td class="bold-num" style="border-left: none; border-bottom: none;">4</td>
            <td style="border-bottom: none;">Date of Birth</td>
            <td style="border-right: none; border-bottom: none;">
              <div style="display: flex; gap: 8px; align-items: flex-end;">
                <div style="display: flex; flex-direction: column; align-items: center;">
                  <span style="font-size: 9px;">DD</span>
                  <div style="border: 1px solid #000; width: 28px; height: 20px; text-align: center; line-height: 20px;">${escapeHtml(form.dobDD || "")}</div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: center;">
                  <span style="font-size: 9px;">MM</span>
                  <div style="border: 1px solid #000; width: 28px; height: 20px; text-align: center; line-height: 20px;">${escapeHtml(form.dobMM || "")}</div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: center;">
                  <span style="font-size: 9px;">YY</span>
                  <div style="border: 1px solid #000; width: 38px; height: 20px; text-align: center; line-height: 20px;">${escapeHtml(form.dobYY || "")}</div>
                </div>
                <div style="margin-left: 8px; font-size: 10.5px;">
                  <div><span style="font-weight: bold;">5. Marital:</span> ${escapeHtml(form.maritalStatus === "M" ? "Married" : form.maritalStatus === "U" ? "Unmarried" : form.maritalStatus === "W" ? "Widow/Widower" : form.maritalStatus || "")}</div>
                  <div><span style="font-weight: bold;">6. Sex:</span> ${escapeHtml(form.sex || "")}</div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="3" style="border-left: none; border-right: none; border-bottom: none; padding: 0;">
              <div style="display: flex;">
                <div style="flex: 1; border-right: 1px solid #000; padding: 6px;">
                  <div style="font-weight: bold; font-size: 10.5px; margin-bottom: 2px;">7. Present Address</div>
                  <div style="min-height: 36px; white-space: pre-wrap;">${escapeHtml(form.presentAddress || "")}</div>
                  <div style="display: flex; align-items: center; gap: 4px; margin-top: 4px;">
                    <span>Pin:</span>
                    ${pinBoxesHtml(presentPin)}
                  </div>
                  <div style="margin-top: 4px;">e-mail: ${escapeHtml(form.presentEmail || "")}</div>
                </div>
                <div style="flex: 1; padding: 6px;">
                  <div style="font-weight: bold; font-size: 10.5px; margin-bottom: 2px;">8. Permanent Address</div>
                  <div style="min-height: 36px; white-space: pre-wrap;">${escapeHtml(form.permanentAddress || "")}</div>
                  <div style="display: flex; align-items: center; gap: 4px; margin-top: 4px;">
                    <span>Pin:</span>
                    ${pinBoxesHtml(permanentPin)}
                  </div>
                  <div style="margin-top: 4px;">e-mail: ${escapeHtml(form.permanentEmail || "")}</div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="3" style="border-left: none; border-right: none; border-bottom: none; padding: 0; border-top: 1px solid #000;">
              <div style="display: flex;">
                <div style="flex: 1; border-right: 1px solid #000; padding: 4px; font-size: 10.5px;">
                  <span style="font-weight: bold;">Branch office:</span> ${escapeHtml(form.branchOffice || "")}
                </div>
                <div style="flex: 1; padding: 4px; font-size: 10.5px;">
                  <span style="font-weight: bold;">Dispensary:</span> ${escapeHtml(form.dispensary || "")}
                </div>
              </div>
            </td>
          </tr>
        </table>
      </td>
      
      <td style="width: 45%; padding: 0;">
        <div style="font-weight: bold; padding: 4px; font-size: 11px;">(B) Employer's Particulars</div>
        <table style="border: none; margin: 0; width: 100%;">
          <tr>
            <td style="width: 120px; border-left: none; border-top: none;"><span style="font-weight: bold;">10. Date of<br/>Appointment</span></td>
            <td style="border-right: none; border-top: none;">
              <div style="display: flex; gap: 4px; align-items: flex-end;">
                <div style="display: flex; flex-direction: column; align-items: center;">
                  <span style="font-size: 9px;">Day</span>
                  <div style="border: 1px solid #000; width: 30px; height: 20px; text-align: center; line-height: 20px;">${escapeHtml(form.dobApptDay || "")}</div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: center;">
                  <span style="font-size: 9px;">Month</span>
                  <div style="border: 1px solid #000; width: 36px; height: 20px; text-align: center; line-height: 20px;">${escapeHtml(form.dobApptMonth || "")}</div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: center;">
                  <span style="font-size: 9px;">Year</span>
                  <div style="border: 1px solid #000; width: 44px; height: 20px; text-align: center; line-height: 20px;">${escapeHtml(form.dobApptYear || "")}</div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="border-left: none; border-right: none;">
              <div style="font-weight: bold; font-size: 10px; margin-bottom: 2px;">11. Name &amp; Address of the employer</div>
              <div style="min-height: 30px; white-space: pre-wrap;">${escapeHtml(form.employerNameAddress || "")}</div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="border-left: none; border-right: none; border-bottom: none;">
              <div style="font-weight: bold; font-size: 10px; margin-bottom: 4px;">12. In case of any previous employment details:</div>
              <div style="margin-bottom: 2px;">Previous Ins. No.: ${escapeHtml(form.previousInsNo || "")}</div>
              <div style="margin-bottom: 2px;">Emplrs. Code No.: ${escapeHtml(form.previousEmpCode || "")}</div>
              <div style="font-weight: bold; font-size: 10px; margin-top: 4px; margin-bottom: 2px;">Name &amp; Address of previous employer</div>
              <div style="min-height: 30px; white-space: pre-wrap;">${escapeHtml(form.previousEmployerAddress || "")}</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  <div style="font-size: 9px; font-style: italic; margin-bottom: 2px;">
    (c) Details of the nominee u/s 71 of ESI Act 1948 / Rule 56(2) of ESI (Central) Rules 1950 for payment of cash benefit in the event of death
  </div>
  <table style="font-size: 9.5px;">
    <thead>
      <tr>
        <th class="th-header" style="width: 33%;">Name of the Nominee</th>
        <th class="th-header" style="width: 33%;">Relationship with insured person</th>
        <th class="th-header" style="width: 34%;">Address</th>
      </tr>
    </thead>
    <tbody>
      ${nominees.map(nom => `
        <tr>
          <td>${escapeHtml(nom.name || "")}</td>
          <td>${escapeHtml(nom.relationship || "")}</td>
          <td style="white-space: pre-wrap;">${escapeHtml(nom.address || "")}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  <div style="font-size: 9px; text-align: justify; margin-bottom: 6px; line-height: 1.2;">
    I hereby declare that the above particulars have been given by me and are correct to the best of my knowledge and belief. I also undertake to
    intimate to the corporation any change in the membership of my family within 15 days of such change having occurred.
  </div>
  <div style="font-weight: bold; font-size: 9px; margin-bottom: 4px;">Counter Signature of the Employer</div>
  <div style="display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 9px; text-align: center;">
    <div>
      <span class="sig-line"></span><br/>
      <span>Signature with Seal</span>
    </div>
    <div>
      <span class="sig-line"></span><br/>
      <span>Signature / T.I. of I P</span>
    </div>
  </div>

  <div style="font-weight: bold; font-size: 9.5px; margin-bottom: 2px;">(D) FAMILY PARTICULARS OF INSURED PERSON</div>
  <table style="font-size: 10.5px;">
    <thead>
      <tr>
        <th class="th-header" rowspan="2" style="width: 5%;">Sl. No.</th>
        <th class="th-header" rowspan="2" style="width: 20%;">Name</th>
        <th class="th-header" rowspan="2" style="width: 14%;">Date of Birth</th>
        <th class="th-header" rowspan="2" style="width: 18%;">Relationship with<br/>insured person</th>
        <th class="th-header" rowspan="2" style="width: 18%;">Whether residing with<br/>him/her or not<br/>YES / NO</th>
        <th class="th-header" colspan="2" style="width: 25%;">If No, State place of Residence</th>
      </tr>
      <tr>
        <th class="th-header">TOWN</th>
        <th class="th-header">STATE</th>
      </tr>
    </thead>
    <tbody>
      ${family.map((fam, idx) => `
        <tr>
          <td style="text-align: center; font-weight: bold;">${idx + 1}</td>
          <td>${escapeHtml(fam.name || "")}</td>
          <td>${escapeHtml(fam.dob || "")}</td>
          <td>${escapeHtml(fam.relationship || "")}</td>
          <td style="text-align: center;">${escapeHtml(fam.residingWith || "")}</td>
          <td>${escapeHtml(fam.town || "")}</td>
          <td>${escapeHtml(fam.state || "")}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  <div style="display: flex; gap: 16px; align-items: flex-start; border-top: 1px dashed #000; padding-top: 8px; margin-top: 8px;">
    <div style="flex: 1;">
      <div style="text-align: center; font-weight: bold; font-size: 9.5px;">ESI CORPORATION</div>
      <div style="text-align: center; font-size: 9px; margin-bottom: 4px;">Temporary Identity Card</div>
      <table style="font-size: 10.5px; border: 1px solid #000;">
        <tr>
          <td style="font-weight: bold; width: 130px;">Name</td>
          <td colspan="3">${escapeHtml(form.tiName || "")}</td>
        </tr>
        <tr>
          <td style="font-weight: bold;">Ins No</td>
          <td>${escapeHtml(form.tiInsNo || "")}</td>
          <td style="font-weight: bold; width: 90px;">Date of Entry</td>
          <td>${escapeHtml(form.tiDateOfEntry || "")}</td>
        </tr>
        <tr>
          <td style="font-weight: bold;">Father's/Husband's Name</td>
          <td>${escapeHtml(form.tiFatherHusband || "")}</td>
          <td style="font-weight: bold;">Date of Birth</td>
          <td>${escapeHtml(form.tiDob || "")}</td>
        </tr>
        <tr>
          <td style="font-weight: bold;">Branch Office</td>
          <td>${escapeHtml(form.tiBranchOffice || "")}</td>
          <td style="font-weight: bold;">Dispensary</td>
          <td>${escapeHtml(form.tiDispensary || "")}</td>
        </tr>
        <tr>
          <td style="font-weight: bold;">Name, Address &amp;<br/>Code No. of the employer</td>
          <td colspan="3" style="white-space: pre-wrap;">${escapeHtml(form.tiEmployerDetails || "")}</td>
        </tr>
      </table>
      <div style="font-size: 9px; margin-top: 4px;">
        Validity: Dated <span class="sig-line" style="width: 120px; height: 12px; vertical-align: bottom;"></span>
      </div>
      <div style="display: flex; justify-content: space-between; margin-top: 8px; font-size: 9px; text-align: center;">
        <div>
          <span class="sig-line" style="width: 120px;"></span><br/>
          <span>Signature / T.I. of I P</span>
        </div>
        <div>
          <span class="sig-line" style="width: 130px;"></span><br/>
          <span>Signature of B.M. with Seal</span>
        </div>
      </div>
    </div>
    <div style="width: 160px; text-align: right; flex-shrink: 0;">
      <div style="font-size: 9px; margin-bottom: 4px;">Valid for 3 months from date of appointment</div>
      <div style="border: 1px solid #000; width: 85px; height: 100px; display: flex; align-items: center; justify-content: center; margin-left: auto; overflow: hidden; background: #fafafa;">
        ${photoHtml}
      </div>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; font-size: 9px; color: #555; margin-top: 10px;">
    <span>Confidential</span><span>Page 1 of 1</span>
  </div>
</div>
<script>
  window.onload = function() { setTimeout(function() { window.print(); }, 400); };
</script>
</body>
</html>
`;
};

export const buildEPFFormHtml = (form: any) => {
  const dob = form.dob || { day: "", month: "", year: "" };
  const prevPFAccount = form.prevPFAccount || { ap: "", hyd: "", estCode: "", extn: "", pfNo: "" };

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>EPF New Form No. 11</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 10.5px; color: #000; background: #fff; padding: 20px; }
  .page { width: 820px; background: #ffffff; border: 1px solid #888888; padding: 20px 30px; margin: 0 auto; box-sizing: border-box; }
  .top-header { display: flex; justify-content: space-between; border-bottom: 2px solid #000000; padding-bottom: 12px; margin-bottom: 12px; }
  .top-left { display: flex; align-items: center; gap: 12px; width: 60%; }
  .org-text { display: flex; flex-direction: column; }
  .org-name { font-size: 12px; font-weight: bold; color: #000000; }
  .org-sub { font-size: 9.5px; color: #444444; line-height: 1.3; margin-top: 3px; }
  .top-right { width: 38%; display: flex; flex-direction: column; align-items: flex-end; text-align: right; }
  .form-title-block { display: flex; flex-direction: column; margin-bottom: 8px; }
  .ftitle { font-size: 13px; font-weight: bold; text-transform: uppercase; color: #000000; }
  .fsubtitle { font-size: 9.5px; color: #444444; margin-top: 2px; }
  .meta-row { display: flex; align-items: center; gap: 8px; margin-top: 5px; font-size: 10.5px; font-weight: bold; }
  .meta-row label { width: 80px; text-align: left; }
  .underline-field { border: none; border-bottom: 1px solid #000; background: transparent; font-size: 11px; width: 200px; padding: 0 4px; }
  .decl-banner { font-size: 10px; text-align: center; margin: 10px 0; font-weight: bold; line-height: 1.4; padding: 4px; border: 1px solid #000000; }
  table.main { width: 100%; border-collapse: collapse; margin-top: 12px; border: 1px solid #000000; }
  table.main td { border: 1px solid #000000; padding: 4px 6px; font-size: 10.5px; color: #000000; vertical-align: middle; }
  .c-num { width: 30px; text-align: center; font-weight: bold; }
  .c-label { width: 320px; font-weight: bold; line-height: 1.4; }
  .c-input { padding: 4px 6px !important; }
  .radio-row { display: flex; gap: 15px; font-size: 10px; padding: 3px 0; }
  .yn-row-cell { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; }
  .yr { display: flex; gap: 20px; }
  .mand-hdr td { background-color: #eeeeee; font-weight: bold; text-align: center; font-size: 9.5px; text-transform: uppercase; padding: 4px 5px !important; }
  .pf-segs { display: flex; border: 1px solid #000000; font-size: 9px; margin-left: auto; }
  .pf-seg { display: flex; flex-direction: column; align-items: center; border-right: 1px solid #000000; text-align: center; }
  .pf-seg:last-child { border-right: none; }
  .pf-seg span { padding: 1px 4px; font-weight: bold; background: #eeeeee; border-bottom: 1px solid #000000; width: 100%; }
  .pf-box { width: 50px; height: 20px; border: none; text-align: center; font-size: 10px; background: transparent; }
  .undertaking ol { padding-left: 20px; margin: 8px 0; }
  .undertaking ol li { font-size: 10.5px; line-height: 1.4; margin-bottom: 4px; }
  .u-title, .e-title { font-size: 11px; font-weight: bold; text-decoration: underline; margin-bottom: 6px; text-transform: uppercase; }
  .emp-line { display: flex; align-items: center; gap: 6px; font-size: 10.5px; margin-bottom: 6px; }
  .ef { border: none; border-bottom: 1px solid #000000; outline: none; background: transparent; padding: 0 4px; font-size: 10.5px; }
  .sub-head { font-size: 10.5px; font-weight: bold; margin-top: 8px; margin-bottom: 4px; }
  .check-list { display: flex; flex-direction: column; gap: 4px; margin-left: 10px; margin-bottom: 8px; }
  .check-list label { display: flex; align-items: center; gap: 6px; font-size: 10px; }
  .emp-sign-row { display: flex; justify-content: space-between; align-items: center; margin-top: 25px; border-top: 1px dashed #cccccc; padding-top: 12px; }
  .emp-sign-label { font-size: 10.5px; font-weight: bold; }
  .sf-input { border: none; border-bottom: 1px solid #000000; outline: none; padding: 2px 5px; background: transparent; font-size: 10.5px; }
  @media print {
    @page { size: A4; margin: 0; }
    body { background: #fff; padding: 0; }
    .page { border: none; padding: 6px 12px; margin: 0; width: 100%; font-size: 7.9px; box-sizing: border-box; line-height: 1.18; }
    .top-header { padding-bottom: 4px; margin-bottom: 4px; }
    .ftitle { font-size: 10.5px !important; }
    .org-name { font-size: 9.5px !important; }
    .org-sub { font-size: 7.5px !important; }
    .underline-field { width: 160px; height: 16px; font-size: 7.9px; }
    table.main td { padding: 2.2px 4px; font-size: 7.9px; }
    .line-input { min-height: 17px; font-size: 7.9px; }
    .decl-banner { font-size: 7.8px; margin: 4px 0; padding: 2px; }
    .u-title, .e-title { font-size: 8.2px; margin-bottom: 2px; text-align: center; }
    .undertaking ol li { font-size: 7.8px; }
    .emp-line { font-size: 7.8px; }
    .check-list label { font-size: 7.5px; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="top-header">
    <div class="top-left">
      <div style="width: 56px; height: 56px; border-radius: 50%; border: 2px solid #555; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #fff;">
        <img src="${sharedLogo}" alt="logo" style="max-width: 100%; max-height: 100%; object-fit: contain;" />
      </div>
      <div class="org-text">
        <div class="org-name">EMPLOYEES PROVIDENT FUND ORGANIZATION</div>
        <div class="org-sub">
          Employees provident funds scheme, 1952 (paragraph 34 &amp; 57) &amp;<br/>
          Employees pension scheme 1995 (paragraph 24)
        </div>
      </div>
    </div>
    <div class="top-right">
      <div class="form-title-block">
        <div class="ftitle">New Form No.11- Declaration Form</div>
        <div class="fsubtitle">(To be retained by the employer for future reference)</div>
      </div>
      <div class="meta-row">
        <label>Emp Code : </label>
        <span class="underline-field" style="display: inline-block; border-bottom: 1px solid #000; width: 200px; text-align: left; height: 20px;">${escapeHtml(form.empCode || "")}</span>
      </div>
      <div class="meta-row">
        <label>Company : </label>
        <span class="underline-field" style="display: inline-block; border-bottom: 1px solid #000; width: 200px; text-align: left; height: 20px;">${escapeHtml(form.company || "")}</span>
      </div>
    </div>
  </div>

  <div class="decl-banner">
    (Declaration by a person taking up employment in any establishment on which EPF Scheme, 1952 and/or EPS 1995 is applicable)
  </div>

  <table class="main">
    <tr>
      <td class="c-num">1</td>
      <td class="c-label">Name of the member</td>
      <td class="c-input">${escapeHtml(form.memberName || "")}</td>
    </tr>
    <tr>
      <td class="c-num">2</td>
      <td class="c-label">
        Father's Name / Spouse's Name<br/>
        <span style="font-size: 9.5px;">(Relationship: ${escapeHtml(form.relationship || "")})</span>
      </td>
      <td class="c-input">${escapeHtml(form.relationName || "")}</td>
    </tr>
    <tr>
      <td class="c-num">3</td>
      <td class="c-label">Date of Birth (DD/MM/YYYY)</td>
      <td class="c-input">
        <span style="border: 1px solid #000; padding: 2px 6px; margin-right: 4px;">${escapeHtml(dob.day || "")}</span>
        <span style="border: 1px solid #000; padding: 2px 6px; margin-right: 4px;">${escapeHtml(dob.month || "")}</span>
        <span style="border: 1px solid #000; padding: 2px 8px;">${escapeHtml(dob.year || "")}</span>
      </td>
    </tr>
    <tr>
      <td class="c-num">4</td>
      <td class="c-label">Gender</td>
      <td class="c-input" style="text-transform: capitalize;">${escapeHtml(form.gender || "")}</td>
    </tr>
    <tr>
      <td class="c-num">5</td>
      <td class="c-label">Marital Status</td>
      <td class="c-input" style="text-transform: capitalize;">${escapeHtml(form.maritalStatus || "")}</td>
    </tr>
    <tr>
      <td class="c-num">6</td>
      <td class="c-label">
        (a) Email ID:<br/><br/>
        (b) Mobile No:
      </td>
      <td class="c-input">
        <div>${escapeHtml(form.email || "")}</div>
        <div style="margin-top: 8px;">${escapeHtml(form.mobile || "")}</div>
      </td>
    </tr>
    <tr>
      <td class="c-num">7*</td>
      <td colspan="2">
        <div class="yn-row-cell">
          <span>Whether earlier a member of Employees' Provident Fund Scheme, 1952</span>
          <span style="font-weight: bold; text-transform: uppercase;">${escapeHtml(form.prevEPF || "-")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td class="c-num">8*</td>
      <td colspan="2">
        <div class="yn-row-cell">
          <span>Whether earlier a member of Employees' Pension Scheme, 1995</span>
          <span style="font-weight: bold; text-transform: uppercase;">${escapeHtml(form.prevEPS || "-")}</span>
        </div>
      </td>
    </tr>
    <tr class="mand-hdr">
      <td colspan="3">If response to any or both of (7) &amp; (8) above is yes, MANDATORY FILL UP THE (COLUMN 9)</td>
    </tr>
    <tr>
      <td class="c-num" rowspan="5">9</td>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">a)</span>
          <span style="width: 220px;">Universal Account Number (UAN)</span>
          <span>${escapeHtml(form.uan || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span style="font-weight: bold; width: 15px;">b)</span>
          <span style="width: 140px;">Previous PF a/c No</span>
          <div class="pf-segs">
            <div class="pf-seg"><span>AP</span><div class="pf-box" style="line-height: 20px;">${escapeHtml(prevPFAccount.ap || "")}</div></div>
            <div class="pf-seg"><span>HYD</span><div class="pf-box" style="line-height: 20px;">${escapeHtml(prevPFAccount.hyd || "")}</div></div>
            <div class="pf-seg"><span>EST.CODE</span><div class="pf-box" style="width: 65px; line-height: 20px;">${escapeHtml(prevPFAccount.estCode || "")}</div></div>
            <div class="pf-seg"><span>EXTN</span><div class="pf-box" style="width: 40px; line-height: 20px;">${escapeHtml(prevPFAccount.extn || "")}</div></div>
            <div class="pf-seg"><span>PF NO.</span><div class="pf-box" style="width: 65px; line-height: 20px;">${escapeHtml(prevPFAccount.pfNo || "")}</div></div>
          </div>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">c)</span>
          <span style="width: 250px;">Date of exit from previous employment (DD/MM/YYYY)</span>
          <span>${escapeHtml(form.exitDate || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">d)</span>
          <span style="width: 250px;">Scheme Certificate No (if Issued)</span>
          <span>${escapeHtml(form.certificateNo || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">e)</span>
          <span style="width: 250px;">Pension Payment Order (PPO) No (if Issued)</span>
          <span>${escapeHtml(form.ppoNo || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td class="c-num" rowspan="4">10</td>
      <td colspan="2">
        <div class="yn-row-cell">
          <span><span style="font-weight: bold;">a)</span> International Worker:</span>
          <span style="font-weight: bold; text-transform: uppercase;">${escapeHtml(form.intlWorker || "-")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">b)</span>
          <span style="width: 320px;">If Yes, State Country Of Origin (India / Name of Other Country)</span>
          <span>${escapeHtml(form.countryOrigin || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">c)</span>
          <span style="width: 320px;">Passport No</span>
          <span>${escapeHtml(form.passportNo || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">d)</span>
          <span style="width: 320px;">Validity Of Passport (DD/MM/YYYY) to (DD/MM/YYYY)</span>
          <span>${escapeHtml(form.passportValidFrom || "")} to ${escapeHtml(form.passportValidTo || "")}</span>
        </div>
      </td>
    </tr>
    <tr class="kyc-hdr">
      <td colspan="3">KYC Details: (attach Self attested copies of following KYCs) **</td>
    </tr>
    <tr>
      <td class="c-num" rowspan="3">11</td>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">a)</span>
          <span style="width: 220px;">Bank Account No &amp; IFS code</span>
          <span>${escapeHtml(form.bankAccount || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">b)</span>
          <span style="width: 220px;">AADHAR Number (12 Digit)</span>
          <span>${escapeHtml(form.aadhar || "")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-weight: bold; width: 15px;">c)</span>
          <span style="width: 220px;">Permanent Account Number (PAN), If available</span>
          <span>${escapeHtml(form.pan || "")}</span>
        </div>
      </td>
    </tr>
  </table>

  <div class="undertaking" style="margin-top: 10px;">
    <div class="u-title">UNDERTAKING</div>
    <ol>
      <li>Certified that the Particulars are true to the best of my Knowledge</li>
      <li>I authorize EPFO to use my Aadhar for verification / e KYC purpose for service delivery</li>
      <li>Kindly transfer the funds and service details, if applicable, from the previous PF account as declared above to the present P.F Account.</li>
      <li>In case of changes in above details the same will be intimated to employer at the earliest.</li>
    </ol>
    <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8px;">
      <div>Date: <span style="border-bottom: 1px solid #000; display: inline-block; width: 120px; text-align: center;">${escapeHtml(form.memberDate || "")}</span></div>
      <div>Place: <span style="border-bottom: 1px solid #000; display: inline-block; width: 120px; text-align: center;">${escapeHtml(form.memberPlace || "")}</span></div>
      <div style="font-weight: bold;">Signature of Member</div>
    </div>
  </div>

  <div class="employer" style="margin-top: 15px; border-top: 1px dashed #ccc; padding-top: 10px;">
    <div class="e-title" style="text-align: center;">DECLARATION BY PRESENT EMPLOYER</div>
    <div class="emp-line">
      A) The member Mr./Ms./Mrs. <span style="border-bottom: 1px solid #000; padding: 0 4px; font-weight: bold;">${escapeHtml(form.employerName || "")}</span> has joined on <span style="border-bottom: 1px solid #000; padding: 0 4px; font-weight: bold;">${escapeHtml(form.joinDate || "")}</span> and has been allotted PF Number <span style="border-bottom: 1px solid #000; padding: 0 4px; font-weight: bold;">${escapeHtml(form.pfNumber || "")}</span>.
    </div>
    <div class="sub-head">B) In case person was earlier not a member of EPF Scheme, 1952 and EPS, 1995:</div>
    <div class="emp-line" style="margin-left: 10px;">
      The UAN Allotted for the member is: <span style="border-bottom: 1px solid #000; padding: 0 4px; font-weight: bold;">${escapeHtml(form.allocatedUAN || "")}</span>
    </div>
    <div style="font-size: 10px; margin-left: 10px; margin-bottom: 4px;">
      KYC status in UAN database: <strong>${escapeHtml(form.kycStatus === "notUploaded" ? "Have not been uploaded" : form.kycStatus === "uploadedNotApproved" ? "Have been uploaded but not approved" : form.kycStatus === "uploadedApproved" ? "Have been uploaded and approved" : "-")}</strong>
    </div>
    <div class="sub-head">C) In case the person was earlier a member of EPF Scheme, 1952 and EPS, 1995:</div>
    <div style="font-size: 10px; margin-left: 10px;">
      Transfer status: <strong>${escapeHtml(form.transferStatus === "approved" ? "Approved with DSC and transfer generated" : form.transferStatus === "physical" ? "Establishment DSC not registered, physical claim needed" : "-")}</strong>
    </div>

    <div class="emp-sign-row">
      <div>Date: <span style="border-bottom: 1px solid #000; display: inline-block; width: 120px;"></span></div>
      <div class="emp-sign-label">Signature of Employer with seal of Establishment</div>
    </div>
  </div>
</div>
<script>
  window.onload = function() { setTimeout(function() { window.print(); }, 400); };
</script>
</body>
</html>
`;
};

export const buildNominationFormHtml = (form: any) => {
  const epfNominees = ensureRows(form.epfNominees, 3, () => ({ nameAddress: "", relationship: "", dob: "", shareAmount: "", guardianDetails: "" }));
  const familyMembers = ensureRows(form.familyMembers, 5, () => ({ name: "", address: "", dob: "", relationship: "" }));

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Nomination and Declaration Form</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 11px; color: #000; background: #fff; padding: 20px; }
  .nomination-page { width: 820px; background: #ffffff; border: 1px solid #888888; padding: 30px 40px; margin: 0 auto 20px auto; box-sizing: border-box; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1px solid #000; }
  td, th { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; font-size: 10.5px; }
  .yellow-th { background: #ffff99; font-weight: bold; font-size: 9px; text-align: center; }
  .label-cell { width: 180px; font-weight: bold; }
  .num-cell { width: 25px; text-align: center; font-weight: bold; }
  .bold-center { text-align: center; font-weight: bold; }
  @media print {
    @page { size: A4; margin: 0; }
    body { background: #fff; padding: 0; }
    .nomination-page { border: none; padding: 18mm 20mm; margin: 0; width: 210mm; height: 297mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
    .nomination-page:last-child { page-break-after: avoid; }
    td, th { padding: 2.2px 4px !important; font-size: 8.5px !important; }
    input, textarea, p, li { font-size: 8.5px !important; }
  }
</style>
</head>
<body>
<div class="nomination-page">
  <div style="text-align: center; margin-bottom: 12px;">
    <div style="display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 4px;">
      <div style="width: 56px; height: 56px; border-radius: 50%; border: 2px solid #555; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #fff;">
        <img src="${sharedLogo}" alt="logo" style="max-width: 100%; max-height: 100%; object-fit: contain;" />
      </div>
      <div style="flex: 1;">
        <div style="font-weight: bold; font-size: 12px;">FORM - 2 (Revised)</div>
        <div style="font-weight: bold; font-size: 20px; text-transform: uppercase; tracking-wide; line-height: 1.2;">Nomination and Declaration Form</div>
        <div style="font-weight: bold; font-size: 11px;">FOR EXEMPTED / UNEXEMPTED ESTABLISHMENTS</div>
      </div>
    </div>
    <div style="font-size: 10px; margin-top: 4px;">Declaration and Nomination Form Under the Employee's Provident Funds &amp; Employees' Pension Scheme</div>
    <div style="font-size: 9.5px; color: #333;">(Paragraph 33 &amp; 61 (1) of the Employees' Provident Fund Scheme, 1952 &amp; Paragraph 18 of the Employees' Pension Scheme, 1995)</div>
  </div>

  <table>
    <tr>
      <td class="num-cell">1</td>
      <td class="label-cell">Name (In Block Letters)</td>
      <td style="width: 10px; text-align: center;">:</td>
      <td>${escapeHtml(form.name || "")}</td>
    </tr>
    <tr>
      <td class="num-cell">2</td>
      <td class="label-cell">Father's / Husband's Name</td>
      <td style="text-align: center;">:</td>
      <td>${escapeHtml(form.fatherHusbandName || "")}</td>
    </tr>
    <tr>
      <td class="num-cell">3</td>
      <td class="label-cell">Date of Birth</td>
      <td style="text-align: center;">:</td>
      <td>${escapeHtml(form.dob || "")}</td>
    </tr>
    <tr>
      <td class="num-cell">4</td>
      <td class="label-cell">Sex</td>
      <td style="text-align: center;">:</td>
      <td>${escapeHtml(form.sex || "")}</td>
    </tr>
    <tr>
      <td class="num-cell">5</td>
      <td class="label-cell">Marital Status</td>
      <td style="text-align: center;">:</td>
      <td>${escapeHtml(form.maritalStatus || "")}</td>
    </tr>
    <tr>
      <td class="num-cell">6</td>
      <td class="label-cell">Account Number</td>
      <td style="text-align: center;">:</td>
      <td>
        <span style="border: 1px solid #000; padding: 2px 6px; margin-right: 4px; font-family: monospace;">${escapeHtml(form.acct1 || "")}</span>
        <span style="border: 1px solid #000; padding: 2px 6px; margin-right: 4px; font-family: monospace;">${escapeHtml(form.acct2 || "")}</span>
        <span style="border: 1px solid #000; padding: 2px 6px; margin-right: 4px; font-family: monospace;">${escapeHtml(form.acct3 || "")}</span>
        <span style="border: 1px solid #000; padding: 2px 6px; font-family: monospace;">${escapeHtml(form.acct4 || "")}</span>
      </td>
    </tr>
    <tr>
      <td class="num-cell">7</td>
      <td class="label-cell">Address</td>
      <td style="text-align: center;">:</td>
      <td style="padding: 0;">
        <div style="border-bottom: 1px solid #000; padding: 4px 6px;"><strong>Permanent:</strong> ${escapeHtml(form.addrPermanent || "")}</div>
        <div style="padding: 4px 6px;"><strong>Temporary:</strong> ${escapeHtml(form.addrTemporary || "")}</div>
      </td>
    </tr>
    <tr>
      <td class="num-cell">8</td>
      <td class="label-cell">Date of Joining</td>
      <td style="text-align: center;">:</td>
      <td style="padding: 0;">
        <div style="border-bottom: 1px solid #000; padding: 4px 6px;"><strong>EPF:</strong> ${escapeHtml(form.dojEPF || "")}</div>
        <div style="padding: 4px 6px;"><strong>EPS:</strong> ${escapeHtml(form.dojEPS || "")}</div>
      </td>
    </tr>
  </table>

  <div class="bold-center" style="font-size: 12px; margin-bottom: 4px;">PART - A (EPF)</div>
  <p style="font-size: 10.5px; line-height: 1.4; text-align: justify; margin-bottom: 8px;">
    I hereby nominate the person(s) / cancel the nomination made by me previously and person(s) mentioned below to receive the amount standing to my credit in the Employees' Provident Fund, in the event of my death.
  </p>

  <table>
    <thead>
      <tr>
        <th class="yellow-th" style="width: 22%;">Name &amp; Address of the Nominee/ Nominees</th>
        <th class="yellow-th" style="width: 16%;">Nominee's relationship with the member</th>
        <th class="yellow-th" style="width: 10%;">Date of Birth</th>
        <th class="yellow-th" style="width: 24%;">Total amount of share of accumulation in provident fund to be paid to each nominee</th>
        <th class="yellow-th" style="width: 28%;">If the nominee is minor, name, address &amp; relationship of the guardian</th>
      </tr>
      <tr>
        <td class="bold-center" style="background: #f5f5f5; font-size: 10px;">1</td>
        <td class="bold-center" style="background: #f5f5f5; font-size: 10px;">2</td>
        <td class="bold-center" style="background: #f5f5f5; font-size: 10px;">3</td>
        <td class="bold-center" style="background: #f5f5f5; font-size: 10px;">4</td>
        <td class="bold-center" style="background: #f5f5f5; font-size: 10px;">5</td>
      </tr>
    </thead>
    <tbody>
      ${epfNominees.map(nom => `
        <tr style="height: 48px;">
          <td style="white-space: pre-wrap;">${escapeHtml(nom.nameAddress || "")}</td>
          <td>${escapeHtml(nom.relationship || "")}</td>
          <td>${escapeHtml(nom.dob || "")}</td>
          <td>${escapeHtml(nom.shareAmount || "")}</td>
          <td style="white-space: pre-wrap;">${escapeHtml(nom.guardianDetails || "")}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  <ol style="margin-bottom: 12px; list-style-type: decimal; padding-left: 20px; font-size: 10px; line-height: 1.4;">
    <li>Certified that I have no family as defined in para 2 (g) of the Employee's Provident Fund Scheme 1952 and should I acquire a family hereafter the above nomination should be deemed as cancelled.</li>
    <li>Certified that my father / mother is / are dependent upon me.</li>
    <li>Unmarried members in the absence of dependent parents may nominate any other person to receive the shares.</li>
  </ol>

  <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 15px;">
    <div style="border: 1px solid #000; padding: 4px; font-size: 9.5px; width: 52%; line-height: 1.3;">
      <strong>Note:</strong> A Fresh nomination shall be made by the member on his/her marriage and any nomination made before such marriage shall be deemed to be invalid.
    </div>
    <div style="text-align: center; font-size: 10.5px;">
      <div style="height: 25px;"></div>
      <div style="border-top: 1px dotted #000; width: 220px; margin-top: 4px;"></div>
      <div>Signature or thumb impression of the Subscriber</div>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; font-size: 9px; color: #555; margin-top: 12px;">
    <span>Confidential</span><span>Page 1 of 2</span>
  </div>
</div>

<div class="nomination-page">
  <div class="bold-center" style="font-size: 12px; margin-bottom: 4px;">PART - B (EPS)</div>
  <p style="font-size: 10.5px; line-height: 1.4; text-align: justify; margin-bottom: 8px;">
    I hereby furnish below particulars of the members of my family who would be eligible to receive widow/children pension in the event of my death.
  </p>

  <table>
    <thead>
      <tr>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; width: 6%;">S.No</th>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px;">Name of the Family Members</th>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; width: 25%;">Address</th>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; width: 18%;">Date of Birth</th>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; width: 18%;">Relationship</th>
      </tr>
    </thead>
    <tbody>
      ${familyMembers.map((fam, idx) => `
        <tr style="height: 28px;">
          <td class="bold-center">${idx + 1}</td>
          <td>${escapeHtml(fam.name || "")}</td>
          <td>${escapeHtml(fam.address || "")}</td>
          <td>${escapeHtml(fam.dob || "")}</td>
          <td>${escapeHtml(fam.relationship || "")}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  <p style="font-size: 10.5px; line-height: 1.4; text-align: justify; margin-bottom: 8px;">
    I hereby nominate the following person for receiving the monthly widow pension in the event of my death without leaving any eligible family member for receiving pension.
  </p>

  <table>
    <thead>
      <tr>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; text-align: left; width: 38%;">Name &amp; Address of the Nominee</th>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; text-align: left; width: 24%;">Relationship with the member</th>
        <th class="bold-center" style="background: #f5f5f5; font-size: 10px; text-align: left; width: 20%;">Date of Birth</th>
      </tr>
    </thead>
    <tbody>
      <tr style="height: 48px;">
        <td style="white-space: pre-wrap;">${escapeHtml(form.nomBName || "")}</td>
        <td>${escapeHtml(form.nomBRelationship || "")}</td>
        <td>${escapeHtml(form.nomBDob || "")}</td>
      </tr>
    </tbody>
  </table>

  <p style="font-size: 10.5px; margin-bottom: 12px;">
    Certified that I have no family as defined in para 2 (vii) of the Employee's Pension Scheme 1995 and should I acquire a family hereafter the above nomination should be deemed as cancelled.
  </p>

  <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 12px; font-size: 10.5px;">
    <div>Date: <span style="border-bottom: 1px solid #000; display: inline-block; width: 140px; text-align: center;">${escapeHtml(form.subDate || "")}</span></div>
    <div style="text-align: center;">
      <div style="border-top: 1px dotted #000; width: 220px; margin-top: 4px;"></div>
      <div style="margin-top: 2px;">Signature / Thumb impression of the subscriber</div>
    </div>
  </div>

  <div style="border: 1px solid #000; padding: 10px 15px; margin-top: 10px; font-size: 10.5px; line-height: 1.4;">
    <div class="bold-center" style="font-size: 11px; margin-bottom: 6px;">CERTIFICATE BY EMPLOYER</div>
    <div style="margin-bottom: 8px;">
      Certified that the above declaration and nomination has been signed/thumb impressed before Shri/Smt/Kum
      <span style="border-bottom: 1px solid #000; font-weight: bold; padding: 0 4px;">${escapeHtml(form.witnessName || "")}</span>
      employed in my establishment after he/she has read the entry/entries have been read over to him/her by me and got confirmed by him/her.
    </div>
    <div style="display: flex; justify-content: space-between; items: flex-start;">
      <div style="width: 45%; display: flex; flex-direction: column; gap: 4px;">
        <div>Place: <span style="border-bottom: 1px solid #000; display: inline-block; width: 140px; text-align: center;">${escapeHtml(form.subPlace || "")}</span></div>
        <div>Date: <span style="border-bottom: 1px solid #000; display: inline-block; width: 140px; text-align: center;">${escapeHtml(form.empDate || "")}</span></div>
      </div>
      <div style="width: 50%; text-align: right;">
        <div style="text-align: center; display: inline-block; float: right;">
          <div style="height: 20px;"></div>
          <div style="border-top: 1px dotted #000; width: 180px;"></div>
          <div style="font-weight: bold; font-size: 10px; margin-top: 2px;">Signature of the employer</div>
        </div>
        <div style="clear: both; text-align: left; margin-top: 10px;">
          <div style="font-size: 10px; font-weight: bold;">Name &amp; Address of the Establishment</div>
          <div>${escapeHtml(form.estName || "")}</div>
          <div style="white-space: pre-wrap;">${escapeHtml(form.estAddress || "")}</div>
        </div>
      </div>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; font-size: 9px; color: #555; margin-top: 12px;">
    <span>Confidential</span><span>Page 2 of 2</span>
  </div>
</div>
<script>
  window.onload = function() { setTimeout(function() { window.print(); }, 400); };
</script>
</body>
</html>
`;
};

