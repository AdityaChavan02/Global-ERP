import { useEffect, useMemo, useState } from "react";

import { Link, useLocation, useNavigate } from "react-router-dom";
import { FileText, Eye, Download, ArrowLeft, Plus, Copy, Check, ExternalLink, Calculator, DollarSign, Edit3, Coins } from "lucide-react";
// Use dynamic imports for sonner.toast to avoid type resolution issues in some environments
import OnboardingFormModal, { FormState, StoredOnboardingForm, OnboardingSubmission } from "./OnboardingFormModal";
import ZstdDocumentLink from './ZstdDocumentLink';
import { notify } from "./ui/notify";
import logo from "../../imports/image-1.png";
import esicLogo from "../../imports/image-17.jpg";
import sharedLogo from "../../imports/image-16.png";
import {
  getAllOnboardingSubmissions,
  getAllESISubmissions,
  getAllEPFSubmissions,
  getAllNominationSubmissions,
  submitOnboardingFormToBackend,
  updateESIStatus,
  updateEPFStatus,
  updateNominationStatus
} from "../services/formSubmissionApi";
import { generatePdfFromHtml } from '../utils/pdfGenerator';
import { uploadFileToR2 } from '../utils/r2Storage';
import { getEmployeesPaged, approveOnboardingForm, getOfferLetters, updateEmployee, getEmployeeByEmpNo, createOfferLetter, updateOfferLetterStatus, sendOfferLetterEmail, OfferLetterData, generatePayslip as apiGeneratePayslip, generateBulkPayslips, getPayslipsByMonth, PayslipData } from "../services/adminApi";
import { getAllAssetAssignments, getAllVendorAssetRecords } from "../services/assetApi";
import { getCandidateAllSubmissions } from "../services/formSubmissionApi";
import VendorAssetProfile from "./VendorAssetProfile";
import OfferLetterForm from "./OfferLetterForm";
import AuditLogsViewer from "./AuditLogsViewer";
import PMGFinancialTracker from "./PMGFinancialTracker";
import OfferLetterOutput from "./OfferLetterOutput";
import RelievingForm from "./RelievingForm";
import RelievingOutput from "./RelievingOutput";
import { calculateCTCBreakdown } from "../utils/ctcCalculator";
import { calculatePayslip, formatPayMonth, getDefaultWorkingDays } from "../utils/payslipCalculator";

