import { useEffect, useMemo, useState } from "react";

import { Link, useLocation, useNavigate } from "react-router-dom";
import { FileText, Eye, Download, Plus, Copy, Check, ExternalLink, Calculator, DollarSign, Edit3, Coins, Trash2 } from "lucide-react";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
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
import { uploadFile as uploadFileToR2 } from '../utils/supabaseStorage';
import { getEmployeesPaged, approveOnboardingForm, getOfferLetters, updateEmployee, deleteEmployee, getEmployeeByEmpNo, createOfferLetter, updateOfferLetterStatus, sendOfferLetterEmail, OfferLetterData, generatePayslip as apiGeneratePayslip, generateBulkPayslips, getPayslipsByMonth, PayslipData } from "../services/adminApi";
import { getAllAssetAssignments, getAllVendorAssetRecords } from "../services/assetApi";
import { getCandidateAllSubmissions } from "../services/formSubmissionApi";
import VendorAssetProfile from "./VendorAssetProfile";
import OfferLetterForm from "./OfferLetterForm";
import PMGFinancialTracker from "./PMGFinancialTracker";
import OfferLetterOutput from "./OfferLetterOutput";
import RelievingForm from "./RelievingForm";
import RelievingOutput from "./RelievingOutput";
import { calculateCTCBreakdown } from "../utils/ctcCalculator";
import { calculatePayslip, formatPayMonth, getDefaultWorkingDays } from "../utils/payslipCalculator";
import { buildEmployeeFormHtml, buildESIFormHtml, buildEPFFormHtml, buildNominationFormHtml, buildPayslipHtml } from "../utils/hrDocumentBuilders";
import { downloadHtmlAsPdf } from "../utils/pdfUtils";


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

type AdminDashboardTab = "master" | "assets" | "billing-collection";

interface AdminDashboardProps {
  initialTab?: AdminDashboardTab;
  showTabNavigation?: boolean;
  /** When true, shows HR-only actions: delete employee, CTC edit, documents, form downloads */
  showMasterActions?: boolean;
}

const formatDisplayDate = (value?: string | null) => {
  if (!value) return "â€”";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "â€”" : date.toLocaleDateString("en-GB");
};

const getWarrantyDate = (row: { warrantyDate?: string | null; dateExpires?: string | null }) =>
  formatDisplayDate(row.warrantyDate || row.dateExpires || null);



