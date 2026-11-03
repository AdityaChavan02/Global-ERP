import { useEffect, useMemo, useState } from "react";

import { Link, useLocation, useNavigate } from "react-router-dom";
import { FileText, Eye, Download, Copy, Check, DollarSign, Edit3, Coins, KeyRound, Plus } from "lucide-react";
import { Button } from "./ui/button";
import AddEmployeeDialog from "./hrms/AddEmployeeDialog";
// Use dynamic imports for sonner.toast to avoid type resolution issues in some environments
import OnboardingFormModal, { FormState, StoredOnboardingForm, OnboardingSubmission } from "./OnboardingFormModal";
import { notify } from "./ui/notify";
import { TableToolbar } from "./ui/table-toolbar";
import { RowActions } from "./ui/row-actions";
import { EmployeeDocumentPreviewDrawer, PreviewDoc } from "./hrms/EmployeeDocumentPreviewDrawer";
import { EmployeeDocumentDownloadDrawer } from "./hrms/EmployeeDocumentDownloadDrawer";
import { EmployeeEditDrawer } from "./hrms/EmployeeEditDrawer";
import { EmployeePayslipsDrawer } from "./hrms/EmployeePayslipsDrawer";
import { hrmsApi, DOCUMENT_TYPE_LABELS } from "../services/hrmsApi";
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
import { getEmployeesPaged, getEmployeeFilterOptions, approveOnboardingForm, getOfferLetters, updateEmployee, deleteEmployee, createOfferLetter, updateOfferLetterStatus, sendOfferLetterEmail, OfferLetterData, generatePayslip as apiGeneratePayslip, generateBulkPayslips, getPayslipsByMonth, PayslipData } from "../services/adminApi";
import { getAllAssetAssignments, getAllVendorAssetRecords } from "../services/assetApi";
import VendorAssetProfile from "./VendorAssetProfile";
import OfferLetterForm from "./OfferLetterForm";
import PMGFinancialTracker from "./PMGFinancialTracker";
import OfferLetterOutput from "./OfferLetterOutput";
import RelievingForm from "./RelievingForm";
import RelievingOutput from "./RelievingOutput";
import { calculatePayslip, formatPayMonth, getDefaultWorkingDays } from "../utils/payslipCalculator";
import { buildPayslipHtml } from "../utils/hrDocumentBuilders";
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
  if (!value) return "-";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("en-GB");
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
  // Employee Master filters come from the company's own data: department (Laser Shop, Lab ...),
  // which company the person belongs to, employment type, shift class and working level.
  const [masterDeptFilter, setMasterDeptFilter] = useState("All Departments");
  const [masterCompanyFilter, setMasterCompanyFilter] = useState("All Companies");
  const [masterTypeFilter, setMasterTypeFilter] = useState("All Types");
  const [masterClassFilter, setMasterClassFilter] = useState("All Shifts");
  const [masterLevelFilter, setMasterLevelFilter] = useState("All Levels");
  const [filterOptions, setFilterOptions] = useState<{ departments: string[]; companies: { value: string; label: string }[]; levels: { value: string; label: string }[] }>({ departments: [], companies: [], levels: [] });
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);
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

  // â"€â"€â"€ New Payslip Generation State â"€â"€â"€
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
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "-"),
      designation: result.designation,
      workingDays: result.totalDays,
      lopDays: result.lopDays,
      bankName: (record.form as any)?.bankName || "-",
      bankAccount: (record.form as any)?.bankAccountNumber || "-",
      uan: (record.form as any)?.uanNumber || "-",
      pan: (record.form as any)?.panNo || "-",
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
      notify.success(`Payslip generated for ${result.employeeName} - ${formatPayMonth(payslipMonth, payslipYear)}`);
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
      dateOfJoining: "-",
      designation: p.designation || "N/A",
      workingDays: p.totalDays,
      lopDays: p.lopDays,
      bankName: "-",
      bankAccount: "-",
      uan: "-",
      pan: "-",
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

  const fetchMasterPage = async (page: number, limit: number, search?: string) => {
    setMasterLoading(true);
    try {
      const offset = page * limit;
      const res: any = await getEmployeesPaged({
        search: search?.trim() || undefined,
        department: masterDeptFilter === "All Departments" ? undefined : masterDeptFilter,
        company: masterCompanyFilter === "All Companies" ? undefined : masterCompanyFilter,
        employmentType: masterTypeFilter === "All Types" ? undefined : masterTypeFilter,
        employeeClass: masterClassFilter === "All Shifts" ? undefined : masterClassFilter,
        level: masterLevelFilter === "All Levels" ? undefined : masterLevelFilter,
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
      fetchMasterPage(masterPage, masterLimit, masterSearch);
    }, 300);
    return () => clearTimeout(t);
  }, [masterPage, masterLimit, masterSearch, masterDeptFilter, masterCompanyFilter, masterTypeFilter, masterClassFilter, masterLevelFilter]);

  // Filter options (departments, companies, levels), loaded once from the employee master itself.
  const loadFilterOptions = () =>
    getEmployeeFilterOptions()
      .then((res) => { if (res?.success) setFilterOptions({ departments: res.data.departments, companies: res.data.companies, levels: res.data.levels }); })
      .catch(() => { /* filters just stay empty */ });
  useEffect(() => { loadFilterOptions(); }, []);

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
            assetName: "-",
            assetId: "-",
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
            assetType: "-",
            assetName: "-",
            modelName: null,
            serialNumber: null,
            assetId: "-",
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

  const masterDepartments = ["All Departments", ...filterOptions.departments];
  const activeMasterFilters =
    (masterDeptFilter !== "All Departments" ? 1 : 0) +
    (masterCompanyFilter !== "All Companies" ? 1 : 0) +
    (masterTypeFilter !== "All Types" ? 1 : 0) +
    (masterClassFilter !== "All Shifts" ? 1 : 0) +
    (masterLevelFilter !== "All Levels" ? 1 : 0);

  const filteredMasterData = masterData;
  const masterPageCount = Math.max(1, Math.ceil((masterTotal || 0) / masterLimit));

  // ─── Document drawers (items A2 / A3): one loader feeds both the Preview
  // viewer and the multi-select Download drawer. ───
  const [docDrawer, setDocDrawer] = useState<{ record: MasterRecord; mode: "preview" | "download" } | null>(null);
  const [docList, setDocList] = useState<PreviewDoc[]>([]);
  const [docLoading, setDocLoading] = useState(false);
  const [editEmpNo, setEditEmpNo] = useState<string | null>(null);
  const [payslipsEmp, setPayslipsEmp] = useState<{ empNo: string; name: string } | null>(null);

  const LEGACY_DOC_LABELS: Record<string, string> = {
    onboardingPdfUrl: "Onboarding Form",
    esiPdfUrl: "ESI Form",
    epfPdfUrl: "EPF Form",
    nominationPdfUrl: "Nomination Form",
    aadharUrl: "Aadhaar",
    panUrl: "PAN",
    cancelledCheckUrl: "Cancelled Cheque",
    medicalInsuranceUrl: "Medical Insurance",
  };

  const openDocDrawer = (record: MasterRecord, mode: "preview" | "download") => {
    const docMap = (record.form.documents ?? {}) as Record<string, string | undefined>;
    const legacy: PreviewDoc[] = Object.entries(LEGACY_DOC_LABELS)
      .filter(([key]) => docMap[key])
      .map(([key, label]) => ({ label, url: docMap[key] as string }));
    setDocList(legacy);
    setDocDrawer({ record, mode });
    setDocLoading(true);
    void (async () => {
      try {
        const res = await hrmsApi.listDocumentsForEmployee(record.id);
        const uploaded: PreviewDoc[] = (res.data ?? []).map((d) => ({
          label: `${DOCUMENT_TYPE_LABELS[d.documentType] ?? "Document"} - ${d.filename}`,
          url: d.downloadURL,
        }));
        setDocList((prev) => [...prev, ...uploaded]);
      } catch {
        /* legacy docs still show */
      } finally {
        setDocLoading(false);
      }
    })();
  };

  const [sendingLoginFor, setSendingLoginFor] = useState<string | null>(null);
  const handleSendLoginDetails = async (record: MasterRecord) => {
    setSendingLoginFor(record.id);
    try {
      const res = await hrmsApi.sendLoginDetails(record.id);
      if (res.success) notify.success(`Login details sent to ${record.form.name || record.id}'s official email.`);
      else notify.error(res.message || "Could not send login details.");
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Could not send login details.");
    } finally {
      setSendingLoginFor(null);
    }
  };

  const handleDeleteEmployee = async (record: MasterRecord) => {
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
  };

  return (
    <div className="bg-card">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-page-title text-foreground mb-6">{showTabNavigation ? "Admin Dashboard" : "Employee Master"}</h1>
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
                className={`px-4 py-2 rounded-field text-sm font-medium border transition-colors ${tab === item.id ? "bg-primary/5 text-primary border-primary/30" : "bg-card text-foreground border-border hover:border-primary/40"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}





        {tab === "billing-collection" && (
          <div className="bg-card rounded-card border border-border p-6">
            <PMGFinancialTracker />
          </div>
        )}


        {tab === "assets" && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-card border border-border bg-card p-1 w-fit">
                <button
                  onClick={() => setAssetView("it")}
                  className={`px-4 py-2 rounded-field text-sm font-medium transition-colors ${assetView === "it" ? "bg-primary/5 text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  IT Assets
                </button>
                <button
                  onClick={() => setAssetView("vendor")}
                  className={`px-4 py-2 rounded-field text-sm font-medium transition-colors ${assetView === "vendor" ? "bg-primary/5 text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  Vendor Assets
                </button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="w-full sm:w-72">
                  <label className="block text-caption font-semibold text-muted-foreground mb-1">
                    {assetView === "it" ? "Search by Employee No." : "Search by Asset"}
                  </label>
                  <input
                    type="text"
                    value={assetView === "it" ? itAssetSearch : vendorAssetSearch}
                    onChange={(e) => (assetView === "it" ? setItAssetSearch(e.target.value) : setVendorAssetSearch(e.target.value))}
                    placeholder={assetView === "it" ? "Enter employee no." : "Enter asset name or serial"}
                    className="w-full px-3 py-2 border border-border rounded-field text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-card text-foreground"
                  />
                </div>
                <button
                  onClick={() => navigate("/asset-management")}
                  className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-field hover:bg-primary transition-colors"
                >
                  + Add Asset Record
                </button>
              </div>
              <div className="px-4 py-3 flex items-center justify-between bg-card">
                <div className="text-caption text-muted-foreground">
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
                    className="px-3 py-1 rounded-field border text-sm bg-card disabled:opacity-50"
                  >Prev</button>
                  <button
                    onClick={() => {
                      if (assetView === 'it') setItAssetPage(itAssetPage + 1);
                      else setVendorAssetPage(vendorAssetPage + 1);
                    }}
                    disabled={assetView === 'it' ? (itAssetTotal !== null && (itAssetPage + 1) * itAssetLimit >= (itAssetTotal ?? 0)) : (vendorAssetTotal !== null && (vendorAssetPage + 1) * vendorAssetLimit >= (vendorAssetTotal ?? 0))}
                    className="px-3 py-1 rounded-field border text-sm bg-card disabled:opacity-50"
                  >Next</button>
                </div>
              </div>
              {/* Removed duplicate right-side pagination (master) per user request */}
            </div>
            <div className="bg-card border border-border rounded-card overflow-hidden">
              <div className="px-4 py-4 border-b border-border flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-primary">
                    {assetView === "it" ? "IT Asset Assigned Details" : "Vendor / Appliance Details"}
                  </h3>
                  <p className="text-caption text-muted-foreground mt-1">
                    {assetView === "it"
                      ? "Employee-linked asset assignments, software, warranty, and notes."
                      : "Vendor-linked asset records, serial numbers, warranty, and maintenance."}
                  </p>
                </div>
                <span className="text-caption font-medium px-3 py-1 rounded-full bg-muted text-foreground">
                  {assetView === "it" ? `${filteredEmployeeAssetRows.length} records` : `${filteredVendorAssetRows.length} records`}
                </span>
              </div>
              <div className="overflow-x-auto min-w-0">
                {assetView === "it" ? (
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Employee No.</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Employee Name</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Asset Name</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Serial / Model</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Warranty Date</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Status</th>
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
                            <td className="px-4 py-3 text-foreground">{row.serialNumber || "-"}</td>
                            <td className="px-4 py-3 text-foreground">{getWarrantyDate(row)}</td>
                            <td className="px-4 py-3 text-foreground">{row.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Vendor</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Appliance Name</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Serial / Model</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Warranty Date</th>
                        <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Status</th>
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
                            <td className="px-4 py-3 text-foreground">{row.serialNumber || row.modelName || "-"}</td>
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
            <div className="flex items-center justify-between gap-3">
              <div className="text-caption text-muted-foreground">
                {masterTotal === null ? "Loading total..." : <><strong className="text-foreground">{masterTotal}</strong> employee{masterTotal === 1 ? "" : "s"} registered</>}
              </div>
              {showMasterActions && (
                <Button size="sm" onClick={() => setAddEmployeeOpen(true)}>
                  <Plus className="h-4 w-4 mr-1" /> Add employee
                </Button>
              )}
            </div>
            <AddEmployeeDialog
              open={addEmployeeOpen}
              onClose={() => setAddEmployeeOpen(false)}
              onCreated={() => { fetchMasterPage(masterPage, masterLimit, masterSearch); loadFilterOptions(); }}
              departments={filterOptions.departments}
              companies={filterOptions.companies}
            />
            <TableToolbar
              search={masterSearch}
              onSearch={(v) => { setMasterSearch(v); setMasterPage(0); }}
              searchPlaceholder="Search by employee no. or name"
              activeFilterCount={activeMasterFilters}
              onClearFilters={() => {
                setMasterDeptFilter("All Departments"); setMasterCompanyFilter("All Companies"); setMasterTypeFilter("All Types");
                setMasterClassFilter("All Shifts"); setMasterLevelFilter("All Levels"); setMasterPage(0);
              }}
              filterFields={[
                {
                  id: "department",
                  label: "Department",
                  kind: "select",
                  value: masterDeptFilter,
                  onChange: (v) => { setMasterDeptFilter(v); setMasterPage(0); },
                  options: masterDepartments.map((d) => ({ value: d, label: d })),
                },
                {
                  id: "company",
                  label: "Company",
                  kind: "select",
                  value: masterCompanyFilter,
                  onChange: (v) => { setMasterCompanyFilter(v); setMasterPage(0); },
                  options: [{ value: "All Companies", label: "All Companies" }, ...filterOptions.companies],
                },
                {
                  id: "employmentType",
                  label: "Employment type",
                  kind: "select",
                  value: masterTypeFilter,
                  onChange: (v) => { setMasterTypeFilter(v); setMasterPage(0); },
                  options: [
                    { value: "All Types", label: "All Types" },
                    { value: "PERMANENT", label: "Permanent" },
                    { value: "PROBATION", label: "Probation / Trainee" },
                    { value: "INTERN", label: "Intern" },
                    { value: "CONTRACT", label: "Contract" },
                    { value: "CONTRACTOR_LABOR", label: "Contractor labour" },
                  ],
                },
                {
                  id: "employeeClass",
                  label: "Shift class",
                  kind: "select",
                  value: masterClassFilter,
                  onChange: (v) => { setMasterClassFilter(v); setMasterPage(0); },
                  options: [
                    { value: "All Shifts", label: "All Shifts" },
                    { value: "OFFICE_STAFF", label: "Office staff" },
                    { value: "OPERATOR", label: "Operator" },
                    { value: "HOUSEKEEPING", label: "Housekeeping" },
                  ],
                },
                {
                  id: "level",
                  label: "Level",
                  kind: "select",
                  value: masterLevelFilter,
                  onChange: (v) => { setMasterLevelFilter(v); setMasterPage(0); },
                  options: [{ value: "All Levels", label: "All Levels" }, ...filterOptions.levels],
                },
              ]}
            />

            <div className="bg-card border border-border rounded-field overflow-hidden">
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">S.No</th>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Employee No.</th>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Employee Name</th>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Designation</th>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Department</th>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">CTC (P.A.)</th>
                      <th className="px-4 py-3 text-left text-muted-foreground font-medium text-caption">Saved</th>
                      {showMasterActions && <th className="px-4 py-3 w-12" aria-label="Row actions" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {masterLoading ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                          Loading employees...
                        </td>
                      </tr>
                    ) : filteredMasterData.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                          {masterData.length === 0 ? "No employees saved yet" : "No employees match these filters"}
                        </td>
                      </tr>
                    ) : (
                      filteredMasterData.map((record, idx) => (
                        <tr key={record.id} className="hover:bg-muted">
                          <td className="px-4 py-3 text-muted-foreground tabular">{masterPage * masterLimit + idx + 1}</td>
                          <td className="px-4 py-3 text-foreground">{record.form.employeeNumber || "-"}</td>
                          <td className="px-4 py-3 text-foreground font-medium">
                            <button
                              onClick={() => setEditEmpNo(record.id)}
                              className="hover:text-primary hover:underline text-left"
                            >
                              {record.form.name || "N/A"}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-foreground">{record.form.designation || "-"}</td>
                          <td className="px-4 py-3 text-foreground">{record.form.department || "-"}</td>
                          <td className="px-4 py-3 text-foreground font-medium">
                            {record.ctcPA ? (
                              <div>
                                <span className="font-semibold text-good text-caption">
                                  ₹{Number(record.ctcPA).toLocaleString('en-IN')}
                                </span>
                                <span className="block text-caption text-muted-foreground/70">
                                  ₹{Math.round(Number(record.ctcPA) / 12).toLocaleString('en-IN')}/mo
                                </span>
                              </div>
                            ) : (
                              <span className="text-caption text-muted-foreground/70">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-foreground">{new Date(record.savedAt).toLocaleDateString("en-GB")}</td>
                          {showMasterActions && (
                          <td className="px-4 py-3">
                            <RowActions
                              moreActions={[
                                { kind: "view", label: "Preview", onClick: () => openDocDrawer(record, "preview") },
                                { kind: "download", label: "Download", onClick: () => openDocDrawer(record, "download") },
                                { kind: "custom", label: "Edit", icon: Edit3, iconClassName: "text-warn", onClick: () => setEditEmpNo(record.id) },
                                { kind: "custom", label: "Payslips", icon: FileText, iconClassName: "text-primary", onClick: () => setPayslipsEmp({ empNo: record.id, name: record.form.name || record.id }) },
                                { kind: "custom", label: sendingLoginFor === record.id ? "Sending..." : "Send login details", icon: KeyRound, iconClassName: "text-good", disabled: sendingLoginFor === record.id, onClick: () => handleSendLoginDetails(record) },
                                { kind: "delete", label: "Delete", onClick: () => handleDeleteEmployee(record) },
                              ]}
                            />
                          </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-border bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-caption text-muted-foreground">
                  {masterTotal === null
                    ? "Loading employee count..."
                    : masterTotal === 0
                      ? "No employees found"
                      : <>Showing <strong>{masterPage * masterLimit + 1}-{Math.min((masterPage + 1) * masterLimit, masterTotal)}</strong> of <strong>{masterTotal}</strong> employees</>}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMasterPage((page) => Math.max(0, page - 1))}
                    disabled={masterLoading || masterPage === 0}
                    className="rounded-field border border-border bg-card px-3 py-1.5 text-caption font-medium text-foreground transition-colors hover:border-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-caption font-medium text-muted-foreground">
                    Page {masterTotal === 0 ? 0 : masterPage + 1} of {masterTotal === 0 ? 0 : masterPageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMasterPage((page) => Math.min(masterPageCount - 1, page + 1))}
                    disabled={masterLoading || masterTotal === null || masterTotal === 0 || masterPage >= masterPageCount - 1}
                    className="rounded-field border border-border bg-card px-3 py-1.5 text-caption font-medium text-foreground transition-colors hover:border-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}


      </div>

      <EmployeeDocumentPreviewDrawer
        open={docDrawer?.mode === "preview"}
        onClose={() => setDocDrawer(null)}
        title={docDrawer ? `${docDrawer.record.form.name || docDrawer.record.id} - Documents` : "Documents"}
        docs={docList}
        loading={docLoading}
      />

      <EmployeeDocumentDownloadDrawer
        open={docDrawer?.mode === "download"}
        onClose={() => setDocDrawer(null)}
        employeeName={docDrawer ? (docDrawer.record.form.name || docDrawer.record.id) : ""}
        docs={docList}
        loading={docLoading}
      />

      <EmployeePayslipsDrawer
        empNo={payslipsEmp?.empNo ?? null}
        employeeName={payslipsEmp?.name ?? ""}
        open={!!payslipsEmp}
        onClose={() => setPayslipsEmp(null)}
      />

      <EmployeeEditDrawer
        empNo={editEmpNo}
        open={!!editEmpNo}
        onClose={() => setEditEmpNo(null)}
        onSaved={(empNo, patch) => {
          setMasterData((prev) => prev.map((r) => (r.id === empNo
            ? { ...r, ctcPA: patch.ctcPA ?? r.ctcPA, form: { ...r.form, ...patch, name: patch.name ?? r.form.name } }
            : r)));
        }}
      />


    </div>
  );
}