const buildPayslipHtml = (data: {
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
    <img class="logo" src="${logo}" alt="COMPANY Logo">
    <div class="company-info">
      <div class="company-name">[Company Name] PRIVATE LIMITED</div>
      <div class="company-address">[registered office address]</div>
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
            <td style="text-align: right;">—</td>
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
            <td style="text-align: right;">—</td>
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
            <td style="text-align: right;">—</td>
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


interface AssetRow {
  assetName: string;
  assetId: string;
  dateAssigned: string;
  dateExpires: string;
  warrantyDate?: string | null;
  description: string;
  assetType?: string | null;
  serialNumber?: string | null;
  modelName?: string | null;
  condition?: string | null;
  notes?: string | null;
  software?: Record<string, { selected: boolean; productKey?: string; expiryDate?: string }> | null;
}

interface AssetAssignment {
  id: string;
  submittedAt: string;
  employeeId: string;
  employeeName: string;
  employeeEmail?: string | null;
  status?: string;
  assignedAt?: string;
  assets: AssetRow[];
}

interface VendorAssetRow {
  assetType: string;
  assetName: string;
  modelName?: string | null;
  serialNumber?: string | null;
  assetId: string;
  dateAssigned: string;
  dateExpires?: string | null;
  warrantyDate?: string | null;
  maintenanceDate?: string | null;
  description?: string | null;
}
interface VendorAssetRecord {
  id: string;
  submittedAt: string;
  vendorName: string;
  vendorPhone?: string | null;
  vendorAddress?: string | null;
  status: string;
  assets: VendorAssetRow[];
}

interface EmployeeAssetTableRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeEmail?: string | null;
  status: string;
  assignedAt?: string;
  submittedAt: string;
  assetName: string;
  assetId: string;
  assetType?: string | null;
  serialNumber?: string | null;
  modelName?: string | null;
  dateAssigned?: string;
  dateExpires?: string | null;
  warrantyDate?: string | null;
  condition?: string | null;
  description?: string | null;
  notes?: string | null;
}

interface VendorAssetTableRow {
  id: string;
  recordId: string;
  vendorName: string;
  vendorPhone?: string | null;
  vendorAddress?: string | null;
  status: string;
  submittedAt: string;
  assetType: string;
  assetName: string;
  modelName?: string | null;
  serialNumber?: string | null;
  assetId: string;
  dateAssigned?: string;
  dateExpires?: string | null;
  warrantyDate?: string | null;
  maintenanceDate?: string | null;
  description?: string | null;
}

interface MasterRecord {
  id: string;
  candidateId?: string;
  savedAt: string;
  ctcPA?: string;
  ctcBreakdown?: any;
  form: StoredOnboardingForm;
}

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

const toFormState = (stored: StoredOnboardingForm): FormState => ({
  ...stored,
  photo: null,
  photoDataUrl: stored.photoDataUrl ?? null,
});

const formatDate = (value?: string) => value ?? "";

const formatDisplayDate = (value?: string | null) => {
  if (!value) return "—";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB");
};

const getWarrantyDate = (row: { warrantyDate?: string | null; dateExpires?: string | null }) =>
  formatDisplayDate(row.warrantyDate || row.dateExpires || null);

const buildEmployeeFormHtml = (form: StoredOnboardingForm) => {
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
<title>COMPANY Design Pvt Ltd – Employee Information Form</title>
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
      <div class="logo-area">
        <img src="${logo}" alt="COMPANY logo"/>
      </div>
      <div class="company-center">
        <div class="company-name">[Company Name]</div>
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
        <td class="label-cell" style="font-style:italic;">Personal Email ID –</td>
        <td><input type="email" value="${escapeAttr(form.presentEmail || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Personal Email ID –</td>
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
          <span style="font-weight: bold; text-transform: uppercase;">${escapeHtml(form.prevEPF || "—")}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td class="c-num">8*</td>
      <td colspan="2">
        <div class="yn-row-cell">
          <span>Whether earlier a member of Employees' Pension Scheme, 1995</span>
          <span style="font-weight: bold; text-transform: uppercase;">${escapeHtml(form.prevEPS || "—")}</span>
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
          <span style="font-weight: bold; text-transform: uppercase;">${escapeHtml(form.intlWorker || "—")}</span>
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
      KYC status in UAN database: <strong>${escapeHtml(form.kycStatus === "notUploaded" ? "Have not been uploaded" : form.kycStatus === "uploadedNotApproved" ? "Have been uploaded but not approved" : form.kycStatus === "uploadedApproved" ? "Have been uploaded and approved" : "—")}</strong>
    </div>
    <div class="sub-head">C) In case the person was earlier a member of EPF Scheme, 1952 and EPS, 1995:</div>
    <div style="font-size: 10px; margin-left: 10px;">
      Transfer status: <strong>${escapeHtml(form.transferStatus === "approved" ? "Approved with DSC and transfer generated" : form.transferStatus === "physical" ? "Establishment DSC not registered, physical claim needed" : "—")}</strong>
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

void buildESIFormHtml;
void buildEPFFormHtml;
void buildNominationFormHtml;


export default function AdminDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"onboarding" | "master" | "assets" | "offer_letters" | "audit_logs" | "billing-collection" | "payslip">("onboarding");
  const [onboarding, setOnboarding] = useState<OnboardingSubmission[]>([]);
  const [masterData, setMasterData] = useState<MasterRecord[]>([]);
  const [masterDeptFilter, setMasterDeptFilter] = useState("All Departments");
  const [masterSearch, setMasterSearch] = useState("");
  const [masterPage, setMasterPage] = useState(0);
  const [masterLimit] = useState(20);
  const [masterTotal, setMasterTotal] = useState<number | null>(null);
  const [masterLoading, setMasterLoading] = useState(false);
  // prevent TS unused variable errors after removing the right-side pagination
  void masterTotal;
  void masterLoading;
  const [onboardingCandidateSearch, setOnboardingCandidateSearch] = useState("");
  const [onboardingPage, setOnboardingPage] = useState(0);
  const [onboardingLimit] = useState(20);
  const [onboardingTotal, setOnboardingTotal] = useState<number | null>(null);
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [assets, setAssets] = useState<AssetAssignment[]>([]);
  const [vendorAssets, setVendorAssets] = useState<VendorAssetRecord[]>([]);
  const [offerLetterFormOpen, setOfferLetterFormOpen] = useState(false);
  const [offerLetterData, setOfferLetterData] = useState<any | null>(null);
  const [offerLettersList, setOfferLettersList] = useState<OfferLetterData[]>([]);

  // CTC PA & Breakdown Modal State
  const [ctcModalRecord, setCtcModalRecord] = useState<MasterRecord | null>(null);
  const [ctcInput, setCtcInput] = useState<string>("");
  const [ctcSaving, setCtcSaving] = useState<boolean>(false);

  const handleOpenCtcModal = (record: MasterRecord) => {
    setCtcModalRecord(record);
    const existingCtc = record.ctcPA || (record.form as any)?.ctcPA || (record.form as any)?.ctc || "";
    setCtcInput(existingCtc);
  };

  const handleSaveCtc = async () => {
    if (!ctcModalRecord) return;
    try {
      setCtcSaving(true);
      const ctcVal = ctcInput.trim();
      const numCtc = Number(ctcVal);
      const breakdown = calculateCTCBreakdown(isNaN(numCtc) ? 0 : numCtc);

      await updateEmployee(ctcModalRecord.id, {
        ctcPA: ctcVal,
        ctcBreakdown: breakdown as any,
      });

      setMasterData((prev) =>
        prev.map((item) =>
          item.id === ctcModalRecord.id
            ? { ...item, ctcPA: ctcVal, ctcBreakdown: breakdown, form: { ...item.form, ctcPA: ctcVal, ctcBreakdown: breakdown } }
            : item
        )
      );

      setCtcModalRecord(null);
      notify.success("CTC PA & Salary Breakdown updated successfully!");
    } catch (e: any) {
      console.error("Failed to update CTC PA:", e);
      notify.error(e.message || "Failed to update CTC PA");
    } finally {
      setCtcSaving(false);
    }
  };

  const handleGeneratePayslipForRecord = (record: MasterRecord) => {
    const ctcVal = Number(record.ctcPA || (record.form as any)?.ctcPA || 0);
    const breakdown = record.ctcBreakdown || calculateCTCBreakdown(ctcVal);
    const m = breakdown.monthlyBreakdown || {};

    const now = new Date();
    const currentMonthYear = now.toLocaleString("default", { month: "long", year: "numeric" });

    const payslipData = {
      employeeCode: record.id,
      employeeName: record.form.name || "Employee",
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "—"),
      designation: record.form.designation || "N/A",
      workingDays: 26,
      lopDays: 0,
      bankName: (record.form as any)?.bankName || "HDFC Bank",
      bankAccount: (record.form as any)?.accountNumber || "—",
      uan: (record.form as any)?.uanNo || "—",
      pan: (record.form as any)?.panNo || "—",
      payMonth: currentMonthYear,
      earnings: [
        { name: "Basic Salary", amount: m.basicSalary || ((breakdown.basicSalary || 0) / 12), ytd: (m.basicSalary || (breakdown.basicSalary || 0)) },
        { name: "House Rent Allowance (HRA)", amount: m.hra || ((breakdown.hra || 0) / 12), ytd: (m.hra || (breakdown.hra || 0)) },
        { name: "Conveyance Allowance", amount: m.conveyanceAllowance || ((breakdown.conveyanceAllowance || 0) / 12), ytd: (m.conveyanceAllowance || (breakdown.conveyanceAllowance || 0)) },
        { name: "Medical Allowance", amount: m.medicalAllowance || ((breakdown.medicalAllowance || 0) / 12), ytd: (m.medicalAllowance || (breakdown.medicalAllowance || 0)) },
        { name: "Special / Flexi Allowance", amount: m.flexiAllowance || ((breakdown.flexiAllowance || 0) / 12), ytd: (m.flexiAllowance || (breakdown.flexiAllowance || 0)) },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: m.pf || ((breakdown.pf || 0) / 12), ytd: (m.pf || (breakdown.pf || 0)) },
        { name: "Professional Tax (PT)", amount: m.pt || ((breakdown.pt || 0) / 12), ytd: (m.pt || (breakdown.pt || 0)) },
        { name: "ESI Contribution", amount: m.esi || ((breakdown.esi || 0) / 12), ytd: (m.esi || (breakdown.esi || 0)) },
        { name: "TDS / Income Tax", amount: m.tds || ((breakdown.tds || 0) / 12), ytd: (m.tds || (breakdown.tds || 0)) },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: m.pfEmployer || ((breakdown.pfEmployer || 0) / 12), ytd: (m.pfEmployer || (breakdown.pfEmployer || 0)) },
        { name: "Employer ESI Contribution", amount: m.esiEmployer || ((breakdown.esiEmployer || 0) / 12), ytd: (m.esiEmployer || (breakdown.esiEmployer || 0)) },
      ],
    };

    openPrintableWindow(buildPayslipHtml(payslipData));
  };

  // ─── New Payslip Generation State ───
  const now = new Date();
  const [payslipMonth, setPayslipMonth] = useState(now.getMonth() + 1); // 1-12
  const [payslipYear, setPayslipYear] = useState(now.getFullYear());
  const [payslipTotalDays, setPayslipTotalDays] = useState(getDefaultWorkingDays());
  const [payslipLopMap, setPayslipLopMap] = useState<Record<string, number>>({}); // empNo -> lopDays
  const [payslipHistory, setPayslipHistory] = useState<PayslipData[]>([]);
  const [payslipHistoryLoading, setPayslipHistoryLoading] = useState(false);
  const [payslipGenerating, setPayslipGenerating] = useState<string | null>(null); // empNo being generated, or "bulk"
  const [payslipShowHistory, setPayslipShowHistory] = useState(false);

  // Load payslip history for the selected month/year
  const loadPayslipHistory = async (month: number, year: number) => {
    setPayslipHistoryLoading(true);
    try {
      const res = await getPayslipsByMonth(month, year);
      if (res.success) {
        setPayslipHistory(res.data);
        // Pre-fill LOP days from existing payslips
        const lopMap: Record<string, number> = {};
        res.data.forEach((p: PayslipData) => { lopMap[p.empNo] = p.lopDays; });
        setPayslipLopMap(prev => ({ ...prev, ...lopMap }));
      }
    } catch (e) {
      console.error("Failed to load payslip history:", e);
    } finally {
      setPayslipHistoryLoading(false);
    }
  };

  // Get employees who have CTC set
  const payslipEligibleEmployees = useMemo(() => {
    return masterData.filter(r => {
      const ctc = Number(r.ctcPA || 0);
      return ctc > 0;
    });
  }, [masterData]);

  // Generate payslip for a single employee
  const handleGeneratePayslipNew = async (record: MasterRecord) => {
    const ctcVal = Number(record.ctcPA || 0);
    if (ctcVal <= 0) {
      notify.error("CTC not set for this employee. Please set CTC first.");
      return;
    }

    const lopDays = payslipLopMap[record.id] || 0;
    const result = calculatePayslip(
      ctcVal,
      payslipTotalDays,
      lopDays,
      {
        empNo: record.id,
        employeeName: record.form.name || "Employee",
        designation: record.form.designation || "N/A",
        department: record.form.department || "N/A",
      },
      payslipMonth,
      payslipYear
    );

    // Open print preview
    const payslipData = {
      employeeCode: result.empNo,
      employeeName: result.employeeName,
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "—"),
      designation: result.designation,
      workingDays: result.totalDays,
      lopDays: result.lopDays,
      bankName: (record.form as any)?.bankName || "—",
      bankAccount: (record.form as any)?.accountNumber || "—",
      uan: (record.form as any)?.uanNo || "—",
      pan: (record.form as any)?.panNo || "—",
      payMonth: formatPayMonth(result.payMonth, result.payYear),
      earnings: [
        { name: "Basic Salary", amount: result.basicSalary, ytd: result.fullMonthly.basicSalary * payslipMonth },
        { name: "House Rent Allowance (HRA)", amount: result.hra, ytd: result.fullMonthly.hra * payslipMonth },
        { name: "Conveyance Allowance", amount: result.conveyance, ytd: result.fullMonthly.conveyance * payslipMonth },
        { name: "Medical Allowance", amount: result.medicalAllowance, ytd: result.fullMonthly.medicalAllowance * payslipMonth },
        { name: "Special / Flexi Allowance", amount: result.flexiAllowance, ytd: result.fullMonthly.flexiAllowance * payslipMonth },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: result.epf, ytd: result.fullMonthly.epf * payslipMonth },
        { name: "Professional Tax (PT)", amount: result.pt, ytd: result.fullMonthly.pt * payslipMonth },
        { name: "ESI Contribution", amount: result.esi, ytd: result.fullMonthly.esi * payslipMonth },
        { name: "TDS / Income Tax", amount: result.tds, ytd: result.fullMonthly.tds * payslipMonth },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: result.employerEpf, ytd: result.fullMonthly.employerEpf * payslipMonth },
        { name: "Employer ESI Contribution", amount: result.employerEsi, ytd: result.fullMonthly.employerEsi * payslipMonth },
      ],
    };
    openPrintableWindow(buildPayslipHtml(payslipData));

    // Save to backend
    setPayslipGenerating(record.id);
    try {
      await apiGeneratePayslip(result);
      notify.success(`Payslip generated for ${result.employeeName} — ${formatPayMonth(payslipMonth, payslipYear)}`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Failed to save payslip:", e);
      notify.error(e.message || "Payslip printed but failed to save to database");
    } finally {
      setPayslipGenerating(null);
    }
  };

  // Bulk generate payslips for all eligible employees
  const handleBulkGeneratePayslips = async () => {
    if (payslipEligibleEmployees.length === 0) {
      notify.error("No employees with CTC set. Please add CTC in Master Employee Data first.");
      return;
    }

    setPayslipGenerating("bulk");
    try {
      const payslips = payslipEligibleEmployees.map(record => {
        const ctcVal = Number(record.ctcPA || 0);
        const lopDays = payslipLopMap[record.id] || 0;
        return calculatePayslip(
          ctcVal,
          payslipTotalDays,
          lopDays,
          {
            empNo: record.id,
            employeeName: record.form.name || "Employee",
            designation: record.form.designation || "N/A",
            department: record.form.department || "N/A",
          },
          payslipMonth,
          payslipYear
        );
      });

      const res = await generateBulkPayslips(payslips);
      notify.success(`Generated ${res.generated} payslips for ${formatPayMonth(payslipMonth, payslipYear)}${res.failed > 0 ? ` (${res.failed} failed)` : ""}`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Bulk payslip generation failed:", e);
      notify.error(e.message || "Failed to generate bulk payslips");
    } finally {
      setPayslipGenerating(null);
    }
  };

  // View a saved payslip from history
  const handleViewSavedPayslip = (p: PayslipData) => {
    const payslipData = {
      employeeCode: p.empNo,
      employeeName: p.employeeName,
      dateOfJoining: "—",
      designation: p.designation || "N/A",
      workingDays: p.totalDays,
      lopDays: p.lopDays,
      bankName: "—",
      bankAccount: "—",
      uan: "—",
      pan: "—",
      payMonth: formatPayMonth(p.payMonth, p.payYear),
      earnings: [
        { name: "Basic Salary", amount: p.basicSalary, ytd: 0 },
        { name: "House Rent Allowance (HRA)", amount: p.hra, ytd: 0 },
        { name: "Conveyance Allowance", amount: p.conveyance, ytd: 0 },
        { name: "Medical Allowance", amount: p.medicalAllowance, ytd: 0 },
        { name: "Special / Flexi Allowance", amount: p.flexiAllowance, ytd: 0 },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: p.epf, ytd: 0 },
        { name: "Professional Tax (PT)", amount: p.pt, ytd: 0 },
        { name: "ESI Contribution", amount: p.esi, ytd: 0 },
        { name: "TDS / Income Tax", amount: p.tds, ytd: 0 },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: p.employerEpf, ytd: 0 },
        { name: "Employer ESI Contribution", amount: p.employerEsi, ytd: 0 },
      ],
    };
    openPrintableWindow(buildPayslipHtml(payslipData));
  };
  const [offerLettersLoading, setOfferLettersLoading] = useState(false);
  const [relievingFormOpen, setRelievingFormOpen] = useState(false);
  const [relievingData, setRelievingData] = useState<any | null>(null);

  const [itAssetPage, setItAssetPage] = useState(0);
  const [itAssetLimit] = useState(20);
  const [itAssetTotal, setItAssetTotal] = useState<number | null>(null);
  const [itAssetLoading, setItAssetLoading] = useState(false);
  const [vendorAssetPage, setVendorAssetPage] = useState(0);
  const [vendorAssetLimit] = useState(20);
  const [vendorAssetTotal, setVendorAssetTotal] = useState<number | null>(null);
  const [vendorAssetLoading, setVendorAssetLoading] = useState(false);
  const [assetView, setAssetView] = useState<"it" | "vendor">("it");
  const [itAssetSearch, setItAssetSearch] = useState("");
  const [vendorAssetSearch, setVendorAssetSearch] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [activeSubmission, setActiveSubmission] = useState<OnboardingSubmission | null>(null);
  const [formsModalRecord, setFormsModalRecord] = useState<MasterRecord | null>(null);
  const [formsModalSubmissions, setFormsModalSubmissions] = useState<any | null>(null);
  const [formsModalLoading, setFormsModalLoading] = useState(false);
  const [zipDownloadLoading, setZipDownloadLoading] = useState(false);

  // Link Generator State
  const [candidates, setCandidates] = useState<{ id: string; name: string; email: string; department: string; createdAt: string }[]>([]);
  const [esiForms, setEsiForms] = useState<any[]>([]);
  const [epfForms, setEpfForms] = useState<any[]>([]);
  const [nomForms, setNomForms] = useState<any[]>([]);

  const [newCandName, setNewCandName] = useState("");
  const [newCandEmail, setNewCandEmail] = useState("");
  const [newCandDept, setNewCandDept] = useState("");
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [generatedLinks, setGeneratedLinks] = useState<{
    portal: string;
    onboarding: string;
    esi: string;
    epf: string;
    nomination: string;
  } | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const loadData = async () => {
    try {
      const [esiRes, epfRes, nomRes] = await Promise.all([
        getAllESISubmissions(),
        getAllEPFSubmissions(),
        getAllNominationSubmissions(),
      ]);

      // Load paged data separately
      await Promise.all([
        fetchOnboardingPage(0, onboardingLimit, onboardingCandidateSearch),
        fetchMasterPage(0, masterLimit, masterSearch),
        fetchItAssetsPage(0, itAssetLimit, itAssetSearch),
        fetchVendorAssetsPage(0, vendorAssetLimit, vendorAssetSearch),
      ]);

      if (esiRes.success) setEsiForms(esiRes.data);
      if (epfRes.success) setEpfForms(epfRes.data);
      if (nomRes.success) setNomForms(nomRes.data);
    } catch (err) {
      console.error("Failed to load data:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Fetch onboarding page (server-side paginated)
  const fetchOnboardingPage = async (page: number, limit: number, search?: string) => {
    setOnboardingLoading(true);
    try {
      const offset = page * limit;
      const res = await getAllOnboardingSubmissions({ search: search?.trim() || undefined, limit, offset });
      if (res && res.success) {
        setOnboarding(res.data.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          status: s.status === "Approved" ? "Saved" : "Pending",
          submittedAt: s.submittedAt,
          form: s.formData || {},
        })));

        setCandidates(res.data.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          createdAt: s.submittedAt,
        })));

        setOnboardingTotal(typeof res.total === "number" ? res.total : null);
      }
    } catch (e) {
      console.error("Failed to fetch onboarding page:", e);
    } finally {
      setOnboardingLoading(false);
    }
  };

  const fetchMasterPage = async (page: number, limit: number, search?: string) => {
    setMasterLoading(true);
    try {
      const offset = page * limit;
      const res: any = await getEmployeesPaged({ search: search?.trim() || undefined, limit, offset });
      if (res && res.success) {
        setMasterData(res.data.map((m: any) => ({
          id: m.EMPNO,
          candidateId: m.candidateId || undefined,
          savedAt: m.created_at || m.updated_at,
          ctcPA: m.ctcPA || m.formData?.ctcPA || m.formData?.annualCTC || "",
          ctcBreakdown: m.ctcBreakdown || m.formData?.ctcBreakdown || null,
          form: {
            ...m,
            employeeNumber: m.EMPNO,
            ctcPA: m.ctcPA || m.formData?.ctcPA || m.formData?.annualCTC || "",
            ctcBreakdown: m.ctcBreakdown || m.formData?.ctcBreakdown || null,
          }
        })));
        setMasterTotal(typeof res.total === 'number' ? res.total : null);
      }
    } catch (e) {
      console.error('Failed to fetch master page:', e);
    } finally {
      setMasterLoading(false);
    }
  };

  const fetchItAssetsPage = async (page: number, limit: number, search?: string) => {
    setItAssetLoading(true);
    try {
      const offset = page * limit;
      const res: any = await getAllAssetAssignments({ search: search?.trim() || undefined, limit, offset });
      if (res && res.success) {
        setAssets(res.data.map((a: any) => ({ id: a.id, submittedAt: a.submittedAt, employeeId: a.employeeId, employeeName: a.employeeName, assets: a.assets || [], status: a.status })));
        setItAssetTotal(typeof res.total === 'number' ? res.total : null);
      }
    } catch (e) {
      console.error('Failed to fetch IT assets page:', e);
    } finally {
      setItAssetLoading(false);
    }
  };

  const fetchVendorAssetsPage = async (page: number, limit: number, search?: string) => {
    setVendorAssetLoading(true);
    try {
      const offset = page * limit;
      const res: any = await getAllVendorAssetRecords({ search: search?.trim() || undefined, limit, offset });
      if (res && res.success) {
        setVendorAssets(res.data.map((r: any) => ({ id: r.id, submittedAt: r.submittedAt, vendorName: r.vendorName, vendorPhone: r.vendorPhone, vendorAddress: r.vendorAddress, status: r.status, assets: r.assets || [] })));
        setVendorAssetTotal(typeof res.total === 'number' ? res.total : null);
      }
    } catch (e) {
      console.error('Failed to fetch vendor assets page:', e);
    } finally {
      setVendorAssetLoading(false);
    }
  };

  // Debounce search -> fetch
  useEffect(() => {
    setOnboardingPage(0);
    const t = setTimeout(() => {
      fetchOnboardingPage(0, onboardingLimit, onboardingCandidateSearch);
    }, 300);
    return () => clearTimeout(t);
  }, [onboardingCandidateSearch, onboardingLimit]);

  // Master search debounce
  useEffect(() => {
    setMasterPage(0);
    const t = setTimeout(() => {
      fetchMasterPage(0, masterLimit, masterSearch);
    }, 300);
    return () => clearTimeout(t);
  }, [masterSearch, masterLimit]);

  useEffect(() => {
    fetchMasterPage(masterPage, masterLimit, masterSearch);
  }, [masterPage]);

  // IT asset search debounce
  useEffect(() => {
    setItAssetPage(0);
    const t = setTimeout(() => {
      fetchItAssetsPage(0, itAssetLimit, itAssetSearch);
    }, 300);
    return () => clearTimeout(t);
  }, [itAssetSearch, itAssetLimit]);

  useEffect(() => {
    fetchItAssetsPage(itAssetPage, itAssetLimit, itAssetSearch);
  }, [itAssetPage]);

  // Vendor asset search debounce
  useEffect(() => {
    setVendorAssetPage(0);
    const t = setTimeout(() => {
      fetchVendorAssetsPage(0, vendorAssetLimit, vendorAssetSearch);
    }, 300);
    return () => clearTimeout(t);
  }, [vendorAssetSearch, vendorAssetLimit]);

  useEffect(() => {
    fetchVendorAssetsPage(vendorAssetPage, vendorAssetLimit, vendorAssetSearch);
  }, [vendorAssetPage]);

  useEffect(() => {
    if (tab === "offer_letters") {
      fetchOfferLetters();
    }
  }, [tab]);

  const fetchOfferLetters = async () => {
    setOfferLettersLoading(true);
    try {
      const response = await getOfferLetters();
      if (response.success) {
        setOfferLettersList(response.data);
      }
    } catch (error) {
      console.error("Failed to fetch offer letters:", error);
    } finally {
      setOfferLettersLoading(false);
    }
  };

  const handleSendOfferLetterEmail = async (letter: OfferLetterData) => {
    // We need to wait for the user to generate PDF or capture it.
    // For now, we will simply alert them to click the PDF generation action.
    alert("Please preview the offer letter and click 'Send Email' from there to attach the generated PDF.");
  };

  // Page change
  useEffect(() => {
    fetchOnboardingPage(onboardingPage, onboardingLimit, onboardingCandidateSearch);
  }, [onboardingPage]);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get("tab") === "assets") {
      setTab("assets");
    }
  }, [location.search]);

  const employeeAssetRows = useMemo<EmployeeAssetTableRow[]>(() => {
    return assets.flatMap((assignment) => {
      const assignmentAssets = assignment.assets?.length ? assignment.assets : [];

      if (assignmentAssets.length === 0) {
        return [
          {
            id: `${assignment.id}-empty`,
            employeeId: assignment.employeeId,
            employeeName: assignment.employeeName,
            employeeEmail: null,
            status: assignment.status,
            assignedAt: undefined,
            submittedAt: assignment.submittedAt,
            assetName: "—",
            assetId: "—",
            assetType: null,
            serialNumber: null,
            modelName: null,
            dateAssigned: undefined,
            dateExpires: null,
            warrantyDate: null,
            condition: null,
            description: null,
            notes: null,
          },
        ];
      }

      return assignmentAssets.map((asset, index) => ({
        id: `${assignment.id}-${asset.assetId || index}`,
        employeeId: assignment.employeeId,
        employeeName: assignment.employeeName,
        employeeEmail: assignment.employeeEmail,
        status: assignment.status,
        assignedAt: assignment.assignedAt,
        submittedAt: assignment.submittedAt,
        assetName: asset.assetName,
        assetId: asset.assetId,
        assetType: asset.assetType,
        serialNumber: asset.serialNumber,
        modelName: asset.modelName,
        dateAssigned: asset.dateAssigned,
        dateExpires: asset.dateExpires,
        warrantyDate: asset.warrantyDate,
        condition: asset.condition,
        description: asset.description,
        notes: asset.notes,
      }));
    });
  }, [assets]);

  const filteredEmployeeAssetRows = useMemo(() => {
    const search = itAssetSearch.trim().toLowerCase();
    if (!search) return employeeAssetRows;

    return employeeAssetRows.filter((row) => row.employeeId.toLowerCase().includes(search));
  }, [employeeAssetRows, itAssetSearch]);

  const vendorAssetRows = useMemo<VendorAssetTableRow[]>(() => {
    return vendorAssets.flatMap((record) => {
      const recordAssets = record.assets?.length ? record.assets : [];

      if (recordAssets.length === 0) {
        return [
          {
            id: `${record.id}-empty`,
            recordId: record.id,
            vendorName: record.vendorName,
            vendorPhone: record.vendorPhone,
            vendorAddress: record.vendorAddress,
            status: record.status,
            submittedAt: record.submittedAt,
            assetType: "—",
            assetName: "—",
            modelName: null,
            serialNumber: null,
            assetId: "—",
            dateAssigned: undefined,
            dateExpires: null,
            warrantyDate: null,
            maintenanceDate: null,
            description: null,
          },
        ];
      }

      return recordAssets.map((asset, index) => ({
        id: `${record.id}-${asset.assetId || index}`,
        recordId: record.id,
        vendorName: record.vendorName,
        vendorPhone: record.vendorPhone,
        vendorAddress: record.vendorAddress,
        status: record.status,
        submittedAt: record.submittedAt,
        assetType: asset.assetType,
        assetName: asset.assetName,
        modelName: asset.modelName,
        serialNumber: asset.serialNumber,
        assetId: asset.assetId,
        dateAssigned: asset.dateAssigned,
        dateExpires: asset.dateExpires,
        warrantyDate: asset.warrantyDate,
        maintenanceDate: asset.maintenanceDate,
        description: asset.description,
      }));
    });
  }, [vendorAssets]);

  const filteredVendorAssetRows = useMemo(() => {
    const search = vendorAssetSearch.trim().toLowerCase();
    if (!search) return vendorAssetRows;

    return vendorAssetRows.filter((row) =>
      [row.assetName, row.assetType, row.serialNumber, row.modelName].some((value) => (value || "").toLowerCase().includes(search))
    );
  }, [vendorAssetRows, vendorAssetSearch]);

  const masterDepartments = [
    "All Departments",
    "HR/ADMIN",
    "ARCHITECTURE",
    "STRUCTURAL",
    "MECHANICAL",
    "ELECTRICAL",
    "PLUMBING",
    "PROCUREMENT",
    "EXPORT"
  ];

  const filteredMasterData = useMemo(
    () => {
      const search = masterSearch.trim().toLowerCase();

      return masterData.filter((record) => {
        const departmentMatch =
          masterDeptFilter === "All Departments" || (record.form.department || "").trim() === masterDeptFilter;

        if (!departmentMatch) return false;
        if (!search) return true;

        const employeeNumber = (record.form.employeeNumber || "").toLowerCase();
        const employeeName = (record.form.name || "").toLowerCase();

        return employeeNumber.includes(search) || employeeName.includes(search);
      });
    },
    [masterData, masterDeptFilter, masterSearch]
  );

  const handleGenerateLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandName.trim() || !newCandEmail.trim()) return;

    const candId = "cand_" + Date.now();

    try {
      await submitOnboardingFormToBackend(candId, {
        name: newCandName,
        presentEmail: newCandEmail,
        department: newCandDept || "HR/ADMIN"
      });
      await loadData();
    } catch (err) {
      notify.error("Failed to create candidate in backend.");
      return;
    }

    const origin = window.location.origin;
    setGeneratedLinks({
      portal: `${origin}/candidate-portal?candidateId=${candId}`,
      onboarding: `${origin}/candidate-portal?candidateId=${candId}`,
      esi: `${origin}/esi-form?candidateId=${candId}`,
      epf: `${origin}/epf-form?candidateId=${candId}`,
      nomination: `${origin}/nomination-form?candidateId=${candId}`,
    });

    // Keep email and name for sending email - don't clear them
    // Only clear on successful email send
    // setNewCandName("");
    // setNewCandEmail("");
    // setNewCandDept("");
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLinkKey(key);
    setTimeout(() => setCopiedLinkKey(null), 2000);
  };

  const sendCandidateLinksEmail = async () => {
    if (!generatedLinks || !newCandEmail || !newCandName) {
      notify.error("Please generate links first and ensure candidate email is filled");
      return;
    }

    setEmailSending(true);
    try {
      const response = await fetch("/api/mail/admin/send-candidate-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          email: newCandEmail,
          candidateName: newCandName,
          department: newCandDept || "HR/ADMIN",
          links: generatedLinks,
        }),
      });

      if (response.ok) {
        setEmailSent(true);
        setTimeout(() => {
          setEmailSent(false);
          setGeneratedLinks(null);
          // Clear fields after successful send
          setNewCandName("");
          setNewCandEmail("");
          setNewCandDept("");
        }, 3000);
      } else {
        const error = await response.json();
        notify.error(`Failed to send email: ${error.message}`);
      }
    } catch (error) {
      console.error("Error sending email:", error);
      notify.error("Error sending email. Please check your backend connection.");
    } finally {
      setEmailSending(false);
    }
  };

  const candidateRows = useMemo(() => {
    return candidates.map((cand) => {
      const submission = onboarding.find((s) => s.id === cand.id);

      const esiForm = esiForms.find((e) => e.candidateId === cand.id);
      const epfForm = epfForms.find((e) => e.candidateId === cand.id);
      const nomForm = nomForms.find((e) => e.candidateId === cand.id);

      const isSubmitted = submission && Object.keys(submission.form || {}).length > 5;

      return {
        id: cand.id,
        name: cand.name,
        email: cand.email,
        department: cand.department,
        createdAt: cand.createdAt,
        submission: isSubmitted ? submission : undefined,
        esiForm,
        epfForm,
        nomForm,
        hasEsi: !!esiForm,
        hasEpf: !!epfForm,
        hasNomination: !!nomForm,
      };
    });
  }, [candidates, onboarding, esiForms, epfForms, nomForms]);

  // Server-side search handles filtering; use returned candidateRows directly
  const filteredCandidateRows = useMemo(() => candidateRows, [candidateRows]);

  const pendingCount = useMemo(() => onboarding.filter((o) => o.status === "Pending").length, [onboarding]);
  const savedCount = useMemo(() => onboarding.filter((o) => o.status === "Saved").length, [onboarding]);

  const openReview = (submission: OnboardingSubmission) => {
    setActiveSubmission(submission);
    setReviewOpen(true);
  };

  const saveSubmission = async (storedForm: StoredOnboardingForm) => {
    if (!activeSubmission) return;
    try {
      const empNo = storedForm.employeeNumber || `EMP-${Date.now()}`;
      await submitOnboardingFormToBackend(activeSubmission.id, storedForm);
      await approveOnboardingForm(activeSubmission.id, empNo);
      await loadData();
      setReviewOpen(false);
      // Auto-generate and store the Onboarding PDF in the background
      try {
        const html = buildEmployeeFormHtml(storedForm);
        const pdfFile = await generatePdfFromHtml(html, 'onboarding-form.pdf');
        const { downloadURL } = await uploadFileToR2(pdfFile, 'pdfs');
        const emp = await getEmployeeByEmpNo(empNo);
        const docs = (emp as any).documents || {};
        await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL } });
        await loadData();
        notify.success('Onboarding PDF generated and saved.');
      } catch (pdfErr) {
        console.error('Auto PDF generation failed:', pdfErr);
        // Non-fatal: don't block the user
      }
    } catch (e: any) {
      notify.error("Failed to save to master: " + e.message);
    }
  };

  const resolveEmpNoAsync = async (row: any) => {
    // 1. Check if the employee number is present in the onboarding form data
    if (row.submission?.form?.employeeNumber) return row.submission.form.employeeNumber;
    
    const candId = row.id;
    const emailKey = (row.email || row.submission?.form?.presentEmail || row.submission?.form?.permanentEmail || (row.submission?.form as any)?.email || "").trim().toLowerCase();
    
    // 2. Search local masterData by candidateId or email
    let masterMatch = masterData.find((m: any) => {
      const mEmailKey = (m.form?.presentEmail || m.form?.permanentEmail || m.form?.email || "").trim().toLowerCase();
      return (m.candidateId && m.candidateId === candId) || (emailKey && mEmailKey === emailKey);
    });
    if (masterMatch?.id) return masterMatch.id;
    
    // 3. Fallback: search backend
    try {
      // First try searching by candidateId directly (now supported by getEmployees backend search)
      if (candId) {
        const res: any = await getEmployeesPaged({ search: candId, limit: 10 });
        if (res && res.success && res.data.length > 0) {
          // Double check the candidateId in case of partial string match
          const exactMatch = res.data.find((e: any) => e.candidateId === candId);
          if (exactMatch) return exactMatch.EMPNO;
          return res.data[0].EMPNO;
        }
      }
      
      // Next try searching by candidate's email
      if (emailKey) {
        const res: any = await getEmployeesPaged({ search: emailKey, limit: 10 });
        if (res && res.success && res.data.length > 0) {
          return res.data[0].EMPNO;
        }
      }
      
      // Finally try searching by candidate's name
      const searchName = row.name || row.candName;
      if (searchName) {
        const res: any = await getEmployeesPaged({ search: searchName, limit: 10 });
        if (res && res.success && res.data.length > 0) {
          return res.data[0].EMPNO;
        }
      }
    } catch(e) {
      console.error('[resolveEmpNoAsync] Failed to resolve employee number via search:', e);
    }
    return null;
  };

  const handleGeneratePdf = async (row: any) => {
    const form = row.submission!.form;
    notify.info("Generating and saving Onboarding PDF...");
    try {
      const empNo = await resolveEmpNoAsync(row);
      if (!empNo) {
        notify.error("Cannot generate PDF: employee not yet approved.");
        return false;
      }
      const html = buildEmployeeFormHtml(form);
      const file = await generatePdfFromHtml(html, 'onboarding-form.pdf');

      // Upload compressed copy to R2 storage
      const { downloadURL } = await uploadFileToR2(file, 'pdfs');

      // Save URL to employee record
      const emp = await getEmployeeByEmpNo(empNo);
      const docs = (emp as any).documents || {};
      await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL } });

      await loadData();
      notify.success("Onboarding PDF saved successfully.");
    } catch (e: any) {
      notify.error("Failed to generate and save PDF.");
      console.error('[handleGeneratePdf]', e);
    }
    return true;
  };

  const resolveCandidateForms = (record: MasterRecord) => {
    const emailKey = (record.form?.presentEmail || record.form?.permanentEmail || (record.form as any)?.email || "")
      .trim()
      .toLowerCase();
    const onboardingMatch = emailKey
      ? onboarding.find((o) => ((o as any).email ?? "").trim().toLowerCase() === emailKey)
      : undefined;
    const candId = onboardingMatch?.id ?? null;
    const esiForm = candId
      ? esiForms.find((e) => e.candidateId === candId)
      : emailKey
        ? esiForms.find((e) => (e.email ?? "").trim().toLowerCase() === emailKey)
        : null;
    const epfForm = candId
      ? epfForms.find((e) => e.candidateId === candId)
      : emailKey
        ? epfForms.find((e) => (e.email ?? "").trim().toLowerCase() === emailKey)
        : null;
    const nomForm = candId
      ? nomForms.find((e) => e.candidateId === candId)
      : emailKey
        ? nomForms.find((e) => (e.email ?? "").trim().toLowerCase() === emailKey)
        : null;
    return { candId, esiForm, epfForm, nomForm };
  };

  const handleDownloadAllForms = (record: MasterRecord) => {
    setFormsModalRecord(record);
    setFormsModalSubmissions(null);
    setFormsModalLoading(true);
    void (async () => {
      try {
        const candidateId = (record.candidateId || "").trim();
        if (!candidateId) {
          setFormsModalSubmissions(null);
          notify.error("Candidate id is missing for this employee.");
          return;
        }
        const res = await getCandidateAllSubmissions(candidateId);
        if (res?.success) {
          setFormsModalSubmissions(res.data);
        } else {
          setFormsModalSubmissions(null);
        }
      } catch (error) {
        console.error("Failed to load candidate submissions", error);
        setFormsModalSubmissions(null);
      } finally {
        setFormsModalLoading(false);
      }
    })();
  };

  // Download all generated PDFs for this employee as a single ZIP file
  const handleDownloadZip = async (record: MasterRecord) => {
    const docs = record.form.documents as any;
    if (!docs) { notify.error('No documents saved for this employee.'); return; }
    const entries: { url: string; name: string }[] = [];
    if (docs.onboardingPdfUrl) entries.push({ url: docs.onboardingPdfUrl, name: 'onboarding-form.pdf' });
    if (docs.esiPdfUrl)        entries.push({ url: docs.esiPdfUrl,        name: 'esi-form.pdf' });
    if (docs.epfPdfUrl)        entries.push({ url: docs.epfPdfUrl,        name: 'epf-form.pdf' });
    if (docs.nominationPdfUrl) entries.push({ url: docs.nominationPdfUrl, name: 'nomination-form.pdf' });
    if (entries.length === 0) { notify.error('No PDFs saved yet for this employee.'); return; }
    setZipDownloadLoading(true);
    try {
      const JSZip = (await import('jszip')).default;
      const { fetchAndDecompressZstd } = await import('../utils/zstdHelper');
      const zip = new JSZip();
      await Promise.all(entries.map(async ({ url, name }) => {
        const objectUrl = await fetchAndDecompressZstd(url, 'application/pdf');
        const res = await fetch(objectUrl);
        const buf = await res.arrayBuffer();
        URL.revokeObjectURL(objectUrl);
        zip.file(name, buf);
      }));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      const empName = (record.form.name || record.id || 'employee').replace(/[^a-z0-9_-]/gi, '_');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${empName}_forms.zip`;
      a.click();
      URL.revokeObjectURL(a.href);
      notify.success('ZIP downloaded successfully.');
    } catch (err) {
      console.error('ZIP download failed:', err);
      notify.error('Failed to download ZIP. Please try again.');
    } finally {
      setZipDownloadLoading(false);
    }
  };

  const formsModalData = formsModalRecord ? resolveCandidateForms(formsModalRecord) : null;

  const openPrintableWindow = (html: string) => {
    const win = window.open("", "_blank");
    if (!win) return false;
    win.document.write(html);
    win.document.close();
    return true;
  };

  const printFilledForm = (type: "onboarding" | "esi" | "epf" | "nomination") => {
    if (!formsModalRecord) return;

    let opened = false;
    if (type === "onboarding") {
      const onboardingForm = formsModalSubmissions?.onboarding?.formData;
      if (onboardingForm) opened = openPrintableWindow(buildEmployeeFormHtml(onboardingForm));
    } else if (type === "esi") {
      const formData = formsModalSubmissions?.esi?.formData || formsModalData?.esiForm?.formData;
      if (formData) opened = openPrintableWindow(buildESIFormHtml(formData));
    } else if (type === "epf") {
      const formData = formsModalSubmissions?.epf?.formData || formsModalData?.epfForm?.formData;
      if (formData) opened = openPrintableWindow(buildEPFFormHtml(formData));
    } else if (type === "nomination") {
      const formData = formsModalSubmissions?.nomination?.formData || formsModalData?.nomForm?.formData;
      if (formData) opened = openPrintableWindow(buildNominationFormHtml(formData));
    }

    if (!opened) {
      notify.error("Filled form data not found for this employee.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="shadow-sm" style={{ backgroundColor: "#010073" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link to="/chat" className="flex items-center gap-2 text-white hover:text-gray-200 transition-colors">
            <ArrowLeft size={20} />
            <span>Back to Dashboard</span>
          </Link>
          <div className="text-white font-semibold">Admin Dashboard</div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap gap-2 mb-6 items-center">
          {[
            { id: "onboarding", label: "Onboarding Pending" },
            { id: "master", label: "Master Emp Data" },
            { id: "assets", label: "Asset Management" },
            { id: "offer_letters", label: "Offer Letters" },
            { id: "audit_logs", label: "Audit Logs" },
            { id: "billing-collection", label: "Billing & Collection" },
            { id: "payslip", label: "Pay Slip Generation" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${tab === item.id ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-200 hover:border-[#010073]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "audit_logs" && (
          <AuditLogsViewer />
        )}

        {tab === "payslip" && (
          <div className="space-y-6">
            {/* ─── Header: Month/Year Selector + Actions ─── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Monthly Pay Slip Generation</h3>
                  <p className="text-xs text-gray-500">Select month, enter absent (LOP) days per employee, and generate payslips automatically from CTC.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setPayslipShowHistory(!payslipShowHistory); if (!payslipShowHistory) loadPayslipHistory(payslipMonth, payslipYear); }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${payslipShowHistory ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-200 hover:border-[#010073]"}`}
                  >
                    <Eye className="w-3.5 h-3.5 inline mr-1" /> {payslipShowHistory ? "Hide" : "View"} History
                  </button>
                </div>
              </div>

              {/* Controls Row */}
              <div className="flex flex-wrap items-end gap-4 bg-gray-50/70 rounded-xl p-4 border border-gray-100">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">Month</label>
                  <select
                    value={payslipMonth}
                    onChange={(e) => { setPayslipMonth(Number(e.target.value)); setPayslipLopMap({}); }}
                    className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-[#010073] focus:outline-none"
                  >
                    {Array.from({ length: 12 }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {new Date(2026, i, 1).toLocaleString("default", { month: "long" })}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">Year</label>
                  <select
                    value={payslipYear}
                    onChange={(e) => { setPayslipYear(Number(e.target.value)); setPayslipLopMap({}); }}
                    className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-[#010073] focus:outline-none"
                  >
                    {[2024, 2025, 2026, 2027, 2028].map(y => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">Working Days</label>
                  <input
                    type="number"
                    value={payslipTotalDays}
                    onChange={(e) => setPayslipTotalDays(Math.max(1, Number(e.target.value)))}
                    min={1}
                    max={31}
                    className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm font-semibold w-20 focus:ring-2 focus:ring-[#010073] focus:outline-none"
                  />
                </div>
                <div className="flex-grow" />
                <div className="flex items-center gap-3">
                  <div className="text-xs text-gray-500">
                    <span className="font-bold text-[#010073]">{payslipEligibleEmployees.length}</span> employees with CTC
                  </div>
                  <button
                    onClick={handleBulkGeneratePayslips}
                    disabled={payslipGenerating === "bulk" || payslipEligibleEmployees.length === 0}
                    className="px-4 py-2 bg-[#010073] hover:bg-blue-900 text-white text-xs font-bold rounded-lg shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {payslipGenerating === "bulk" ? (
                      <>⏳ Generating...</>
                    ) : (
                      <><Coins className="w-4 h-4" /> Generate All Payslips</>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* ─── Employee Payslip Table ─── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="px-4 py-3 text-left text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">EMPNO</th>
                      <th className="px-4 py-3 text-left text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">Employee Name</th>
                      <th className="px-4 py-3 text-left text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">Designation</th>
                      <th className="px-4 py-3 text-right text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">Annual CTC</th>
                      <th className="px-4 py-3 text-right text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">Monthly Gross</th>
                      <th className="px-4 py-3 text-center text-[11px] font-extrabold text-red-600 uppercase tracking-wider">LOP Days</th>
                      <th className="px-4 py-3 text-center text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">Paid Days</th>
                      <th className="px-4 py-3 text-right text-[11px] font-extrabold text-emerald-700 uppercase tracking-wider">Net Payable</th>
                      <th className="px-4 py-3 text-center text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {payslipEligibleEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-12 text-center text-gray-400">
                          <div className="flex flex-col items-center gap-2">
                            <DollarSign className="w-8 h-8 text-gray-300" />
                            <p className="font-semibold text-sm">No employees with CTC set</p>
                            <p className="text-xs">Go to <span className="text-[#010073] font-bold cursor-pointer" onClick={() => setTab("master" as typeof tab)}>Master Employee Data</span> → click "Add CTC" to set annual salary for employees first.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      payslipEligibleEmployees.map((record) => {
                        const ctcVal = Number(record.ctcPA || 0);
                        const lopDays = payslipLopMap[record.id] || 0;
                        const result = calculatePayslip(
                          ctcVal,
                          payslipTotalDays,
                          lopDays,
                          {
                            empNo: record.id,
                            employeeName: record.form.name || "Employee",
                            designation: record.form.designation || "N/A",
                            department: record.form.department || "N/A",
                          },
                          payslipMonth,
                          payslipYear
                        );
                        const existingPayslip = payslipHistory.find(p => p.empNo === record.id);
                        const hasLop = lopDays > 0;

                        return (
                          <tr key={record.id} className={`hover:bg-gray-50/50 transition-colors ${hasLop ? "bg-red-50/30" : ""}`}>
                            <td className="px-4 py-3 text-xs font-bold text-[#010073]">{record.id}</td>
                            <td className="px-4 py-3">
                              <div className="text-sm font-semibold text-gray-900">{record.form.name || "—"}</div>
                              <div className="text-[10px] text-gray-400">{record.form.department || ""}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-600">{record.form.designation || "—"}</td>
                            <td className="px-4 py-3 text-xs text-right font-semibold text-gray-800">
                              ₹{ctcVal.toLocaleString("en-IN")}
                            </td>
                            <td className="px-4 py-3 text-xs text-right font-semibold text-gray-700">
                              ₹{result.fullMonthly.grossEarnings.toLocaleString("en-IN")}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <input
                                type="number"
                                min={0}
                                max={payslipTotalDays}
                                value={lopDays}
                                onChange={(e) => {
                                  const val = Math.max(0, Math.min(payslipTotalDays, Number(e.target.value) || 0));
                                  setPayslipLopMap(prev => ({ ...prev, [record.id]: val }));
                                }}
                                className={`w-16 text-center text-xs font-bold border rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-[#010073] focus:outline-none ${hasLop ? "border-red-300 bg-red-50 text-red-700" : "border-gray-200 bg-white text-gray-700"}`}
                              />
                            </td>
                            <td className="px-4 py-3 text-center text-xs font-bold text-gray-700">
                              {result.paidDays}/{payslipTotalDays}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className={`text-sm font-bold ${hasLop ? "text-orange-600" : "text-emerald-700"}`}>
                                ₹{result.netPayable.toLocaleString("en-IN")}
                              </span>
                              {hasLop && (
                                <div className="text-[10px] text-red-500 font-medium">
                                  −₹{(result.fullMonthly.netPayable - result.netPayable).toLocaleString("en-IN")} deducted
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => handleGeneratePayslipNew(record)}
                                  disabled={payslipGenerating === record.id}
                                  className="px-2.5 py-1.5 bg-[#010073] text-white rounded-lg text-[11px] font-bold hover:bg-blue-900 transition-colors disabled:opacity-50 flex items-center gap-1"
                                  title="Generate & Print Payslip"
                                >
                                  <FileText className="w-3 h-3" />
                                  {payslipGenerating === record.id ? "..." : "Generate"}
                                </button>
                                {existingPayslip && (
                                  <span className="text-[10px] text-emerald-600 font-semibold" title={`Generated on ${new Date(existingPayslip.generatedAt || "").toLocaleDateString("en-GB")}`}>
                                    <Check className="w-3.5 h-3.5 inline" />
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ─── Payslip History Section ─── */}
            {payslipShowHistory && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-bold text-gray-900">
                    📋 Generated Payslips — {formatPayMonth(payslipMonth, payslipYear)}
                  </h4>
                  <button
                    onClick={() => loadPayslipHistory(payslipMonth, payslipYear)}
                    className="text-xs text-[#010073] font-semibold hover:underline"
                  >
                    Refresh
                  </button>
                </div>

                {payslipHistoryLoading ? (
                  <div className="text-center py-8 text-gray-400 text-sm">Loading...</div>
                ) : payslipHistory.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 text-sm">
                    No payslips generated for {formatPayMonth(payslipMonth, payslipYear)} yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-gray-200 text-gray-500">
                          <th className="px-3 py-2 text-left font-bold">EMPNO</th>
                          <th className="px-3 py-2 text-left font-bold">Name</th>
                          <th className="px-3 py-2 text-center font-bold">LOP</th>
                          <th className="px-3 py-2 text-right font-bold">Gross</th>
                          <th className="px-3 py-2 text-right font-bold">Deductions</th>
                          <th className="px-3 py-2 text-right font-bold">Net Payable</th>
                          <th className="px-3 py-2 text-center font-bold">Generated</th>
                          <th className="px-3 py-2 text-center font-bold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {payslipHistory.map((p) => (
                          <tr key={p.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-bold text-[#010073]">{p.empNo}</td>
                            <td className="px-3 py-2 font-semibold text-gray-800">{p.employeeName}</td>
                            <td className="px-3 py-2 text-center">
                              {p.lopDays > 0 ? (
                                <span className="text-red-600 font-bold">{p.lopDays}</span>
                              ) : (
                                <span className="text-gray-400">0</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">₹{Math.round(p.grossEarnings).toLocaleString("en-IN")}</td>
                            <td className="px-3 py-2 text-right font-semibold text-red-600">₹{Math.round(p.totalDeductions).toLocaleString("en-IN")}</td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-700">₹{Math.round(p.netPayable).toLocaleString("en-IN")}</td>
                            <td className="px-3 py-2 text-center text-gray-400">
                              {p.generatedAt ? new Date(p.generatedAt).toLocaleDateString("en-GB") : "—"}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                onClick={() => handleViewSavedPayslip(p)}
                                className="px-2 py-1 bg-blue-50 text-[#010073] rounded text-[10px] font-bold hover:bg-blue-100 transition-colors"
                              >
                                <Eye className="w-3 h-3 inline mr-0.5" /> View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "billing-collection" && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
            <PMGFinancialTracker />
          </div>
        )}

        {tab === "offer_letters" && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-xl font-semibold" style={{ color: "#010073" }}>Generated Offer Letters</h2>
              <button
                onClick={() => setOfferLetterFormOpen(true)}
                className="px-4 py-2 bg-[#010073] text-white text-sm font-medium rounded-lg shadow hover:bg-blue-900 transition-colors"
              >
                + Create Offer Letter
              </button>
            </div>
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-gray-600">
                  <thead className="bg-gray-50 border-b border-gray-100 text-gray-700">
                    <tr>
                      <th className="px-6 py-4 font-semibold">Candidate Name</th>
                      <th className="px-6 py-4 font-semibold">Email</th>
                      <th className="px-6 py-4 font-semibold">Department</th>
                      <th className="px-6 py-4 font-semibold">Designation</th>
                      <th className="px-6 py-4 font-semibold">CTC</th>
                      <th className="px-6 py-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {offerLettersLoading ? (
                      <tr><td colSpan={6} className="px-6 py-4 text-center">Loading...</td></tr>
                    ) : offerLettersList.length === 0 ? (
                      <tr><td colSpan={6} className="px-6 py-4 text-center">No offer letters found.</td></tr>
                    ) : (
                      offerLettersList.map((letter) => (
                        <tr key={letter.id} className="hover:bg-gray-50/50 transition-colors">
                          <td className="px-6 py-4 font-medium text-gray-900">{letter.candidate_name}</td>
                          <td className="px-6 py-4">{letter.candidate_email}</td>
                          <td className="px-6 py-4">{letter.department}</td>
                          <td className="px-6 py-4">{letter.designation}</td>
                          <td className="px-6 py-4">{letter.annual_ctc}</td>
                          <td className="px-6 py-4">
                            {letter.sent_status ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Sent</span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">Pending</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "assets" && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm w-fit">
                <button
                  onClick={() => setAssetView("it")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${assetView === "it" ? "bg-[#010073] text-white" : "text-gray-700 hover:bg-gray-50"}`}
                >
                  IT Assets
                </button>
                <button
                  onClick={() => setAssetView("vendor")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${assetView === "vendor" ? "bg-[#010073] text-white" : "text-gray-700 hover:bg-gray-50"}`}
                >
                  Vendor Assets
                </button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="w-full sm:w-72">
                  <label className="block text-xs font-semibold text-gray-500 mb-1">
                    {assetView === "it" ? "Search by Employee No." : "Search by Asset"}
                  </label>
                  <input
                    type="text"
                    value={assetView === "it" ? itAssetSearch : vendorAssetSearch}
                    onChange={(e) => (assetView === "it" ? setItAssetSearch(e.target.value) : setVendorAssetSearch(e.target.value))}
                    placeholder={assetView === "it" ? "Enter employee no." : "Enter asset name or serial"}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  />
                </div>
                <button
                  onClick={() => navigate("/asset-management")}
                  className="px-4 py-2 bg-[#010073] text-white text-sm font-medium rounded-lg shadow hover:bg-blue-900 transition-colors"
                >
                  + Add Asset Record
                </button>
              </div>
              <div className="px-4 py-3 flex items-center justify-between bg-white">
                <div className="text-xs text-gray-600">
                  {assetView === 'it' ? (
                    itAssetLoading ? 'Loading...' : (
                      <>
                        Showing {(itAssetPage * itAssetLimit) + 1} - {Math.min((itAssetPage + 1) * itAssetLimit, itAssetTotal ?? 0)} of {itAssetTotal ?? '-'}
                      </>
                    )
                  ) : (
                    vendorAssetLoading ? 'Loading...' : (
                      <>
                        Showing {(vendorAssetPage * vendorAssetLimit) + 1} - {Math.min((vendorAssetPage + 1) * vendorAssetLimit, vendorAssetTotal ?? 0)} of {vendorAssetTotal ?? '-'}
                      </>
                    )
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (assetView === 'it') setItAssetPage(Math.max(0, itAssetPage - 1));
                      else setVendorAssetPage(Math.max(0, vendorAssetPage - 1));
                    }}
                    disabled={assetView === 'it' ? itAssetPage === 0 : vendorAssetPage === 0}
                    className="px-3 py-1 rounded-lg border text-sm bg-white disabled:opacity-50"
                  >Prev</button>
                  <button
                    onClick={() => {
                      if (assetView === 'it') setItAssetPage(itAssetPage + 1);
                      else setVendorAssetPage(vendorAssetPage + 1);
                    }}
                    disabled={assetView === 'it' ? (itAssetTotal !== null && (itAssetPage + 1) * itAssetLimit >= (itAssetTotal ?? 0)) : (vendorAssetTotal !== null && (vendorAssetPage + 1) * vendorAssetLimit >= (vendorAssetTotal ?? 0))}
                    className="px-3 py-1 rounded-lg border text-sm bg-white disabled:opacity-50"
                  >Next</button>
                </div>
              </div>
              {/* Removed duplicate right-side pagination (master) per user request */}
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-4 py-4 border-b border-gray-100 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#010073]">
                    {assetView === "it" ? "IT Asset Assigned Details" : "Vendor / Appliance Details"}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    {assetView === "it"
                      ? "Employee-linked asset assignments, software, warranty, and notes."
                      : "Vendor-linked asset records, serial numbers, warranty, and maintenance."}
                  </p>
                </div>
                <span className="text-xs font-medium px-3 py-1 rounded-full bg-gray-100 text-gray-700">
                  {assetView === "it" ? `${filteredEmployeeAssetRows.length} records` : `${filteredVendorAssetRows.length} records`}
                </span>
              </div>
              <div className="overflow-x-auto">
                {assetView === "it" ? (
                  <table className="w-full text-sm">
                    <thead style={{ backgroundColor: "#010073" }}>
                      <tr>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee No.</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee Name</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Asset Name</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Serial / Model</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Warranty Date</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredEmployeeAssetRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">No IT asset assignments yet</td>
                        </tr>
                      ) : (
                        filteredEmployeeAssetRows.map((row) => (
                          <tr key={row.id} className="hover:bg-gray-50 align-top">
                            <td className="px-4 py-3 text-gray-700">{row.employeeId}</td>
                            <td className="px-4 py-3 text-gray-900 font-medium">
                              <Link to={`/asset-profile/${row.employeeId}`} className="hover:text-[#010073] hover:underline">
                                {row.employeeName}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-gray-700">{row.assetName}</td>
                            <td className="px-4 py-3 text-gray-700">{row.serialNumber || "—"}</td>
                            <td className="px-4 py-3 text-gray-700">{getWarrantyDate(row)}</td>
                            <td className="px-4 py-3 text-gray-700">{row.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-sm">
                    <thead style={{ backgroundColor: "#010073" }}>
                      <tr>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Vendor</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Appliance Name</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Serial / Model</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Warranty Date</th>
                        <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredVendorAssetRows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-500">No vendor appliance records yet</td>
                        </tr>
                      ) : (
                        filteredVendorAssetRows.map((row) => (
                          <tr key={row.id} className="hover:bg-gray-50 align-top">
                            <td className="px-4 py-3 text-gray-900 font-medium">
                              <Link to={`/vendor-profile/${row.recordId}`} className="hover:text-[#010073] hover:underline">
                                {row.vendorName}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-gray-700">{row.assetName}</td>
                            <td className="px-4 py-3 text-gray-700">{row.serialNumber || row.modelName || "—"}</td>
                            <td className="px-4 py-3 text-gray-700">{getWarrantyDate(row)}</td>
                            <td className="px-4 py-3 text-gray-700">{row.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "onboarding" && (
          <>
            {/* ── LINK GENERATOR SECTION ── */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 mb-6">
              <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#010073]" style={{ fontFamily: "Montserrat, sans-serif" }}>
                    Candidate Onboarding Link Generator
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Generate secure form links for candidate onboarding. Candidates can submit forms one by one.
                  </p>
                </div>
              </div>

              <form onSubmit={handleGenerateLinks} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Candidate Full Name</label>
                  <input
                    type="text"
                    required
                    value={newCandName}
                    onChange={(e) => setNewCandName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Candidate Email Address</label>
                  <input
                    type="email"
                    required
                    value={newCandEmail}
                    onChange={(e) => setNewCandEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Department</label>
                  <select
                    value={newCandDept}
                    onChange={(e) => setNewCandDept(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  >
                    <option value="HR/ADMIN">HR/ADMIN</option>
                    <option value="ARCHITECTURE">ARCHITECTURE</option>
                    <option value="STRUCTURAL">STRUCTURAL</option>
                    <option value="MECHANICAL">MECHANICAL</option>
                    <option value="ELECTRICAL">ELECTRICAL</option>
                    <option value="PLUMBING">PLUMBING</option>
                    <option value="PROCUREMENT">PROCUREMENT</option>
                    <option value="EXPORT">EXPORT</option>
                  </select>
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2 bg-[#010073] hover:bg-[#000055] text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Generate Package
                  </button>
                </div>
              </form>

              {/* Display Generated Links */}
              {generatedLinks && (
                <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      🎉 Onboarding Package Generated!
                    </h3>
                    <button
                      onClick={() => setGeneratedLinks(null)}
                      className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      Clear Links
                    </button>
                  </div>

                  {/* Send Email Button - Prominent */}
                  <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-400 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex-1">
                      <div className="text-xs font-bold text-green-800 uppercase tracking-wide">
                        ✉️ Send to Candidate Email
                      </div>
                      <p className="text-xs text-green-700 mt-1">
                        Send all links to {newCandEmail} with a professional HTML email containing all forms
                      </p>
                    </div>
                    <button
                      onClick={sendCandidateLinksEmail}
                      disabled={emailSending}
                      className="px-6 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-bold rounded-lg text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {emailSending ? (
                        <>
                          <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                          Sending...
                        </>
                      ) : emailSent ? (
                        <>
                          <Check className="w-4 h-4" />
                          Email Sent!
                        </>
                      ) : (
                        <>
                          <FileText className="w-4 h-4" />
                          Send Email
                        </>
                      )}
                    </button>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex-1">
                      <div className="text-xs font-bold text-blue-800 uppercase tracking-wide">
                        🌟 Consolidated Onboarding Portal (Recommended)
                      </div>
                      <p className="text-xs text-blue-600 mt-1">
                        Send this single link. The candidate can access and submit all 4 forms from this portal!
                      </p>
                      <div className="font-mono text-xs bg-white border border-blue-100 px-3 py-1.5 rounded-lg text-blue-900 break-all select-all mt-2 max-w-full">
                        {generatedLinks.portal}
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => copyToClipboard(generatedLinks.portal, "portal")}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        {copiedLinkKey === "portal" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedLinkKey === "portal" ? "Copied!" : "Copy"}
                      </button>
                      <a
                        href={generatedLinks.portal}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 border border-blue-300 text-blue-600 hover:bg-blue-50 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                      Or Send Individual Form Links:
                    </div>
                    {[
                      { key: "onb", label: "1. Onboarding Info Form", url: generatedLinks.onboarding },
                      { key: "esi", label: "2. ESI Form - 1", url: generatedLinks.esi },
                      { key: "epf", label: "3. EPF New Form No. 11", url: generatedLinks.epf },
                      { key: "nom", label: "4. Nomination Form (Form 2)", url: generatedLinks.nomination },
                    ].map((item) => (
                      <div key={item.key} className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-2.5 bg-white border border-gray-150 rounded-lg text-xs hover:border-gray-300 transition-all">
                        <span className="font-medium text-gray-700 shrink-0">{item.label}</span>
                        <div className="font-mono text-gray-500 break-all select-all flex-1 md:mx-4 bg-gray-50/50 px-2 py-0.5 rounded border border-gray-100 max-w-full">
                          {item.url}
                        </div>
                        <div className="flex gap-1.5 shrink-0 self-end md:self-auto">
                          <button
                            onClick={() => copyToClipboard(item.url, item.key)}
                            className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-all cursor-pointer"
                            title="Copy link"
                          >
                            {copiedLinkKey === item.key ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-all"
                            title="Open link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>



            <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <div className="w-full md:w-80">
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Search Candidate ID</label>
                  <input
                    type="text"
                    value={onboardingCandidateSearch}
                    onChange={(e) => setOnboardingCandidateSearch(e.target.value)}
                    placeholder="Search by candidate ID"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead style={{ backgroundColor: "#010073" }}>
                    <tr>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Candidate ID</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Candidate</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Department</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Onboarding Form</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">ESI Form 1</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">EPF Form 11</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Nomination (Form 2)</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Documents</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-150">
                    {filteredCandidateRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-sm text-gray-400">
                          {candidateRows.length === 0 ? "No active onboarding workflows found. Use the generator above to start!" : "No candidates match this ID."}
                        </td>
                      </tr>
                    ) : (
                      filteredCandidateRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3 text-xs text-gray-700 font-mono">{row.id}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900 text-sm">{row.name}</div>
                            <div className="text-xs text-gray-500 mt-0.5">{row.email}</div>
                          </td>

                          <td className="px-4 py-3 text-gray-600 text-xs font-medium">
                            {row.department}
                          </td>

                          <td className="px-4 py-3">
                            {row.submission ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.submission.status === "Saved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.submission.status === "Saved" ? "Saved to Master" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => openReview(row.submission!)}
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" /> Review
                                  </button>
                                  {row.submission.status === "Saved" && (
                                    <button
                                      onClick={() => handleGeneratePdf(row)}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <FileText className="w-3 h-3" /> PDF
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            {row.hasEsi ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.esiForm?.status === "Approved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.esiForm?.status === "Approved" ? "Checked" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/esi-form?candidateId=${row.id}&review=true`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    <Eye className="w-3 h-3" /> Review &amp; PDF
                                  </a>
                                  {row.esiForm?.status !== "Approved" && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          notify.info("Generating PDF and checking form...");
                                          await updateESIStatus(row.esiForm.id, "Approved");
                                          const empNo = await resolveEmpNoAsync(row);
                                          if (!empNo) {
                                            throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                          }
                                          const html = buildESIFormHtml(row.esiForm.formData);
                                          const file = await generatePdfFromHtml(html, 'esi-form.pdf');
                                          const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                                          const emp = await getEmployeeByEmpNo(empNo);
                                          const docs = emp.documents || {};
                                          await updateEmployee(empNo, { documents: { ...docs, esiPdfUrl: downloadURL }});
                                          await loadData();
                                          notify.success("ESI Form checked and PDF saved.");
                                        } catch (e: any) { 
                                          notify.error("Failed to check form: " + e.message); 
                                          console.error(e); 
                                        }
                                      }}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Mark Checked
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            {row.hasEpf ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.epfForm?.status === "Approved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.epfForm?.status === "Approved" ? "Checked" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/epf-form?candidateId=${row.id}&review=true`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    <Eye className="w-3 h-3" /> Review &amp; PDF
                                  </a>
                                  {row.epfForm?.status !== "Approved" && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          notify.info("Generating PDF and checking form...");
                                          await updateEPFStatus(row.epfForm.id, "Approved");
                                          const empNo = await resolveEmpNoAsync(row);
                                          if (!empNo) {
                                            throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                          }
                                          const html = buildEPFFormHtml(row.epfForm.formData);
                                          const file = await generatePdfFromHtml(html, 'epf-form.pdf');
                                          const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                                          const emp = await getEmployeeByEmpNo(empNo);
                                          const docs = emp.documents || {};
                                          await updateEmployee(empNo, { documents: { ...docs, epfPdfUrl: downloadURL }});
                                          await loadData();
                                          notify.success("EPF Form checked and PDF saved.");
                                        } catch (e: any) { 
                                          notify.error("Failed to check form: " + e.message); 
                                          console.error(e); 
                                        }
                                      }}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Mark Checked
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            {row.hasNomination ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.nomForm?.status === "Approved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.nomForm?.status === "Approved" ? "Checked" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/nomination-form?candidateId=${row.id}&review=true`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    <Eye className="w-3 h-3" /> Review &amp; PDF
                                  </a>
                                  {row.nomForm?.status !== "Approved" && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          notify.info("Generating PDF and checking form...");
                                          await updateNominationStatus(row.nomForm.id, "Approved");
                                          const empNo = await resolveEmpNoAsync(row);
                                          if (!empNo) {
                                            throw new Error("Employee record not found in Master Data. Please click 'Save to Master' on the Onboarding Form first.");
                                          }
                                          const html = buildNominationFormHtml(row.nomForm.formData);
                                          const file = await generatePdfFromHtml(html, 'nomination-form.pdf');
                                          const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                                          const emp = await getEmployeeByEmpNo(empNo);
                                          const docs = emp.documents || {};
                                          await updateEmployee(empNo, { documents: { ...docs, nominationPdfUrl: downloadURL }});
                                          await loadData();
                                          notify.success("Nomination Form checked and PDF saved.");
                                        } catch (e: any) { 
                                          notify.error("Failed to check form: " + e.message); 
                                          console.error(e); 
                                        }
                                      }}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Mark Checked
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            {row.submission?.form?.documents ? (
                              <div className="flex flex-col gap-1.5">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max bg-green-50 text-green-700 border-green-200">
                                  Uploaded
                                </span>
                                <div className="flex flex-col gap-1 mt-1">
                                  {row.submission.form.documents.aadharUrl && (
                                    <ZstdDocumentLink url={row.submission.form.documents.aadharUrl} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                      <ExternalLink className="w-3 h-3" /> Aadhar
                                    </ZstdDocumentLink>
                                  )}
                                  {row.submission.form.documents.panUrl && (
                                    <ZstdDocumentLink url={row.submission.form.documents.panUrl} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                      <ExternalLink className="w-3 h-3" /> PAN
                                    </ZstdDocumentLink>
                                  )}
                                  {row.submission.form.documents.cancelledCheckUrl && (
                                    <ZstdDocumentLink url={row.submission.form.documents.cancelledCheckUrl} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                      <ExternalLink className="w-3 h-3" /> Cancelled Check
                                    </ZstdDocumentLink>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-3 flex items-center justify-between bg-white">
                <div className="text-xs text-gray-600">
                  {onboardingLoading ? (
                    "Loading..."
                  ) : (
                    <>
                      Showing {(onboardingPage * onboardingLimit) + 1} - {Math.min((onboardingPage + 1) * onboardingLimit, onboardingTotal ?? 0)} of {onboardingTotal ?? "-"}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setOnboardingPage(Math.max(0, onboardingPage - 1))}
                    disabled={onboardingPage === 0}
                    className="px-3 py-1 rounded-lg border text-sm bg-white disabled:opacity-50"
                  >Prev</button>
                  <button
                    onClick={() => setOnboardingPage(onboardingPage + 1)}
                    disabled={onboardingTotal !== null && (onboardingPage + 1) * onboardingLimit >= (onboardingTotal ?? 0)}
                    className="px-3 py-1 rounded-lg border text-sm bg-white disabled:opacity-50"
                  >Next</button>
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "master" && (
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-start">
              <div className="w-full md:w-80">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Search</label>
                <input
                  type="text"
                  value={masterSearch}
                  onChange={(e) => setMasterSearch(e.target.value)}
                  placeholder="Search by employee no. or name"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                />
              </div>

              <div className="w-full md:w-72 md:ml-3">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Department</label>
                <select
                  value={masterDeptFilter}
                  onChange={(e) => setMasterDeptFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                >
                  {masterDepartments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead style={{ backgroundColor: "#010073" }}>
                    <tr>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee No.</th>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee Name</th>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Designation</th>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Department</th>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">CTC (P.A.)</th>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Saved</th>
                      <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Documents</th>
                      <th className="px-4 py-3 text-center text-white uppercase tracking-wider text-xs">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredMasterData.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-sm text-gray-500">
                          {masterData.length === 0 ? "No employees saved yet" : "No employees found for this department"}
                        </td>
                      </tr>
                    ) : (
                      filteredMasterData.map((record) => (
                        <tr key={record.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-gray-700">{record.form.employeeNumber || "—"}</td>
                          <td className="px-4 py-3 text-gray-900 font-medium">
                            <Link
                              to={`/employee/${record.id}`}
                              className="hover:text-[#010073] hover:underline"
                            >
                              {record.form.name || "N/A"}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-gray-700">{record.form.designation || "—"}</td>
                          <td className="px-4 py-3 text-gray-700">{record.form.department || "—"}</td>
                          <td className="px-4 py-3 text-gray-700 font-medium">
                            {record.ctcPA ? (
                              <div className="flex items-center gap-1.5">
                                <div>
                                  <span className="font-semibold text-emerald-700 text-xs">
                                    ₹{Number(record.ctcPA).toLocaleString('en-IN')}
                                  </span>
                                  <span className="block text-[10px] text-gray-400">
                                    ₹{Math.round(Number(record.ctcPA) / 12).toLocaleString('en-IN')}/mo
                                  </span>
                                </div>
                                <button
                                  onClick={() => handleOpenCtcModal(record)}
                                  className="p-1 text-gray-400 hover:text-[#010073] hover:bg-gray-100 rounded transition-colors"
                                  title="Edit CTC / Breakdown"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => handleOpenCtcModal(record)}
                                className="px-2 py-1 bg-blue-50 text-[#010073] border border-blue-200 rounded text-xs hover:bg-blue-100 transition-colors font-medium flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> Add CTC
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 text-gray-700">{new Date(record.savedAt).toLocaleDateString("en-GB")}</td>
                          <td className="px-4 py-3">
                            {record.form.documents ? (
                              <div className="flex flex-col gap-1">
                                {record.form.documents.aadharUrl && (
                                  <ZstdDocumentLink url={record.form.documents.aadharUrl} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                    <ExternalLink className="w-3 h-3" /> Aadhar
                                  </ZstdDocumentLink>
                                )}
                                {record.form.documents.panUrl && (
                                  <ZstdDocumentLink url={record.form.documents.panUrl} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                    <ExternalLink className="w-3 h-3" /> PAN
                                  </ZstdDocumentLink>
                                )}
                                {record.form.documents.cancelledCheckUrl && (
                                  <ZstdDocumentLink url={record.form.documents.cancelledCheckUrl} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                    <ExternalLink className="w-3 h-3" /> Cancelled Check
                                  </ZstdDocumentLink>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleGeneratePayslipForRecord(record)}
                                className="p-2 rounded-lg hover:bg-blue-50 text-[#010073] transition-colors"
                                title="Generate Monthly Payslip"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDownloadAllForms(record)}
                                className="p-2 rounded-lg hover:bg-green-50 text-green-600 transition-colors"
                                title="Open All Forms (PDF)"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}


      </div>

      {formsModalRecord && formsModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl border border-gray-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <div className="text-sm font-bold text-gray-900">Employee PDF Forms</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {formsModalRecord.form.name || formsModalRecord.id} &mdash; {formsModalRecord.id}
                </div>
              </div>
              <button
                onClick={() => setFormsModalRecord(null)}
                className="text-gray-400 hover:text-gray-700 text-xl leading-none font-bold"
                aria-label="Close"
              >
                &times;
              </button>
            </div>

            {/* PDF List */}
            <div className="px-5 py-4 space-y-2">
              <p className="text-[11px] text-gray-400 mb-3">Click a form to open it (decompressed) in a new tab.</p>

              {/* Onboarding */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-gray-100 bg-gray-50">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-gray-800">Onboarding Information Form</div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{formsModalRecord.form.documents?.onboardingPdfUrl ? 'PDF saved' : 'Not generated yet'}</div>
                </div>
                {formsModalRecord.form.documents?.onboardingPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.onboardingPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors">
                    <ExternalLink className="w-3 h-3" /> Open
                  </ZstdDocumentLink>
                ) : (
                  <button
                    onClick={async () => {
                      try {
                        notify.info("Generating and saving Onboarding PDF...");
                        const html = buildEmployeeFormHtml(formsModalRecord.form);
                        const file = await generatePdfFromHtml(html, 'onboarding-form.pdf');
                        const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                        const empNo = formsModalRecord.id;
                        const emp = await getEmployeeByEmpNo(empNo);
                        const docs = emp.documents || {};
                        await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL }});
                        await loadData();
                        setFormsModalRecord(prev => {
                          if (!prev) return null;
                          return {
                            ...prev,
                            form: { ...prev.form, documents: { ...(prev.form.documents || {}), onboardingPdfUrl: downloadURL } }
                          };
                        });
                        notify.success("Onboarding PDF generated successfully!");
                      } catch (err: any) {
                        notify.error("Failed to generate PDF: " + err.message);
                      }
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                )}
              </div>

              {/* ESI */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-gray-100 bg-gray-50">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-gray-800">ESIC Form 1</div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{formsModalRecord.form.documents?.esiPdfUrl ? 'PDF saved' : 'Not generated yet — mark ESI as Checked first'}</div>
                </div>
                {formsModalRecord.form.documents?.esiPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.esiPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors">
                    <ExternalLink className="w-3 h-3" /> Open
                  </ZstdDocumentLink>
                ) : formsModalSubmissions?.esi ? (
                  <button
                    onClick={async () => {
                      try {
                        notify.info("Generating and saving ESI PDF...");
                        const html = buildESIFormHtml(formsModalSubmissions.esi.formData);
                        const file = await generatePdfFromHtml(html, 'esi-form.pdf');
                        const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                        const empNo = formsModalRecord.id;
                        const emp = await getEmployeeByEmpNo(empNo);
                        const docs = emp.documents || {};
                        await updateEmployee(empNo, { documents: { ...docs, esiPdfUrl: downloadURL }});
                        await loadData();
                        setFormsModalRecord(prev => {
                          if (!prev) return null;
                          return {
                            ...prev,
                            form: { ...prev.form, documents: { ...(prev.form.documents || {}), esiPdfUrl: downloadURL } }
                          };
                        });
                        notify.success("ESI PDF generated successfully!");
                      } catch (err: any) {
                        notify.error("Failed to generate PDF: " + err.message);
                      }
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-md bg-gray-200 text-gray-400 text-[11px] font-semibold cursor-not-allowed">Not Ready</span>
                )}
              </div>

              {/* EPF */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-gray-100 bg-gray-50">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-gray-800">EPF Form No. 11</div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{formsModalRecord.form.documents?.epfPdfUrl ? 'PDF saved' : 'Not generated yet — mark EPF as Checked first'}</div>
                </div>
                {formsModalRecord.form.documents?.epfPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.epfPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors">
                    <ExternalLink className="w-3 h-3" /> Open
                  </ZstdDocumentLink>
                ) : formsModalSubmissions?.epf ? (
                  <button
                    onClick={async () => {
                      try {
                        notify.info("Generating and saving EPF PDF...");
                        const html = buildEPFFormHtml(formsModalSubmissions.epf.formData);
                        const file = await generatePdfFromHtml(html, 'epf-form.pdf');
                        const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                        const empNo = formsModalRecord.id;
                        const emp = await getEmployeeByEmpNo(empNo);
                        const docs = emp.documents || {};
                        await updateEmployee(empNo, { documents: { ...docs, epfPdfUrl: downloadURL }});
                        await loadData();
                        setFormsModalRecord(prev => {
                          if (!prev) return null;
                          return {
                            ...prev,
                            form: { ...prev.form, documents: { ...(prev.form.documents || {}), epfPdfUrl: downloadURL } }
                          };
                        });
                        notify.success("EPF PDF generated successfully!");
                      } catch (err: any) {
                        notify.error("Failed to generate PDF: " + err.message);
                      }
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-md bg-gray-200 text-gray-400 text-[11px] font-semibold cursor-not-allowed">Not Ready</span>
                )}
              </div>

              {/* Nomination */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-gray-100 bg-gray-50">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-gray-800">Nomination & Declaration (Form 2)</div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{formsModalRecord.form.documents?.nominationPdfUrl ? 'PDF saved' : 'Not generated yet — mark Nomination as Checked first'}</div>
                </div>
                {formsModalRecord.form.documents?.nominationPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.nominationPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors">
                    <ExternalLink className="w-3 h-3" /> Open
                  </ZstdDocumentLink>
                ) : formsModalSubmissions?.nomination ? (
                  <button
                    onClick={async () => {
                      try {
                        notify.info("Generating and saving Nomination PDF...");
                        const html = buildNominationFormHtml(formsModalSubmissions.nomination.formData);
                        const file = await generatePdfFromHtml(html, 'nomination-form.pdf');
                        const { downloadURL } = await uploadFileToR2(file, 'pdfs');
                        const empNo = formsModalRecord.id;
                        const emp = await getEmployeeByEmpNo(empNo);
                        const docs = emp.documents || {};
                        await updateEmployee(empNo, { documents: { ...docs, nominationPdfUrl: downloadURL }});
                        await loadData();
                        setFormsModalRecord(prev => {
                          if (!prev) return null;
                          return {
                            ...prev,
                            form: { ...prev.form, documents: { ...(prev.form.documents || {}), nominationPdfUrl: downloadURL } }
                          };
                        });
                        notify.success("Nomination PDF generated successfully!");
                      } catch (err: any) {
                        notify.error("Failed to generate PDF: " + err.message);
                      }
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-md bg-gray-200 text-gray-400 text-[11px] font-semibold cursor-not-allowed">Not Ready</span>
                )}
              </div>
            </div>

            {/* Footer — Download ZIP */}
            <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
              <span className="text-[11px] text-gray-400">Downloads all generated PDFs as a ZIP file.</span>
              <button
                onClick={() => handleDownloadZip(formsModalRecord)}
                disabled={zipDownloadLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white text-xs font-bold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {zipDownloadLoading ? 'Preparing ZIP…' : 'Download All as ZIP'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewOpen && activeSubmission && (
        <OnboardingFormModal
          open={reviewOpen}
          onClose={() => {
            setReviewOpen(false);
            setActiveSubmission(null);
            loadData();
          }}
          initialData={toFormState(activeSubmission.form)}
          onSubmit={saveSubmission}
          submitLabel="Save to Master"
          successTitle="Saved to Master Data"
          successDescription="Employee details have been updated and stored in Master Employee Data."
          showEmployeeNumber={true}
        />
      )}

      {offerLetterFormOpen && (
        <OfferLetterForm
          onClose={() => setOfferLetterFormOpen(false)}
          onSubmit={async (data) => {
            // First hit backend to create a database entry
            try {
              const res = await createOfferLetter({
                candidate_name: data.name,
                candidate_email: data.email,
                department: data.department,
                designation: data.designation,
                annual_ctc: data.employmentType === "fulltime" ? String(data.ctc) : String(data.monthlyGrossFee),
                joining_date: data.doj,
              });
              if (res.success) {
                // Pass the db id along with data to Output (isFromDb enables Send Email button)
                setOfferLetterData({ ...data, id: res.data.id, isFromDb: true });
                setOfferLetterFormOpen(false);
                fetchOfferLetters();
              } else {
                console.error("Failed to create offer letter");
              }
            } catch (error) {
              console.error("Error creating offer letter:", error);
            }
          }}
        />
      )}

      {offerLetterData && (
        <OfferLetterOutput
          data={offerLetterData}
          onClose={() => setOfferLetterData(null)}
        />
      )}

      {/* ─── CTC PA & SALARY BREAKDOWN MODAL ─── */}
      {ctcModalRecord && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-[#010073] text-white">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">CTC PA & Salary Breakdown</h3>
              </div>
              <button
                onClick={() => setCtcModalRecord(null)}
                className="text-gray-300 hover:text-white p-1 rounded-lg hover:bg-white/10"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-sm">
              {/* Employee Info Banner */}
              <div className="bg-blue-50/70 border border-blue-100 rounded-lg p-3 flex items-center justify-between">
                <div>
                  <div className="font-bold text-gray-900">{ctcModalRecord.form.name || "Employee"}</div>
                  <div className="text-xs text-gray-600">
                    EMPNO: <span className="font-semibold text-[#010073]">{ctcModalRecord.id}</span> | {ctcModalRecord.form.designation || "N/A"} ({ctcModalRecord.form.department || "Admin"})
                  </div>
                </div>
                <button
                  onClick={() => handleGeneratePayslipForRecord(ctcModalRecord)}
                  className="px-3 py-1.5 bg-[#010073] text-white rounded-lg text-xs font-semibold hover:bg-blue-900 transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5" /> Preview Monthly Payslip
                </button>
              </div>

              {/* Input Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Annual CTC PA (in ₹)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500 font-bold text-base">₹</span>
                  <input
                    type="number"
                    value={ctcInput}
                    onChange={(e) => setCtcInput(e.target.value)}
                    placeholder="e.g. 600000"
                    className="w-full pl-8 pr-4 py-2.5 border border-gray-300 rounded-lg text-base font-semibold text-gray-900 focus:ring-2 focus:ring-[#010073] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Enter the employee's total annual package. All monthly earnings and statutory deductions are automatically calculated below.
                </p>
              </div>

              {/* Dynamic Breakdown Display */}
              {(() => {
                const numVal = Number(ctcInput);
                const breakdown = calculateCTCBreakdown(isNaN(numVal) ? 0 : numVal);
                const m = breakdown.monthlyBreakdown || {};

                return (
                  <div className="space-y-4 border-t pt-4">
                    {/* Key Summary Cards */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-center">
                        <div className="text-[11px] font-semibold text-emerald-800 uppercase">Gross Monthly</div>
                        <div className="text-lg font-bold text-emerald-900 mt-0.5">
                          ₹{Math.round(m.grossSalary || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                        <div className="text-[11px] font-semibold text-red-800 uppercase">Monthly Deductions</div>
                        <div className="text-lg font-bold text-red-900 mt-0.5">
                          ₹{Math.round((m.pf || 0) + (m.pt || 0) + (m.esi || 0) + (m.tds || 0)).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-center">
                        <div className="text-[11px] font-semibold text-blue-800 uppercase">Net Monthly Take-Home</div>
                        <div className="text-lg font-bold text-[#010073] mt-0.5">
                          ₹{Math.round(m.netSalary || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>

                    {/* Earnings & Deductions Tables */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Monthly Earnings Table */}
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <div className="bg-gray-100 px-3 py-2 border-b text-xs font-bold text-gray-800 uppercase flex justify-between">
                          <span>Monthly Earnings</span>
                          <span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-gray-100 text-xs">
                          <div className="px-3 py-1.5 flex justify-between"><span>Basic Salary (50%)</span><span className="font-semibold">₹{Math.round(m.basicSalary || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>House Rent Allowance (HRA)</span><span className="font-semibold">₹{Math.round(m.hra || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Conveyance Allowance</span><span className="font-semibold">₹{Math.round(m.conveyanceAllowance || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Medical Allowance</span><span className="font-semibold">₹{Math.round(m.medicalAllowance || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Special / Flexi Allowance</span><span className="font-semibold">₹{Math.round(m.flexiAllowance || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-2 bg-emerald-50/50 font-bold text-emerald-900 flex justify-between border-t"><span>Gross Monthly Salary</span><span>₹{Math.round(m.grossSalary || 0).toLocaleString('en-IN')}</span></div>
                        </div>
                      </div>

                      {/* Monthly Deductions Table */}
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <div className="bg-gray-100 px-3 py-2 border-b text-xs font-bold text-gray-800 uppercase flex justify-between">
                          <span>Monthly Deductions</span>
                          <span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-gray-100 text-xs">
                          <div className="px-3 py-1.5 flex justify-between"><span>Employee PF (12%)</span><span className="font-semibold text-red-700">₹{Math.round(m.pf || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Professional Tax (PT)</span><span className="font-semibold text-red-700">₹{Math.round(m.pt || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Employee ESI</span><span className="font-semibold text-red-700">₹{Math.round(m.esi || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Income Tax / TDS</span><span className="font-semibold text-red-700">₹{Math.round(m.tds || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between text-gray-400 italic"><span>Employer PF Contribution</span><span>₹{Math.round(m.pfEmployer || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-2 bg-red-50/50 font-bold text-red-900 flex justify-between border-t"><span>Total Monthly Deductions</span><span>₹{Math.round((m.pf || 0) + (m.pt || 0) + (m.esi || 0) + (m.tds || 0)).toLocaleString('en-IN')}</span></div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                onClick={() => setCtcModalRecord(null)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCtc}
                disabled={ctcSaving}
                className="px-5 py-2 bg-[#010073] text-white rounded-lg font-semibold hover:bg-blue-900 disabled:opacity-50 transition-colors flex items-center gap-2 shadow-md"
              >
                {ctcSaving ? "Saving..." : "Save CTC & Breakdown"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}