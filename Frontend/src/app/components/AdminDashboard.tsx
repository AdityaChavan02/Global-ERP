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
import { getEmployeesPaged, approveOnboardingForm, getOfferLetters, updateEmployee, getEmployeeByEmpNo, createOfferLetter, updateOfferLetterStatus, sendOfferLetterEmail, OfferLetterData } from "../services/adminApi";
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
import { buildEmployeeFormHtml, buildESIFormHtml, buildEPFFormHtml, buildNominationFormHtml } from "../utils/hrDocumentBuilders";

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

  // Payslip form states
  const [payslipEmployeeCode, setPayslipEmployeeCode] = useState("AS2111");
  const [payslipEmployeeName, setPayslipEmployeeName] = useState("ANAND CHOUDHARY");
  const [payslipDateOfJoining, setPayslipDateOfJoining] = useState("01 Aug 2025");
  const [payslipDesignation, setPayslipDesignation] = useState("Office Boy");
  const [payslipWorkingDays, setPayslipWorkingDays] = useState(30);
  const [payslipLopDays, setPayslipLopDays] = useState(0);
  const [payslipBankName, setPayslipBankName] = useState("ABHYUDAYA BANK");
  const [payslipBankAccount, setPayslipBankAccount] = useState("22011100041538");
  const [payslipUan, setPayslipUan] = useState("102246008937");
  const [payslipPan, setPayslipPan] = useState("FPWPA0122P");
  const [payslipPayMonth, setPayslipPayMonth] = useState("June 2026");

  // Allowances & Deductions states
  const [payslipBasic, setPayslipBasic] = useState(10666);
  const [payslipBasicYtd, setPayslipBasicYtd] = useState(27410);
  const [payslipHra, setPayslipHra] = useState(5333);
  const [payslipHraYtd, setPayslipHraYtd] = useState(13705);
  const [payslipBonus, setPayslipBonus] = useState(888);
  const [payslipBonusYtd, setPayslipBonusYtd] = useState(2282);
  const [payslipFlexi, setPayslipFlexi] = useState(787);
  const [payslipFlexiYtd, setPayslipFlexiYtd] = useState(7684);
  const [payslipMedical, setPayslipMedical] = useState(1250);
  const [payslipMedicalYtd, setPayslipMedicalYtd] = useState(2500);

  const [payslipEsi, setPayslipEsi] = useState(80);
  const [payslipEsiYtd, setPayslipEsiYtd] = useState(294);
  const [payslipPt, setPayslipPt] = useState(200);
  const [payslipPtYtd, setPayslipPtYtd] = useState(600);
  const [payslipEpf, setPayslipEpf] = useState(1280);
  const [payslipEpfYtd, setPayslipEpfYtd] = useState(4360);
  const [payslipGratuity, setPayslipGratuity] = useState(513);
  const [payslipGratuityYtd, setPayslipGratuityYtd] = useState(1026);

  const [payslipEmployerEpf, setPayslipEmployerEpf] = useState(1280);
  const [payslipEmployerEpfYtd, setPayslipEmployerEpfYtd] = useState(4360);
  const [payslipEmployerEsi, setPayslipEmployerEsi] = useState(347);
  const [payslipEmployerEsiYtd, setPayslipEmployerEsiYtd] = useState(1274);

  // Auto-recalculate payslip items when Basic changes
  const handlePayslipBasicChange = (val: number) => {
    setPayslipBasic(val);
    setPayslipHra(Math.round(val * 0.5));
    setPayslipEpf(Math.round(val * 0.12));
    setPayslipEmployerEpf(Math.round(val * 0.12));
    setPayslipGratuity(Math.round(val * 0.0481));
    setPayslipEsi(Math.round(val * 0.0075));
    setPayslipEmployerEsi(Math.round(val * 0.0325));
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
