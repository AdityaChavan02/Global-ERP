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
import { buildEmployeeFormHtml, buildESIFormHtml, buildEPFFormHtml, buildNominationFormHtml } from "../utils/hrDocumentBuilders";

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


const formatDisplayDate = (value?: string | null) => {
  if (!value) return "—";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB");
};

const getWarrantyDate = (row: { warrantyDate?: string | null; dateExpires?: string | null }) =>
  formatDisplayDate(row.warrantyDate || row.dateExpires || null);



export default function AdminDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"master" | "assets" | "audit_logs" | "billing-collection">("master");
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
  const [formsModalRecord, setFormsModalRecord] = useState<MasterRecord | null>(null);
  const [formsModalSubmissions, setFormsModalSubmissions] = useState<any | null>(null);
  const [formsModalLoading, setFormsModalLoading] = useState(false);
  const [zipDownloadLoading, setZipDownloadLoading] = useState(false);


  const loadData = async () => {
    try {
      await Promise.all([
        fetchMasterPage(0, masterLimit, masterSearch),
        fetchItAssetsPage(0, itAssetLimit, itAssetSearch),
        fetchVendorAssetsPage(0, vendorAssetLimit, vendorAssetSearch),
      ]);
    } catch (err) {
      console.error("Failed to load data:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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

  // Used to cross-reference AdminDashboard's onboarding-tab bulk state
  // (onboarding/esiForms/epfForms/nomForms), which moved to
  // hrms/OnboardingHrms.tsx along with that tab. The real data source for
  // this modal is the per-record async fetch in handleDownloadAllForms
  // (formsModalSubmissions, via getCandidateAllSubmissions) — this is now
  // just a stable placeholder so the render gate below
  // (formsModalRecord && formsModalData) still passes and the
  // formsModalSubmissions?.x?.formData fallbacks in printFilledForm degrade
  // to "no fallback available" instead of throwing.
  const resolveCandidateForms = (_record: MasterRecord) => {
    return {
      candId: null as string | null,
      esiForm: undefined as any,
      epfForm: undefined as any,
      nomForm: undefined as any,
    };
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
          <Link
            to="/hrms"
            className="px-3 py-1.5 rounded-lg text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            HR System
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap gap-2 mb-6 items-center">
          {[
            { id: "master", label: "Master Emp Data" },
            { id: "assets", label: "Asset Management" },
            { id: "audit_logs", label: "Audit Logs" },
            { id: "billing-collection", label: "Billing & Collection" },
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