export default function AdminDashboard({
  initialTab = "master",
  showTabNavigation = true,
  showMasterActions = false,
}: AdminDashboardProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminDashboardTab>(initialTab);
  const [masterData, setMasterData] = useState<MasterRecord[]>([]);
  const [masterDeptFilter, setMasterDeptFilter] = useState("All Departments");
  const [masterSearch, setMasterSearch] = useState("");
  const [masterPage, setMasterPage] = useState(0);
  const [masterLimit] = useState(20);
  const [masterTotal, setMasterTotal] = useState<number | null>(null);
  const [masterLoading, setMasterLoading] = useState(false);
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
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "â€”"),
      designation: record.form.designation || "N/A",
      workingDays: 26,
      lopDays: 0,
      bankName: (record.form as any)?.bankName || "HDFC Bank",
      bankAccount: (record.form as any)?.accountNumber || "â€”",
      uan: (record.form as any)?.uanNo || "â€”",
      pan: (record.form as any)?.panNo || "â€”",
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

    downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");
  };

  // â”€â”€â”€ New Payslip Generation State â”€â”€â”€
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
        employmentType: (record.form as any)?.employmentType || "FULLTIME",
      },
      payslipMonth,
      payslipYear
    );

    // Open print preview
    const payslipData = {
      employeeCode: result.empNo,
      employeeName: result.employeeName,
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "â€”"),
      designation: result.designation,
      workingDays: result.totalDays,
      lopDays: result.lopDays,
      bankName: (record.form as any)?.bankName || "â€”",
      bankAccount: (record.form as any)?.accountNumber || "â€”",
      uan: (record.form as any)?.uanNo || "â€”",
      pan: (record.form as any)?.panNo || "â€”",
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
    downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");

    // Save to backend
    setPayslipGenerating(record.id);
    try {
      await apiGeneratePayslip(result);
      notify.success(`Payslip generated for ${result.employeeName} â€” ${formatPayMonth(payslipMonth, payslipYear)}`);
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
            employmentType: (record.form as any)?.employmentType || "FULLTIME",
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
      dateOfJoining: "â€”",
      designation: p.designation || "N/A",
      workingDays: p.totalDays,
      lopDays: p.lopDays,
      bankName: "â€”",
      bankAccount: "â€”",
      uan: "â€”",
      pan: "â€”",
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
    downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");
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

  const fetchMasterPage = async (page: number, limit: number, search?: string, department?: string) => {
    setMasterLoading(true);
    try {
      const offset = page * limit;
      const res: any = await getEmployeesPaged({
        search: search?.trim() || undefined,
        department: department === "All Departments" ? undefined : department,
        includeExited: true,
        limit,
        offset,
      });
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


  // Master Employee Data is paginated on the server so every employee can be
  // reached without loading the full table into the browser at once.
  useEffect(() => {
    const t = setTimeout(() => {
      fetchMasterPage(masterPage, masterLimit, masterSearch, masterDeptFilter);
    }, 300);
    return () => clearTimeout(t);
  }, [masterPage, masterLimit, masterSearch, masterDeptFilter]);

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
            assetName: "â€”",
            assetId: "â€”",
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
            assetType: "â€”",
            assetName: "â€”",
            modelName: null,
            serialNumber: null,
            assetId: "â€”",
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

  const filteredMasterData = masterData;
  const masterPageCount = Math.max(1, Math.ceil((masterTotal || 0) / masterLimit));

  // Used to cross-reference AdminDashboard's onboarding-tab bulk state
  // (onboarding/esiForms/epfForms/nomForms), which moved to
  // hrms/OnboardingHrms.tsx along with that tab. The real data source for
  // this modal is the per-record async fetch in handleDownloadAllForms
  // (formsModalSubmissions, via getCandidateAllSubmissions) â€” this is now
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
    <div className="bg-muted">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-lg font-bold text-foreground mb-6">{showTabNavigation ? "Admin Dashboard" : "Master Emp Data"}</h1>
        {showTabNavigation && (
          <div className="flex flex-wrap gap-2 mb-6 items-center">
            {[
              { id: "master", label: "Master Emp Data" },
              { id: "assets", label: "Asset Management" },
              { id: "billing-collection", label: "Billing & Collection" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id as AdminDashboardTab)}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${tab === item.id ? "bg-blue-50 text-primary border-primary/30" : "bg-card text-foreground border-border hover:border-primary/90"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}





        {tab === "billing-collection" && (
          <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
            <PMGFinancialTracker />
          </div>
        )}


        {tab === "assets" && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-xl border border-border bg-card p-1 shadow-sm w-fit">
                <button
                  onClick={() => setAssetView("it")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${assetView === "it" ? "bg-blue-50 text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  IT Assets
                </button>
                <button
                  onClick={() => setAssetView("vendor")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${assetView === "vendor" ? "bg-blue-50 text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  Vendor Assets
                </button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="w-full sm:w-72">
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    {assetView === "it" ? "Search by Employee No." : "Search by Asset"}
                  </label>
                  <input
                    type="text"
                    value={assetView === "it" ? itAssetSearch : vendorAssetSearch}
                    onChange={(e) => (assetView === "it" ? setItAssetSearch(e.target.value) : setVendorAssetSearch(e.target.value))}
                    placeholder={assetView === "it" ? "Enter employee no." : "Enter asset name or serial"}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
                  />
                </div>
                <button
                  onClick={() => navigate("/asset-management")}
                  className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg shadow hover:bg-blue-900 transition-colors"
                >
                  + Add Asset Record
                </button>
              </div>
              <div className="px-4 py-3 flex items-center justify-between bg-card">
                <div className="text-xs text-muted-foreground">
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
                    className="px-3 py-1 rounded-lg border text-sm bg-card disabled:opacity-50"
                  >Prev</button>
                  <button
                    onClick={() => {
                      if (assetView === 'it') setItAssetPage(itAssetPage + 1);
                      else setVendorAssetPage(vendorAssetPage + 1);
                    }}
                    disabled={assetView === 'it' ? (itAssetTotal !== null && (itAssetPage + 1) * itAssetLimit >= (itAssetTotal ?? 0)) : (vendorAssetTotal !== null && (vendorAssetPage + 1) * vendorAssetLimit >= (vendorAssetTotal ?? 0))}
                    className="px-3 py-1 rounded-lg border text-sm bg-card disabled:opacity-50"
                  >Next</button>
                </div>
              </div>
              {/* Removed duplicate right-side pagination (master) per user request */}
            </div>
            <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
              <div className="px-4 py-4 border-b border-border flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-primary">
                    {assetView === "it" ? "IT Asset Assigned Details" : "Vendor / Appliance Details"}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {assetView === "it"
                      ? "Employee-linked asset assignments, software, warranty, and notes."
                      : "Vendor-linked asset records, serial numbers, warranty, and maintenance."}
                  </p>
                </div>
                <span className="text-xs font-medium px-3 py-1 rounded-full bg-muted text-foreground">
                  {assetView === "it" ? `${filteredEmployeeAssetRows.length} records` : `${filteredVendorAssetRows.length} records`}
                </span>
              </div>
              <div className="overflow-x-auto min-w-0">
                {assetView === "it" ? (
                  <table className="w-full text-sm">
                    <thead style={{ backgroundColor: "#010073" }}>
                      <tr>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Employee No.</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Employee Name</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Asset Name</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Serial / Model</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Warranty Date</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredEmployeeAssetRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">No IT asset assignments yet</td>
                        </tr>
                      ) : (
                        filteredEmployeeAssetRows.map((row) => (
                          <tr key={row.id} className="hover:bg-muted align-top">
                            <td className="px-4 py-3 text-foreground">{row.employeeId}</td>
                            <td className="px-4 py-3 text-foreground font-medium">
                              <Link to={`/asset-profile/${row.employeeId}`} className="hover:text-primary/90 hover:underline">
                                {row.employeeName}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-foreground">{row.assetName}</td>
                            <td className="px-4 py-3 text-foreground">{row.serialNumber || "â€”"}</td>
                            <td className="px-4 py-3 text-foreground">{getWarrantyDate(row)}</td>
                            <td className="px-4 py-3 text-foreground">{row.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-sm">
                    <thead style={{ backgroundColor: "#010073" }}>
                      <tr>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Vendor</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Appliance Name</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Serial / Model</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Warranty Date</th>
                        <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredVendorAssetRows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">No vendor appliance records yet</td>
                        </tr>
                      ) : (
                        filteredVendorAssetRows.map((row) => (
                          <tr key={row.id} className="hover:bg-muted align-top">
                            <td className="px-4 py-3 text-foreground font-medium">
                              <Link to={`/vendor-profile/${row.recordId}`} className="hover:text-primary/90 hover:underline">
                                {row.vendorName}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-foreground">{row.assetName}</td>
                            <td className="px-4 py-3 text-foreground">{row.serialNumber || row.modelName || "â€”"}</td>
                            <td className="px-4 py-3 text-foreground">{getWarrantyDate(row)}</td>
                            <td className="px-4 py-3 text-foreground">{row.status}</td>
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
            <div className="bg-card border border-border rounded-lg shadow-sm p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-start">
              <div className="w-full md:w-80">
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Search</label>
                <input
                  type="text"
                  value={masterSearch}
                  onChange={(e) => {
                    setMasterSearch(e.target.value);
                    setMasterPage(0);
                  }}
                  placeholder="Search by employee no. or name"
                  className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
                />
              </div>

              <div className="w-full md:w-72 md:ml-3">
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Department</label>
                <select
                  value={masterDeptFilter}
                  onChange={(e) => {
                    setMasterDeptFilter(e.target.value);
                    setMasterPage(0);
                  }}
                  className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
                >
                  {masterDepartments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Analytics Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 my-6">
              {/* Chart 1: Employee Status Distribution */}
              <div className="bg-card rounded-xl border border-border shadow-sm p-4">
                <h3 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wider">Employee Status</h3>
                <ChartContainer
                  config={{
                    Active: { label: "Active", color: "hsl(160 60% 45%)" },
                    Inactive: { label: "Inactive", color: "hsl(340 75% 55%)" }
                  }}
                  className="h-[300px] w-full"
                >
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Active", value: masterData.length, fill: "var(--color-Active)" },
                        { name: "Inactive", value: 0, fill: "var(--color-Inactive)" }
                      ].filter(d => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                  </PieChart>
                </ChartContainer>
              </div>

              {/* Chart 2: Department Headcount */}
              <div className="bg-card rounded-xl border border-border shadow-sm p-4">
                <h3 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wider">Department Headcount</h3>
                <ChartContainer
                  config={{
                    count: { label: "Employees", color: "hsl(220 70% 50%)" }
                  }}
                  className="h-[300px] w-full"
                >
                  <BarChart
                    data={masterDepartments.filter(d => d !== "All").map(dept => ({
                      department: dept,
                      count: masterData.filter(e => e.form?.department === dept).length
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="department" />
                    <YAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg shadow-sm overflow-hidden">
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-sm">
                  <thead style={{ backgroundColor: "#010073" }}>
                    <tr>
                      <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Employee No.</th>
                      <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Employee Name</th>
                      <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Designation</th>
                      <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Department</th>
                      <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">CTC (P.A.)</th>
                      <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Saved</th>
                      {showMasterActions && <th className="px-4 py-3 text-left text-primary-foreground uppercase tracking-wider text-xs">Documents</th>}
                      {showMasterActions && <th className="px-4 py-3 text-center text-primary-foreground uppercase tracking-wider text-xs">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {masterLoading ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                          Loading employeesâ€¦
                        </td>
                      </tr>
                    ) : filteredMasterData.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                          {masterData.length === 0 ? "No employees saved yet" : "No employees found for this department"}
                        </td>
                      </tr>
                    ) : (
                      filteredMasterData.map((record) => (
                        <tr key={record.id} className="hover:bg-muted">
                          <td className="px-4 py-3 text-foreground">{record.form.employeeNumber || "â€”"}</td>
                          <td className="px-4 py-3 text-foreground font-medium">
                            <Link
                              to={`/employee/${record.id}`}
                              className="hover:text-primary/90 hover:underline"
                            >
                              {record.form.name || "N/A"}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-foreground">{record.form.designation || "â€”"}</td>
                          <td className="px-4 py-3 text-foreground">{record.form.department || "â€”"}</td>
                          <td className="px-4 py-3 text-foreground font-medium">
                            {record.ctcPA ? (
                              <div className="flex items-center gap-1.5">
                                <div>
                                  <span className="font-semibold text-emerald-700 text-xs">
                                    ₹{Number(record.ctcPA).toLocaleString('en-IN')}
                                  </span>
                                  <span className="block text-caption text-muted-foreground/70">
                                    ₹{Math.round(Number(record.ctcPA) / 12).toLocaleString('en-IN')}/mo
                                  </span>
                                </div>
                                {showMasterActions && (
                                  <button
                                    onClick={() => handleOpenCtcModal(record)}
                                    className="p-1 text-muted-foreground/70 hover:text-primary/90 hover:bg-muted rounded transition-colors"
                                    title="Edit CTC / Breakdown"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              showMasterActions ? (
                                <button
                                  onClick={() => handleOpenCtcModal(record)}
                                  className="px-2 py-1 bg-blue-50 text-primary border border-blue-200 rounded text-xs hover:bg-blue-100 transition-colors font-medium flex items-center gap-1"
                                >
                                  <Plus className="w-3 h-3" /> Add CTC
                                </button>
                              ) : (
                                <span className="text-caption text-muted-foreground/70">â€”</span>
                              )
                            )}
                          </td>
                          <td className="px-4 py-3 text-foreground">{new Date(record.savedAt).toLocaleDateString("en-GB")}</td>
                          {showMasterActions && (
                          <td className="px-4 py-3">
                            {record.form.documents ? (
                              <div className="flex flex-col gap-1">
                                {record.form.documents.aadharUrl && (
                                  <ZstdDocumentLink url={record.form.documents.aadharUrl} className="text-caption text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                    <ExternalLink className="w-3 h-3" /> Aadhar
                                  </ZstdDocumentLink>
                                )}
                                {record.form.documents.panUrl && (
                                  <ZstdDocumentLink url={record.form.documents.panUrl} className="text-caption text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                    <ExternalLink className="w-3 h-3" /> PAN
                                  </ZstdDocumentLink>
                                )}
                                {record.form.documents.cancelledCheckUrl && (
                                  <ZstdDocumentLink url={record.form.documents.cancelledCheckUrl} className="text-caption text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5">
                                    <ExternalLink className="w-3 h-3" /> Cancelled Check
                                  </ZstdDocumentLink>
                                )}
                              </div>
                            ) : (
                              <span className="text-caption text-muted-foreground/70">â€”</span>
                            )}
                          </td>
                          )}
                          {showMasterActions && (
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={async () => {
                                  if (!confirm(`Are you sure you want to delete employee ${record.form.name || record.id} (${record.id})? This action cannot be undone.`)) return;
                                  try {
                                    await deleteEmployee(record.id);
                                    notify.success(`Employee ${record.form.name || record.id} deleted successfully`);
                                    setMasterData((prev) => prev.filter((r) => r.id !== record.id));
                                    if (masterTotal !== null) setMasterTotal(masterTotal - 1);
                                  } catch (err: any) {
                                    console.error("Delete employee failed:", err);
                                    notify.error(err?.message || "Failed to delete employee");
                                  }
                                }}
                                className="p-2 rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                                title="Delete Employee"
                              >
                                <Trash2 className="w-4 h-4" />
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
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-border bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  {masterTotal === null
                    ? "Loading employee countâ€¦"
                    : masterTotal === 0
                      ? "No employees found"
                      : <>Showing <strong>{masterPage * masterLimit + 1}â€“{Math.min((masterPage + 1) * masterLimit, masterTotal)}</strong> of <strong>{masterTotal}</strong> employees</>}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMasterPage((page) => Math.max(0, page - 1))}
                    disabled={masterLoading || masterPage === 0}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-xs font-medium text-muted-foreground">
                    Page {masterTotal === 0 ? 0 : masterPage + 1} of {masterTotal === 0 ? 0 : masterPageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMasterPage((page) => Math.min(masterPageCount - 1, page + 1))}
                    disabled={masterLoading || masterTotal === null || masterTotal === 0 || masterPage >= masterPageCount - 1}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}


      </div>

      {formsModalRecord && formsModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg rounded-xl bg-card shadow-2xl border border-border">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <div className="text-sm font-bold text-foreground">Employee PDF Forms</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {formsModalRecord.form.name || formsModalRecord.id} &mdash; {formsModalRecord.id}
                </div>
              </div>
              <button
                onClick={() => setFormsModalRecord(null)}
                className="text-muted-foreground/70 hover:text-foreground text-xl leading-none font-bold"
                aria-label="Close"
              >
                &times;
              </button>
            </div>

            {/* PDF List */}
            <div className="px-5 py-4 space-y-2">
              <p className="text-caption text-muted-foreground/70 mb-3">Click a form to open it (decompressed) in a new tab.</p>

              {/* Onboarding */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-foreground">Onboarding Information Form</div>
                  <div className="text-caption text-muted-foreground/70 mt-0.5">{formsModalRecord.form.documents?.onboardingPdfUrl ? 'PDF saved' : 'Not generated yet'}</div>
                </div>
                {formsModalRecord.form.documents?.onboardingPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.onboardingPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-primary-foreground text-caption font-semibold transition-colors">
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
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-primary-foreground text-caption font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                )}
              </div>

              {/* ESI */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-foreground">ESIC Form 1</div>
                  <div className="text-caption text-muted-foreground/70 mt-0.5">{formsModalRecord.form.documents?.esiPdfUrl ? 'PDF saved' : 'Not generated yet â€” mark ESI as Checked first'}</div>
                </div>
                {formsModalRecord.form.documents?.esiPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.esiPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-primary-foreground text-caption font-semibold transition-colors">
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
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-primary-foreground text-caption font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-md bg-secondary text-muted-foreground/70 text-caption font-semibold cursor-not-allowed">Not Ready</span>
                )}
              </div>

              {/* EPF */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-foreground">EPF Form No. 11</div>
                  <div className="text-caption text-muted-foreground/70 mt-0.5">{formsModalRecord.form.documents?.epfPdfUrl ? 'PDF saved' : 'Not generated yet â€” mark EPF as Checked first'}</div>
                </div>
                {formsModalRecord.form.documents?.epfPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.epfPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-primary-foreground text-caption font-semibold transition-colors">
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
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-primary-foreground text-caption font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-md bg-secondary text-muted-foreground/70 text-caption font-semibold cursor-not-allowed">Not Ready</span>
                )}
              </div>

              {/* Nomination */}
              <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-foreground">Nomination & Declaration (Form 2)</div>
                  <div className="text-caption text-muted-foreground/70 mt-0.5">{formsModalRecord.form.documents?.nominationPdfUrl ? 'PDF saved' : 'Not generated yet â€” mark Nomination as Checked first'}</div>
                </div>
                {formsModalRecord.form.documents?.nominationPdfUrl ? (
                  <ZstdDocumentLink url={formsModalRecord.form.documents.nominationPdfUrl} className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-primary-foreground text-caption font-semibold transition-colors">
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
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-green-600 hover:bg-green-700 text-primary-foreground text-caption font-semibold transition-colors cursor-pointer"
                  >
                    Generate PDF
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-md bg-secondary text-muted-foreground/70 text-caption font-semibold cursor-not-allowed">Not Ready</span>
                )}
              </div>
            </div>

            {/* Footer â€” Download ZIP */}
            <div className="px-5 py-4 border-t border-border flex items-center justify-between gap-3">
              <span className="text-caption text-muted-foreground/70">Downloads all generated PDFs as a ZIP file.</span>
              <button
                onClick={() => handleDownloadZip(formsModalRecord)}
                disabled={zipDownloadLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-primary-foreground text-xs font-bold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {zipDownloadLoading ? 'Preparing ZIPâ€¦' : 'Download All as ZIP'}
              </button>
            </div>
          </div>
        </div>
      )}




      {/* â”€â”€â”€ CTC PA & SALARY BREAKDOWN MODAL â”€â”€â”€ */}
      {ctcModalRecord && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-card rounded-xl shadow-2xl border border-border w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-card">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-base text-foreground">CTC PA & Salary Breakdown</h3>
              </div>
              <button
                onClick={() => setCtcModalRecord(null)}
                className="text-muted-foreground/70 hover:text-foreground p-1 rounded-lg hover:bg-muted"
              >
                âœ•
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-sm">
              {/* Employee Info Banner */}
              <div className="bg-blue-50/70 border border-blue-100 rounded-lg p-3 flex items-center justify-between">
                <div>
                  <div className="font-bold text-foreground">{ctcModalRecord.form.name || "Employee"}</div>
                  <div className="text-xs text-muted-foreground">
                    EMPNO: <span className="font-semibold text-primary">{ctcModalRecord.id}</span> | {ctcModalRecord.form.designation || "N/A"} ({ctcModalRecord.form.department || "Admin"})
                  </div>
                </div>
                <button
                  onClick={() => handleGeneratePayslipForRecord(ctcModalRecord)}
                  className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-blue-900 transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5" /> Preview Monthly Payslip
                </button>
              </div>

              {/* Input Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-foreground mb-1.5">
                  Annual CTC PA (in ₹)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-muted-foreground font-bold text-base">₹</span>
                  <input
                    type="number"
                    value={ctcInput}
                    onChange={(e) => setCtcInput(e.target.value)}
                    placeholder="e.g. 600000"
                    className="w-full pl-8 pr-4 py-2.5 border border-border rounded-lg text-base font-semibold text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <p className="text-caption text-muted-foreground mt-1">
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
                        <div className="text-caption font-semibold text-emerald-800 uppercase">Gross Monthly</div>
                        <div className="text-lg font-bold text-emerald-900 mt-0.5">
                          ₹{Math.round(m.grossSalary || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                        <div className="text-caption font-semibold text-red-800 uppercase">Monthly Deductions</div>
                        <div className="text-lg font-bold text-red-900 mt-0.5">
                          ₹{Math.round((m.pf || 0) + (m.pt || 0) + (m.esi || 0) + (m.tds || 0)).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-center">
                        <div className="text-caption font-semibold text-blue-800 uppercase">Net Monthly Take-Home</div>
                        <div className="text-lg font-bold text-primary mt-0.5">
                          ₹{Math.round(m.netSalary || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>

                    {/* Earnings & Deductions Tables */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Monthly Earnings Table */}
                      <div className="border border-border rounded-lg overflow-hidden">
                        <div className="bg-muted px-3 py-2 border-b text-xs font-bold text-foreground uppercase flex justify-between">
                          <span>Monthly Earnings</span>
                          <span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-border text-xs">
                          <div className="px-3 py-1.5 flex justify-between"><span>Basic Salary (50%)</span><span className="font-semibold">₹{Math.round(m.basicSalary || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>House Rent Allowance (HRA)</span><span className="font-semibold">₹{Math.round(m.hra || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Conveyance Allowance</span><span className="font-semibold">₹{Math.round(m.conveyanceAllowance || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Medical Allowance</span><span className="font-semibold">₹{Math.round(m.medicalAllowance || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Special / Flexi Allowance</span><span className="font-semibold">₹{Math.round(m.flexiAllowance || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-2 bg-emerald-50/50 font-bold text-emerald-900 flex justify-between border-t"><span>Gross Monthly Salary</span><span>₹{Math.round(m.grossSalary || 0).toLocaleString('en-IN')}</span></div>
                        </div>
                      </div>

                      {/* Monthly Deductions Table */}
                      <div className="border border-border rounded-lg overflow-hidden">
                        <div className="bg-muted px-3 py-2 border-b text-xs font-bold text-foreground uppercase flex justify-between">
                          <span>Monthly Deductions</span>
                          <span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-border text-xs">
                          <div className="px-3 py-1.5 flex justify-between"><span>Employee PF (12%)</span><span className="font-semibold text-red-700">₹{Math.round(m.pf || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Professional Tax (PT)</span><span className="font-semibold text-red-700">₹{Math.round(m.pt || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Employee ESI</span><span className="font-semibold text-red-700">₹{Math.round(m.esi || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between"><span>Income Tax / TDS</span><span className="font-semibold text-red-700">₹{Math.round(m.tds || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-1.5 flex justify-between text-muted-foreground/70 italic"><span>Employer PF Contribution</span><span>₹{Math.round(m.pfEmployer || 0).toLocaleString('en-IN')}</span></div>
                          <div className="px-3 py-2 bg-red-50/50 font-bold text-red-900 flex justify-between border-t"><span>Total Monthly Deductions</span><span>₹{Math.round((m.pf || 0) + (m.pt || 0) + (m.esi || 0) + (m.tds || 0)).toLocaleString('en-IN')}</span></div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-muted border-t border-border flex items-center justify-end gap-3">
              <button
                onClick={() => setCtcModalRecord(null)}
                className="px-4 py-2 border border-border text-foreground rounded-lg font-medium hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCtc}
                disabled={ctcSaving}
                className="px-5 py-2 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-blue-900 disabled:opacity-50 transition-colors flex items-center gap-2 shadow-md"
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

