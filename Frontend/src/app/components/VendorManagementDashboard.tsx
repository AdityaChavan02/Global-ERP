import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import {
  ArrowLeft,
  User,
  Search,
  Plus,
  Eye,
  FileText,
  CheckCircle,
  XCircle,
  Download,
  Building2,
  Clock,
  ChevronDown,
  X,
  Copy,
  Send,
  RefreshCcw,
  MapPin,
  ChevronRight,
  AlertTriangle,
  Shield,
  Briefcase,
  BarChart2,
  Wrench,
  ClipboardCheck,
  ExternalLink,
  Save,
  Pencil,
  MoreVertical,
  FileSpreadsheet,
  Mail,
} from "lucide-react";
import { getOnboardingVendors, sendVendorRegistrationLink, rejectVendor, approveVendor, resendVendorLink, updateVendorMaster, blacklistVendor, getMasterVendors, requestCorrectionFromVendor, getBlacklistedVendors } from "../services/procurementApi";
import { calculateCompletionPercentage, formatTimeSinceUpdate, isActivelyEditing } from "../services/workflowCalculations";
import { exportVendorsToExcel } from "../utils/vendorExcelGenerator";
import { storage } from "../../config/firebase";
import { getDownloadURL, listAll, ref } from "firebase/storage";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

// ─────────────────────────────────────────
// Types
// ─────────────────────────────────────────
interface VendorRegistration {
  id: string;
  submittedAt: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionType?: string;
  blacklistedAt?: string;
  blacklistedBy?: string;
  blacklistReason?: string;
  autoSubmittedAt?: string; // Track when form was auto-submitted due to expiration
  status: "Draft" | "Submitted" | "Approved" | "Rejected" | "Expired" | "Revisions Requested" | "Blacklisted" | "Pending Review" | "In Review";
  rejectionReason: string | null;
  companyProfile: any;
  bankDetails: any;
  natureOfBusiness: any;
  experience: any[];
  financial: any[];
  equipmentList: any[];
  personnel: any[];
  compliance: any;
  uploadedFiles?: any;
  documents?: any[];
  escalationMatrix?: any[];
  category?: string;
  deadline?: string;
  city?: string;
  vendorEmail?: string;
  vendorCompany?: string;
  registrationLink?: string;
  formToken?: string;
  procurementRemarks?: string;
  documentsUploaded?: number;
  totalDocuments?: number;
  completionPercentage?: number;
  lastUpdatedAt?: string;
}

interface MasterVendor {
  id: string;
  registrationRequestId?: string;
  vendorId: string;
  vendorName: string;
  vendorCategory: string;
  gstNumber: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  vendorType: string;
  city: string;
  fullData?: any;
}

interface VendorLinkRequest {
  vendorCompany: string;
  vendorEmail: string;
  deadline: string;
  includeNda?: boolean;
  includeBuilder?: boolean;
}

const complianceDisplayItems = [
  "PAN Copy",
  "GST Certificate",
  "Incorporation Certificate",
  "MSME Certificate",
  "Audited Financials",
  "Work Orders Attached",
  "ISO Certification",
  "Labour License",
  "EPF & ESIC Registration",
];

const legacyComplianceKeys: Record<string, string[]> = {
  "GST Certificate": ["gstRegistered"],
  "ISO Certification": ["isoApplicable"],
  "Labour License": ["labourLicense"],
  "EPF & ESIC Registration": ["epfRegistered"],
};

const getComplianceValue = (compliance: any, label: string) => {
  if (!compliance) return false;
  if (label in compliance) return !!compliance[label];
  return (legacyComplianceKeys[label] || []).some((key) => !!compliance[key]);
};

const getVendorUploadedFileName = (fileObj: any, item: string) =>
  typeof fileObj === "string" ? fileObj : fileObj?.name || fileObj?.filename || `${item}.pdf`;

const getVendorUploadedFileUrl = (fileObj: any) =>
  typeof fileObj === "string" && /^https?:\/\//i.test(fileObj)
    ? fileObj
    : fileObj?.downloadURL || fileObj?.fileUrl || fileObj?.url || fileObj?.data || "";

const normalizeDocumentKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

const documentLabelAliases: Record<string, string[]> = {
  "PAN Copy": ["PAN Card", "PAN"],
  "GST Certificate": ["GST Copy", "GST Registration", "GST"],
  "Audited Financials": ["Financial Statements (Audited)", "Financial Statements", "Audited Financial Statements"],
  "EPF & ESIC Registration": ["EPF / ESIC Registration", "EPF ESIC Registration", "EPF Registration", "ESIC Registration"],
};

const getVendorDocumentFile = (vendor: any, label: string) => {
  const labels = [label, ...(documentLabelAliases[label] || [])];
  const normalizedLabels = labels.map(normalizeDocumentKey);
  const uploadedFiles = vendor?.uploadedFiles || {};

  for (const candidate of labels) {
    if (uploadedFiles[candidate]) return uploadedFiles[candidate];
  }

  for (const [key, value] of Object.entries(uploadedFiles)) {
    const normalizedKey = normalizeDocumentKey(key);
    const fileText = [
      typeof value === "string" ? value : "",
      typeof value === "object" && value ? (value as any).name || "" : "",
      typeof value === "object" && value ? (value as any).filename || "" : "",
      typeof value === "object" && value ? (value as any).storagePath || "" : "",
      typeof value === "object" && value ? (value as any).downloadURL || "" : "",
    ].join(" ");
    const normalizedFileText = normalizeDocumentKey(fileText);
    if (normalizedLabels.some((item) => normalizedKey === item || normalizedFileText.includes(item))) {
      return value;
    }
  }

  const documentRow = (vendor?.documents || []).find((doc: any) => {
    const name = doc?.documentType?.documentName || doc?.documentName || "";
    const normalizedName = normalizeDocumentKey(name);
    return normalizedLabels.some((item) => normalizedName === item || normalizedName.includes(item));
  });

  return documentRow
    ? {
        name: documentRow.documentType?.documentName || documentRow.documentName || label,
        fileUrl: documentRow.fileUrl,
      }
    : null;
};

const getDocumentSlug = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const resolveVendorDocumentFromStorage = async (vendor: any, label: string) => {
  const slug = getDocumentSlug(label);
  const ownerId = vendor?.id || vendor?.registrationRequestId;
  if (!ownerId || !slug) return null;

  const folderCandidates = [
    `Procurement/Vendor Documents/${ownerId}/${slug}`,
    `procurement/vendor-documents/${ownerId}/${slug}`,
  ];

  for (const folder of folderCandidates) {
    try {
      const result = await listAll(ref(storage, folder));
      if (result.items.length > 0) {
        const fileRef = result.items[0];
        return {
          name: fileRef.name,
          downloadURL: await getDownloadURL(fileRef),
          storagePath: fileRef.fullPath,
        };
      }
    } catch (error) {
      console.warn(`Could not resolve vendor document from ${folder}:`, error);
    }
  }

  return null;
};

const openVendorDocument = (fileObj: any) => {
  const fileUrl = getVendorUploadedFileUrl(fileObj);
  if (!fileUrl) return false;

  const win = window.open();
  if (win) {
    win.document.write(`<iframe src="${fileUrl}" frameborder="0" style="border:0; top:0; left:0; bottom:0; right:0; width:100%; height:100%;" allowfullscreen></iframe>`);
  }
  return true;
};

const openVendorDocumentForLabel = async (vendor: any, label: string) => {
  const directFile = getVendorDocumentFile(vendor, label);
  if (openVendorDocument(directFile)) return;

  const win = window.open();
  const storageFile = await resolveVendorDocumentFromStorage(vendor, label);
  const fileUrl = getVendorUploadedFileUrl(storageFile);

  if (fileUrl && win) {
    win.document.write(`<iframe src="${fileUrl}" frameborder="0" style="border:0; top:0; left:0; bottom:0; right:0; width:100%; height:100%;" allowfullscreen></iframe>`);
    return;
  }

  win?.close();
  alert("No uploaded file is available for this document.");
};

const escalationDisplayRows = [
  { srNo: "A", department: "Owners" },
  { srNo: "B", department: "Director" },
  { srNo: "C", department: "Drawings" },
  { srNo: "D", department: "Technical Submittals" },
  { srNo: "E", department: "Billing / Payments" },
  { srNo: "F", department: "Commercials / Quotations" },
];

const normalizeEscalationMatrix = (rows?: any[]) =>
  escalationDisplayRows.map((baseRow, index) => ({
    ...baseRow,
    ...(Array.isArray(rows) ? rows[index] || {} : {}),
    srNo: Array.isArray(rows) ? rows[index]?.srNo || baseRow.srNo : baseRow.srNo,
    department: Array.isArray(rows) ? rows[index]?.department || baseRow.department : baseRow.department,
    nameOfPerson: Array.isArray(rows) ? rows[index]?.nameOfPerson || "" : "",
    designation: Array.isArray(rows) ? rows[index]?.designation || "" : "",
    emailId: Array.isArray(rows) ? rows[index]?.emailId || "" : "",
    mobileNo: Array.isArray(rows) ? rows[index]?.mobileNo || "" : "",
  }));

// ─────────────────────────────────────────
// Static Data
// ─────────────────────────────────────────

const ONBOARDING_SEED: VendorRegistration[] = [
  {
    id: "ov1", submittedAt: "2026-04-10", status: "Submitted", rejectionReason: null,
    companyProfile: { legalName: "Horizon Electrical Works", tradeName: "Horizon EW", contactPerson: "Ajay Mehta", mobile: "+91 99011 23456", email: "ajay@horizonew.in", orgType: "Private Limited", yearEstablished: "2018", pan: "AAJCH1234D", gstin: "27AAJCH1234D1Z5" },
    bankDetails: { bankName: "HDFC Bank", accountNumber: "50100123456789", ifscCode: "HDFC0001234", branch: "Andheri West" },
    natureOfBusiness: { primaryBusiness: "Electrical Contracting", subCategory: "LT/HT Installations", turnover: "₹4.2 Cr", employees: "85" },
    experience: [{ projectName: "Tata Motors Plant Electrification", clientName: "Tata Motors Ltd", value: "₹1.2 Cr", year: "2024" }],
    financial: [{ year: "2023-24", turnover: "₹4.2 Cr", netProfit: "₹38 L", netWorth: "₹92 L" }],
    equipmentList: [{ name: "Cable Laying Machine", qty: 2 }, { name: "Transformer Testing Kit", qty: 1 }],
    personnel: [{ name: "Ajay Mehta", role: "Director", qualification: "B.E. Electrical" }],
    compliance: { isoApplicable: true, labourLicense: true, epfRegistered: true, gstRegistered: true },
    category: "Electrical", deadline: "2026-06-15", city: "Mumbai", documentsUploaded: 5, totalDocuments: 8,
  },
  {
    id: "ov9", submittedAt: "2026-05-10", status: "Revisions Requested", rejectionReason: "GST number verification failed — GSTN portal shows mismatch. PAN card uploaded is blurred and illegible. Bank account IFSC code does not match stated branch. Vendor must resubmit corrected documentation.",
    companyProfile: { legalName: "Sterling Mechanical Works", tradeName: "Sterling Mech", contactPerson: "Kartik Desai", mobile: "+91 98234 11223", email: "kartik@sterlingmech.in", orgType: "LLP", yearEstablished: "2020", pan: "AACSM5678F", gstin: "24AACSM5678F1Z9" },
    bankDetails: { bankName: "HDFC Bank", accountNumber: "11223344556677", ifscCode: "HDFC9999999", branch: "Kothrud" },
    natureOfBusiness: { primaryBusiness: "Mechanical Fabrication", subCategory: "Industrial Equipment", turnover: "₹3.5 Cr", employees: "62" },
    experience: [{ projectName: "Bajaj Auto Fabrication Work", clientName: "Bajaj Auto", value: "₹1.8 Cr", year: "2025" }],
    financial: [{ year: "2023-24", turnover: "₹3.5 Cr", netProfit: "₹28 L", netWorth: "₹72 L" }],
    equipmentList: [{ name: "CNC Machine", qty: 2 }],
    personnel: [{ name: "Kartik Desai", role: "Managing Partner", qualification: "B.E. Mechanical" }],
    compliance: { isoApplicable: true, labourLicense: true, epfRegistered: true, gstRegistered: true },
    category: "Mechanical", deadline: "2026-06-20", city: "Pune", documentsUploaded: 6, totalDocuments: 8,
  },
  {
    id: "ov10", submittedAt: "2026-05-18", status: "Revisions Requested", rejectionReason: "PAN-GST name mismatch detected. Company legal name on PAN is 'BlueLine Plumbing & Co' but GST shows 'Blue Line Plumbing Services'. Financial statements are missing auditor signature and stamp. Please upload corrected and verified documents.",
    companyProfile: { legalName: "BlueLine Plumbing & Co", tradeName: "BlueLine", contactPerson: "Sunita Reddy", mobile: "+91 90123 45678", email: "sunita@blueline.com", orgType: "Partnership", yearEstablished: "2017", pan: "AABBL7890G", gstin: "36AABBL7890G1Z4" },
    bankDetails: { bankName: "Axis Bank", accountNumber: "77889900112233", ifscCode: "UTIB0001234", branch: "Banjara Hills" },
    natureOfBusiness: { primaryBusiness: "Plumbing Services", subCategory: "Commercial Plumbing", turnover: "₹2.9 Cr", employees: "48" },
    experience: [{ projectName: "Prestige Mall Plumbing", clientName: "Prestige Group", value: "₹95 L", year: "2024" }],
    financial: [{ year: "2023-24", turnover: "₹2.9 Cr", netProfit: "₹24 L", netWorth: "₹58 L" }],
    equipmentList: [{ name: "Pipe Threading Machine", qty: 3 }],
    personnel: [{ name: "Sunita Reddy", role: "Partner", qualification: "Diploma Plumbing" }],
    compliance: { isoApplicable: false, labourLicense: true, epfRegistered: true, gstRegistered: true },
    category: "Plumbing", deadline: "2026-07-05", city: "Hyderabad", documentsUploaded: 5, totalDocuments: 8,
  },
  {
    id: "ov2", submittedAt: "2026-04-22", status: "Draft", rejectionReason: null,
    companyProfile: { legalName: "Omkar Civil Builders", tradeName: "OCB", contactPerson: "Prashant Kadam", mobile: "+91 98712 34567", email: "prashant@omkarcivil.com", orgType: "Partnership", yearEstablished: "2015", pan: "AAVCP5678E", gstin: "24AAVCP5678E1Z9" },
    bankDetails: { bankName: "SBI", accountNumber: "32100098765432", ifscCode: "SBIN0009876", branch: "Kothrud" },
    natureOfBusiness: { primaryBusiness: "Civil Construction", subCategory: "Industrial Buildings", turnover: "₹7.8 Cr", employees: "210" },
    experience: [], financial: [], equipmentList: [], personnel: [], compliance: null,
    category: "Civil", deadline: "2026-06-30", city: "Pune", documentsUploaded: 2, totalDocuments: 8,
  },
  {
    id: "ov3", submittedAt: "2026-03-05", status: "Expired", rejectionReason: null,
    companyProfile: { legalName: "SwiftMech Technologies", tradeName: "SwiftMech", contactPerson: "Nisha Tiwari", mobile: "+91 90001 87654", email: "nisha@swiftmech.co.in", orgType: "LLP", yearEstablished: "2020", pan: "AAGSM3210F", gstin: "06AAGSM3210F1Z2" },
    bankDetails: { bankName: "ICICI Bank", accountNumber: "123456789012", ifscCode: "ICIC0004321", branch: "Cyber City" },
    natureOfBusiness: { primaryBusiness: "Mechanical Fabrication", subCategory: "Structural Steel", turnover: "₹2.1 Cr", employees: "45" },
    experience: [], financial: [], equipmentList: [], personnel: [], compliance: null,
    category: "Mechanical", deadline: "2026-04-30", city: "Gurugram", documentsUploaded: 6, totalDocuments: 8,
  },
  {
    id: "ov4", submittedAt: "2026-05-01", status: "Submitted", rejectionReason: null,
    companyProfile: { legalName: "PureAir Climate Control", tradeName: "PureAir", contactPerson: "Sandeep Kumar", mobile: "+91 97634 99001", email: "sandeep@pureair.in", orgType: "Private Limited", yearEstablished: "2019", pan: "AACPA7654G", gstin: "33AACPA7654G1Z7" },
    bankDetails: { bankName: "Axis Bank", accountNumber: "9876543210001", ifscCode: "UTIB0001234", branch: "Anna Nagar" },
    natureOfBusiness: { primaryBusiness: "HVAC Systems", subCategory: "Central AC & Ventilation", turnover: "₹5.6 Cr", employees: "120" },
    experience: [{ projectName: "Chennai Metro HVAC", clientName: "CMRL", value: "₹2.4 Cr", year: "2025" }],
    financial: [{ year: "2023-24", turnover: "₹5.6 Cr", netProfit: "₹52 L", netWorth: "₹1.1 Cr" }],
    equipmentList: [{ name: "Precision HVAC Analyzer", qty: 3 }],
    personnel: [{ name: "Sandeep Kumar", role: "CEO", qualification: "M.Tech Thermal" }],
    compliance: { isoApplicable: true, labourLicense: true, epfRegistered: true, gstRegistered: true },
    category: "HVAC", deadline: "2026-07-10", city: "Chennai", documentsUploaded: 7, totalDocuments: 8,
  },
  {
    id: "ov5", submittedAt: "2026-02-18", rejectedAt: "2026-02-25", rejectedBy: "Kavitha Rajan", rejectionType: "Documentation",
    status: "Rejected",
    rejectionReason: "Incomplete GST documentation and PAN verification failed. Financials submitted do not meet the minimum annual turnover threshold of ₹2 Cr as required per Procurement Policy 4.2(b). PAN card copy was illegible and unsigned.",
    companyProfile: { legalName: "Delta Pipe Systems", tradeName: "Delta Pipes", contactPerson: "Rajeev Iyer", mobile: "+91 99500 12345", email: "rajeev@deltapipes.com", orgType: "Sole Proprietorship", yearEstablished: "2022", pan: "AADDI9999B", gstin: "32AADDI9999B1Z1" },
    bankDetails: { bankName: "Canara Bank", accountNumber: "0987654321", ifscCode: "CNRB0001234", branch: "Kochi Main" },
    natureOfBusiness: { primaryBusiness: "Plumbing & Pipe Fitting", subCategory: "Industrial Plumbing", turnover: "₹0.8 Cr", employees: "18" },
    experience: [], financial: [{ year: "2023-24", turnover: "₹0.8 Cr", netProfit: "₹4 L", netWorth: "₹12 L" }],
    equipmentList: [], personnel: [], compliance: null,
    category: "Plumbing", deadline: "2026-03-31", city: "Kochi", documentsUploaded: 3, totalDocuments: 8,
  },
  {
    id: "ov6", submittedAt: "2026-01-30", rejectedAt: "2026-02-10", rejectedBy: "Arjun Pillai", rejectionType: "Background Check",
    status: "Rejected",
    rejectionReason: "Vendor failed mandatory background verification. One director (Mr. Ramesh Nair, DIN: 07654321) is listed as a defaulter in the CIBIL commercial credit registry. Additionally, the company has two pending arbitration cases filed by a prior client — NTPC Ltd — as per court records dated Jan 2026.",
    companyProfile: { legalName: "FastBuild Materials", tradeName: "FastBuild", contactPerson: "Sanjay Verma", mobile: "+91 98001 77654", email: "sanjay@fastbuild.in", orgType: "Private Limited", yearEstablished: "2016", pan: "AAFBM7777C", gstin: "07AAFBM7777C1Z8" },
    bankDetails: { bankName: "Punjab National Bank", accountNumber: "1234500006789", ifscCode: "PUNB0001234", branch: "Connaught Place" },
    natureOfBusiness: { primaryBusiness: "Construction Materials", subCategory: "Cement & Steel Trading", turnover: "₹12.4 Cr", employees: "64" },
    experience: [{ projectName: "DDA Housing Project Supply", clientName: "DDA", value: "₹3.1 Cr", year: "2023" }],
    financial: [{ year: "2023-24", turnover: "₹12.4 Cr", netProfit: "₹78 L", netWorth: "₹2.3 Cr" }],
    equipmentList: [], personnel: [{ name: "Sanjay Verma", role: "MD", qualification: "B.Com" }],
    compliance: null,
    category: "Materials", deadline: "2026-02-28", city: "Delhi", documentsUploaded: 4, totalDocuments: 8,
  },
  {
    id: "ov7", submittedAt: "2026-03-12", rejectedAt: "2026-03-22", rejectedBy: "Kavitha Rajan", rejectionType: "Technical",
    status: "Rejected",
    rejectionReason: "Vendor does not meet minimum technical capability requirements. No valid ISO 9001:2015 certification submitted. Equipment list does not include mandatory calibrated testing instruments as per Technical Annexure B of the vendor registration policy. Site inspection conducted on 18-Mar-2026 found capacity mismatch with declared capabilities.",
    companyProfile: { legalName: "Greenfield HVAC Solutions", tradeName: "Greenfield HVAC", contactPerson: "Divya Krishnan", mobile: "+91 90001 44322", email: "divya@greenfieldh.in", orgType: "LLP", yearEstablished: "2021", pan: "AABCG4321H", gstin: "29AABCG4321H1Z3" },
    bankDetails: { bankName: "Kotak Mahindra Bank", accountNumber: "9988776655", ifscCode: "KKBK0001234", branch: "Indiranagar" },
    natureOfBusiness: { primaryBusiness: "HVAC Engineering", subCategory: "Chiller Plant Systems", turnover: "₹3.2 Cr", employees: "38" },
    experience: [], financial: [{ year: "2023-24", turnover: "₹3.2 Cr", netProfit: "₹22 L", netWorth: "₹65 L" }],
    equipmentList: [{ name: "Basic HVAC Tools", qty: 5 }], personnel: [], compliance: null,
    category: "HVAC", deadline: "2026-04-15", city: "Bengaluru", documentsUploaded: 5, totalDocuments: 8,
  },
  {
    id: "ov8", submittedAt: "2026-04-05", rejectedAt: "2026-04-18", rejectedBy: "Arjun Pillai", rejectionType: "Compliance",
    status: "Rejected",
    rejectionReason: "Vendor is not registered under EPF/ESIC as mandatorily required for contractors with 20+ employees. Labour license has expired (expired on 31-Dec-2025). GST returns for Q3 2025-26 not filed — confirmed via GSTN portal. Compliance declaration submitted contains false declarations and will be escalated to the Legal team.",
    companyProfile: { legalName: "Vijay Construction Co", tradeName: "VCC", contactPerson: "Vijay Patil", mobile: "+91 99321 54321", email: "vijay@vcc.in", orgType: "Proprietorship", yearEstablished: "2014", pan: "AABVP9876J", gstin: "24AABVP9876J1Z7" },
    bankDetails: { bankName: "Bank of Baroda", accountNumber: "1122334455667", ifscCode: "BARB0001234", branch: "Nashik Road" },
    natureOfBusiness: { primaryBusiness: "Civil Construction", subCategory: "RCC Structures", turnover: "₹9.1 Cr", employees: "185" },
    experience: [{ projectName: "Nashik Industrial Estate Phase 2", clientName: "MIDC", value: "₹4.5 Cr", year: "2024" }],
    financial: [{ year: "2023-24", turnover: "₹9.1 Cr", netProfit: "₹56 L", netWorth: "₹1.8 Cr" }],
    equipmentList: [{ name: "Tower Crane", qty: 1 }, { name: "Concrete Mixer", qty: 4 }],
    personnel: [{ name: "Vijay Patil", role: "Proprietor", qualification: "Diploma Civil" }],
    compliance: null,
    category: "Civil", deadline: "2026-05-01", city: "Nashik", documentsUploaded: 4, totalDocuments: 8,
  },
];

// ─────────────────────────────────────────
// Utility
// ─────────────────────────────────────────
const fmt = (d: string) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "N/A";

// ─────────────────────────────────────────
// Document Viewer Modal
// ─────────────────────────────────────────
const DOCS = [
  { name: "GST Certificate", type: "PDF" },
  { name: "PAN Card", type: "PDF" },
  { name: "ISO Certificate", type: "PDF" },
  { name: "Financial Statements (Audited)", type: "PDF" },
  { name: "Labour License", type: "PDF" },
  { name: "EPF / ESIC Registration", type: "PDF" },
];

function DocumentViewerModal({ open, onClose, vendorName, vendor, onViewDocument }: { open: boolean; onClose: () => void; vendorName: string, vendor?: any, onViewDocument?: (label: string) => void }) {
  if (!open) return null;
  
  const complianceItems = vendor?.compliance || {};
  const uploadedFiles = vendor?.uploadedFiles || {};
  
  const attachedItems = Array.from(new Set([
    ...Object.keys(complianceItems).filter(key => complianceItems[key] === true || complianceItems[key] === "Attached"),
    ...Object.keys(uploadedFiles).filter(key => getVendorUploadedFileUrl(uploadedFiles[key])),
  ]));
  
  const handleView = (item: string) => {
    if (onViewDocument) {
      onViewDocument(item);
      return;
    }
    const fileObj = uploadedFiles[item];
    if (!openVendorDocument(fileObj)) {
      alert("Document View: Currently using mock files or file data not found.");
    }
  };

  const handleDownload = (item: string) => {
    const fileObj = uploadedFiles[item];
    const fileUrl = getVendorUploadedFileUrl(fileObj);
    if (fileUrl) {
      const a = document.createElement("a");
      a.href = fileUrl;
      a.download = getVendorUploadedFileName(fileObj, item);
      a.click();
    } else {
      alert("Document Download: Currently using mock files or file data not found.");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[400] flex items-center justify-center p-6" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 bg-[#010073] rounded-t-lg">
          <div>
            <h3 className="text-sm font-semibold text-white">Document Viewer</h3>
            <p className="text-[11px] text-blue-300 mt-0.5">{vendorName}</p>
          </div>
          <button onClick={onClose} className="text-white/60 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-2 max-h-[60vh] overflow-y-auto">
          {attachedItems.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">No documents attached.</p>
          ) : (
            attachedItems.map((itemName) => (
              <div key={itemName} className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 hover:bg-gray-100 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-red-100 rounded flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-red-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-800">{itemName}</p>
                    <p className="text-[11px] text-gray-400">{getVendorUploadedFileName(uploadedFiles[itemName], itemName)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleView(itemName)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors">
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                  <button onClick={() => handleDownload(itemName)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors">
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="px-5 pb-4 flex justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

const VendorDetailSection = ({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) => (
  <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
    <div className="flex items-center gap-2.5 px-5 py-3.5 bg-[#010073]/5 border-b border-gray-200">
      <div className="w-7 h-7 rounded bg-[#010073]/10 flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5 text-[#010073]" />
      </div>
      <h3 className="text-[11px] font-bold text-[#010073] uppercase tracking-wider">{title}</h3>
    </div>
    <div className="p-5">{children}</div>
  </div>
);

const VendorDetailField = ({ label, value, span = false, action }: { label: string; value?: string; span?: boolean; action?: React.ReactNode }) => (
  <div className={span ? "col-span-2" : ""}>
    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">{label}</p>
    <div className="flex items-center gap-2">
      <p className="text-sm text-gray-900 font-medium">{value || "—"}</p>
      {action}
    </div>
  </div>
);

function VendorDetailContent({ vendor, bankNote, gstAction, onViewDocument }: { vendor: VendorRegistration; bankNote?: React.ReactNode; gstAction?: React.ReactNode; onViewDocument?: (label: string) => void }) {
  const businessCategories = [
    { label: "Civil Contractor", value: vendor.natureOfBusiness?.civilContractor },
    { label: "Subcontractor", value: vendor.natureOfBusiness?.subcontractor },
    { label: "Material Supplier", value: vendor.natureOfBusiness?.materialSupplier },
    { label: "Equipment", value: vendor.natureOfBusiness?.equipment },
    { label: "Consultant", value: vendor.natureOfBusiness?.consultant },
    { label: "Service Provider", value: vendor.natureOfBusiness?.serviceProvider },
    { label: "Supplier", value: vendor.natureOfBusiness?.supplier },
  ];

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <VendorDetailSection icon={Building2} title="Company Profile">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
            <VendorDetailField label="Legal Name" value={vendor.companyProfile?.legalName} />
            <VendorDetailField label="Trade Name" value={vendor.companyProfile?.tradeName} />
            <VendorDetailField label="Organisation Type" value={vendor.companyProfile?.orgType} />
            <VendorDetailField label="Year Established" value={vendor.companyProfile?.yearEstablished} />
            <VendorDetailField label="Contact Person" value={vendor.companyProfile?.contactPerson} />
            <VendorDetailField label="Designation" value={vendor.companyProfile?.designation} />
            <VendorDetailField label="Mobile" value={vendor.companyProfile?.mobile} />
            <VendorDetailField label="Email" value={vendor.companyProfile?.email} />
            <VendorDetailField label="Website" value={vendor.companyProfile?.website} />
            <VendorDetailField label="PAN Number" value={vendor.companyProfile?.pan} />
            <VendorDetailField label="GSTIN" value={vendor.companyProfile?.gstin} action={gstAction} />
            <VendorDetailField label="CIN" value={vendor.companyProfile?.cin} />
            <VendorDetailField label="Udyam / MSME No." value={vendor.companyProfile?.udyam} />
            <VendorDetailField label="EPF Registration No." value={vendor.companyProfile?.epf} />
            <VendorDetailField label="ESIC Registration No." value={vendor.companyProfile?.esic} />
            <VendorDetailField label="Vendor Category" value={vendor.category} />
            <VendorDetailField label="City / Location" value={vendor.city} />
            <VendorDetailField label="Submission Deadline" value={vendor.deadline} />
            <VendorDetailField span label="Registered Address" value={vendor.companyProfile?.registeredAddress} />
            <VendorDetailField span label="Corporate Address" value={vendor.companyProfile?.corporateAddress} />
          </div>
        </VendorDetailSection>

        <VendorDetailSection icon={Briefcase} title="Bank Details">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
            <VendorDetailField label="Bank Name" value={vendor.bankDetails?.bankName} />
            <VendorDetailField label="Branch" value={vendor.bankDetails?.branch} />
            <VendorDetailField label="Account Name" value={vendor.bankDetails?.accountName} />
            <VendorDetailField label="Account Number" value={vendor.bankDetails?.accountNumber} />
            <VendorDetailField label="IFSC Code" value={vendor.bankDetails?.ifscCode} />
            <VendorDetailField label="MICR Code" value={vendor.bankDetails?.micrCode} />
            <VendorDetailField label="Cancelled Cheque Submitted" value={vendor.bankDetails?.cancelledCheque ? "Yes" : "No"} />
          </div>
          {bankNote && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <p className="text-[11px] text-amber-700 font-semibold flex items-center gap-1.5">{bankNote}</p>
            </div>
          )}
        </VendorDetailSection>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <VendorDetailSection icon={BarChart2} title="Nature of Business">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {businessCategories.map((item) => (
              <div key={item.label} className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <p className="text-[10px] text-gray-400 uppercase tracking-wide font-bold">{item.label}</p>
                <p className="text-sm text-gray-900 mt-1 font-semibold">{item.value ? 'Yes' : 'No'}</p>
              </div>
            ))}
          </div>
        </VendorDetailSection>

        <VendorDetailSection icon={BarChart2} title="Financial Details">
          {vendor.financial && vendor.financial.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    {['Financial Year', 'Turnover', 'Net Profit', 'CA Certified'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-200">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vendor.financial.map((f: any, i: number) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="px-3 py-2.5 text-sm font-medium text-gray-800">{f.year || `Year ${i + 1}`}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-700">{f.turnover || '—'}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-700">{f.netProfit || '—'}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-700">{f.caCertified || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-6"><p className="text-sm text-gray-400">No financial records submitted</p></div>
          )}
        </VendorDetailSection>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <VendorDetailSection icon={Briefcase} title="Experience Details">
          {vendor.experience && vendor.experience.length > 0 ? (
            <div className="space-y-3">
              {vendor.experience.map((exp: any, i: number) => (
                <div key={i} className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
                  <p className="text-sm font-semibold text-gray-900">{exp.projectName || 'Project'}</p>
                  <div className="mt-2 grid gap-2 text-sm text-gray-700">
                    <div><span className="font-semibold">Client:</span> {exp.clientName || '—'}</div>
                    <div><span className="font-semibold">Location:</span> {exp.location || '—'}</div>
                    <div><span className="font-semibold">Description:</span> {exp.workDescription || '—'}</div>
                    <div className="flex flex-wrap gap-4 pt-1 text-xs text-gray-500">
                      <span>Contract: {exp.contractValue || '—'}</span>
                      <span>Year: {exp.year || '—'}</span>
                      <span>Status: {exp.completionStatus || '—'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 text-sm text-gray-400">No experience records submitted</div>
          )}
        </VendorDetailSection>

        <VendorDetailSection icon={Wrench} title="Technical Capability">
          {vendor.equipmentList && vendor.equipmentList.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    {['Equipment / Machinery', 'Capacity / Specification', 'Quantity', 'Owned / Hired'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-200">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vendor.equipmentList.map((eq: any, i: number) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="px-3 py-2.5 text-sm text-gray-800">{eq.name || '—'}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-700">{eq.capacity || '—'}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-700">{eq.quantity || '—'}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-700">{eq.ownedHired || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-6 text-sm text-gray-400">No equipment details submitted</div>
          )}
          {vendor.personnel && vendor.personnel.length > 0 && (
            <div className="mt-4">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Key Personnel</p>
              {vendor.personnel.map((p: any, i: number) => (
                <div key={i} className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#010073]/10 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5 text-[#010073]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{p.designation || '—'}</p>
                    <p className="text-xs text-gray-500">{p.qualification || '—'} · {p.experience || '—'} yrs</p>
                    <p className="text-xs text-gray-500">{p.certification || '—'}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </VendorDetailSection>
      </div>

      <VendorDetailSection icon={ClipboardCheck} title="Compliance & Declaration">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {complianceDisplayItems.map((label) => {
            const uploadedFile = getVendorDocumentFile(vendor, label);
            const canView = !!getVendorUploadedFileUrl(uploadedFile);
            const val = getComplianceValue(vendor.compliance, label) || canView;
            return (
              <div key={label} className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${val ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
                {val ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold ${val ? 'text-emerald-700' : 'text-red-600'}`}>{label}</p>
                  {canView && (
                    <p className="text-[10px] text-gray-500 truncate mt-0.5" title={getVendorUploadedFileName(uploadedFile, label)}>
                      {getVendorUploadedFileName(uploadedFile, label)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onViewDocument ? onViewDocument(label) : openVendorDocumentForLabel(vendor, label)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                  title={canView ? `View ${label}` : "Search Storage and view"}
                >
                  <Eye className="w-3 h-3" />
                  View
                </button>
              </div>
            );
          })}
        </div>
        {!vendor.compliance && (
          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-xs text-red-700 font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              No compliance declaration was submitted by this vendor.
            </p>
          </div>
        )}
      </VendorDetailSection>

      <VendorDetailSection icon={User} title="Business Escalation Matrix">
        {vendor.escalationMatrix && vendor.escalationMatrix.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  {['Sr.', 'Department', 'Name', 'Designation', 'Email', 'Mobile'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-200">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vendor.escalationMatrix.map((row: any, i: number) => (
                  <tr key={`${row.srNo || i}-${row.department || i}`} className="border-b border-gray-100">
                    <td className="px-3 py-2.5 text-sm font-bold text-[#010073]">{row.srNo || '—'}</td>
                    <td className="px-3 py-2.5 text-sm font-semibold text-gray-800">{row.department || '—'}</td>
                    <td className="px-3 py-2.5 text-sm text-gray-700">{row.nameOfPerson || '—'}</td>
                    <td className="px-3 py-2.5 text-sm text-gray-700">{row.designation || '—'}</td>
                    <td className="px-3 py-2.5 text-sm text-gray-700">{row.emailId || '—'}</td>
                    <td className="px-3 py-2.5 text-sm text-gray-700">{row.mobileNo || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-6 text-sm text-gray-400">No escalation contacts submitted</div>
        )}
      </VendorDetailSection>

      <VendorDetailSection icon={FileText} title="Non-Disclosure Agreement (NDA)">
        {(() => {
          const ndaFile = getVendorDocumentFile(vendor, "NDA");
          const canView = !!getVendorUploadedFileUrl(ndaFile);
          return (
            <div className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${canView ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
              {canView ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <FileText className="w-4 h-4 text-gray-400 shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-semibold ${canView ? 'text-emerald-700' : 'text-gray-600'}`}>Signed NDA Document</p>
                {canView ? (
                  <p className="text-[10px] text-gray-500 truncate mt-0.5" title={getVendorUploadedFileName(ndaFile, "NDA")}>
                    {getVendorUploadedFileName(ndaFile, "NDA")}
                  </p>
                ) : (
                  <p className="text-[10px] text-gray-400 truncate mt-0.5">No NDA document uploaded</p>
                )}
              </div>
              {canView && (
                <button
                  type="button"
                  onClick={() => onViewDocument ? onViewDocument("NDA") : openVendorDocumentForLabel(vendor, "NDA")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                  title="View NDA"
                >
                  <Eye className="w-3 h-3" />
                  View
                </button>
              )}
            </div>
          );
        })()}
      </VendorDetailSection>
    </>
  );
}
// ─────────────────────────────────────────
// GST Verification Flow
// ─────────────────────────────────────────
function GstVerificationFlow({ vendor }: { vendor?: any }) {
  const gstin = vendor?.companyProfile?.gstin;
  const [state, setState] = useState<'idle' | 'captcha_loading' | 'captcha_ready' | 'verifying' | 'success' | 'error'>('idle');
  const [captchaImg, setCaptchaImg] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [gstData, setGstData] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const compareField = (formValue?: string, gstValue?: string) => {
    if (!formValue || !gstValue) return null;
    const fv = formValue.toLowerCase().replace(/[^a-z0-9]/g, '');
    const gv = gstValue.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (fv === gv) return 'match';
    if (fv.includes(gv) || gv.includes(fv)) return 'partial';
    return 'mismatch';
  };

  const renderComparison = (label: string, formValue?: string, gstValue?: string) => {
    const matchType = compareField(formValue, gstValue);
    return (
      <div className="col-span-2 sm:col-span-1">
        <div className="flex items-center gap-2 mb-1">
          <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">{label}</p>
          {matchType === 'match' && <span className="text-[10px] text-green-600 font-bold uppercase tracking-wider flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Match</span>}
          {matchType === 'partial' && <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Partial Match</span>}
          {matchType === 'mismatch' && <span className="text-[10px] text-red-600 font-bold uppercase tracking-wider flex items-center gap-1"><XCircle className="w-3 h-3"/> Mismatch</span>}
        </div>
        <p className="text-sm text-gray-900 font-medium">{gstValue || '—'}</p>
      </div>
    );
  };

  const fetchCaptcha = async () => {
    setState('captcha_loading');
    setErrorMsg('');
    try {
      const res = await fetch('http://localhost:8000/api/gst/captcha');
      if (!res.ok) throw new Error('Failed to fetch CAPTCHA');
      const data = await res.json();
      setSessionId(data.session_id);
      setCaptchaImg(data.captcha_base64);
      setState('captcha_ready');
    } catch (e: any) {
      setErrorMsg(e.message);
      setState('error');
    }
  };

  const verifyGst = async () => {
    if (!captchaInput) return;
    setState('verifying');
    setErrorMsg('');
    try {
      const res = await fetch('http://localhost:8000/api/gst/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, gstin, captcha: captchaInput })
      });
      const data = await res.json();
      if (!res.ok || data.status === 'error') {
        throw new Error(data.message || data.detail || 'Verification failed');
      }
      setGstData(data.data);
      setState('success');
    } catch (e: any) {
      setErrorMsg(e.message);
      if (e.message.toLowerCase().includes('captcha')) {
        // If invalid captcha, fetch a new one
        fetchCaptcha();
      } else {
        setState('error');
      }
    }
  };

  if (!gstin) return null;

  return (
    <>
      <button 
        onClick={fetchCaptcha}
        className="flex items-center gap-1.5 px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded text-xs font-semibold hover:bg-blue-100 transition-colors"
      >
        <Shield className="w-3 h-3" />
        Verify GSTIN
      </button>

      {/* CAPTCHA Modal */}
      {(state === 'captcha_loading' || state === 'captcha_ready' || state === 'verifying' || state === 'error') && !gstData && (
        <div className="fixed inset-0 bg-black/50 z-[400] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-sm w-full overflow-hidden">
            <div className="bg-[#010073] text-white px-4 py-3 flex justify-between items-center">
              <h3 className="font-semibold text-sm flex items-center gap-2"><Shield className="w-4 h-4"/> GST Verification</h3>
              <button onClick={() => setState('idle')} className="text-white/70 hover:text-white"><X className="w-4 h-4"/></button>
            </div>
            <div className="p-5 flex flex-col items-center">
              <p className="text-sm text-gray-600 text-center mb-4">Please solve the CAPTCHA to fetch details for GSTIN <strong className="text-gray-900">{gstin}</strong> from the GST Portal.</p>
              
              {state === 'captcha_loading' ? (
                <div className="h-12 flex items-center justify-center text-sm text-gray-500">Loading CAPTCHA...</div>
              ) : captchaImg ? (
                <img src={captchaImg} alt="CAPTCHA" className="border border-gray-300 rounded mb-4 max-w-full" />
              ) : null}

              {errorMsg && <p className="text-xs text-red-600 mb-3 bg-red-50 p-2 rounded w-full text-center">{errorMsg}</p>}

              <input 
                type="text" 
                value={captchaInput}
                onChange={(e) => setCaptchaInput(e.target.value)}
                placeholder="Enter text from image" 
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm mb-4 text-center tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={state === 'verifying' || state === 'captcha_loading'}
                onKeyDown={(e) => e.key === 'Enter' && verifyGst()}
              />

              <button 
                onClick={verifyGst}
                disabled={!captchaInput || state === 'verifying'}
                className="w-full bg-[#010073] text-white rounded py-2 text-sm font-semibold hover:bg-blue-900 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {state === 'verifying' && <RefreshCcw className="w-4 h-4 animate-spin" />}
                {state === 'verifying' ? 'Verifying...' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Details Modal (Right Pane) */}
      {state === 'success' && gstData && (
        <div className="fixed top-0 right-0 h-full w-[52%] bg-white z-[300] shadow-2xl flex flex-col border-l border-gray-200 animate-in slide-in-from-right duration-300">
          <div className="bg-[#0dc74b] text-white px-5 py-4 flex justify-between items-center shrink-0">
            <h3 className="font-semibold flex items-center gap-2"><CheckCircle className="w-5 h-5"/> GST Details Verified</h3>
            <button onClick={() => setState('idle')} className="text-white/80 hover:text-white"><X className="w-5 h-5"/></button>
          </div>
          
          <div className="p-6 overflow-y-auto bg-gray-50 flex-1">
            <div className="bg-white rounded-lg border border-gray-200 p-5 mb-5 shadow-sm">
              <h4 className="text-xs font-bold text-gray-500 uppercase mb-4 border-b pb-2">Taxpayer Details Comparison</h4>
              <div className="grid grid-cols-2 gap-y-5 gap-x-6">
                {renderComparison('GSTIN', vendor?.companyProfile?.gstin, gstData.details?.gstin)}
                {renderComparison('PAN', vendor?.companyProfile?.pan, gstData.details?.gstin?.substring(2, 12))}
                {renderComparison('Legal Name', vendor?.companyProfile?.legalName, gstData.details?.lgnm)}
                {renderComparison('Trade Name', vendor?.companyProfile?.tradeName, gstData.details?.tradeNam)}
                {renderComparison('Organization Type', vendor?.companyProfile?.orgType, gstData.details?.ctb)}
                {renderComparison('Registered Address', vendor?.companyProfile?.registeredAddress, gstData.details?.pradr?.adr)}
                
                <div className="col-span-2 sm:col-span-1">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Status</p>
                  </div>
                  <p className={`text-sm font-semibold ${gstData.details?.sts === 'Active' ? 'text-green-600' : 'text-red-600'}`}>
                    {gstData.details?.sts || '—'}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Registration Date</p>
                  </div>
                  <p className="text-sm text-gray-900 font-medium">{gstData.details?.rgdt || '—'}</p>
                </div>
              </div>
            </div>

              {gstData.filing_frequency && gstData.filing_frequency.length > 0 && (
                <div className="bg-white rounded border border-gray-200 p-4 mb-4 shadow-sm">
                  <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 border-b pb-2">Filing Frequency</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {gstData.filing_frequency.map((f: any, i: number) => (
                      <div key={i} className="bg-gray-50 p-2 rounded border border-gray-100 text-center">
                        <p className="text-[10px] text-gray-500 uppercase">{f.quarter}</p>
                        <p className="text-xs font-semibold text-blue-800">{f.frequency}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      )}
    </>
  );
}

// ──────────────────────────────────────────────
// Editable field helpers for Master Vendor Detail
// ──────────────────────────────────────────────

function VRFReviewScreen({ vendor, onClose }: { vendor: VendorRegistration; onClose: () => void }) {
  const [showDocViewer, setShowDocViewer] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewDocName, setPreviewDocName] = useState<string>("");
  const [loadingDoc, setLoadingDoc] = useState<string | null>(null);

  const complianceItems = vendor?.compliance || {};
  const uploadedFiles = vendor?.uploadedFiles || {};

  const attachedItems = Array.from(new Set([
    ...Object.keys(complianceItems).filter(key => complianceItems[key] === true || complianceItems[key] === "Attached"),
    ...Object.keys(uploadedFiles).filter(key => getVendorUploadedFileUrl(uploadedFiles[key])),
  ]));

  const handleViewInPane = async (itemName: string) => {
    setLoadingDoc(itemName);
    const directFile = getVendorDocumentFile(vendor, itemName);
    const directUrl = getVendorUploadedFileUrl(directFile);
    if (directUrl) {
      setPreviewUrl(directUrl);
      setPreviewDocName(getVendorUploadedFileName(directFile, itemName));
      setLoadingDoc(null);
      return;
    }
    try {
      const storageFile = await resolveVendorDocumentFromStorage(vendor, itemName);
      const storageUrl = getVendorUploadedFileUrl(storageFile);
      if (storageUrl) {
        setPreviewUrl(storageUrl);
        setPreviewDocName(getVendorUploadedFileName(storageFile, itemName));
        setLoadingDoc(null);
        return;
      }
    } catch (err) {
      console.warn("Failed to resolve document from storage:", err);
    }
    setLoadingDoc(null);
    setPreviewUrl("__NOT_FOUND__");
    setPreviewDocName(itemName);
  };

  const handleDownloadFromPane = (itemName: string) => {
    const fileObj = uploadedFiles[itemName] || getVendorDocumentFile(vendor, itemName);
    const fileUrl = getVendorUploadedFileUrl(fileObj);
    if (fileUrl) {
      const a = document.createElement("a");
      a.href = fileUrl;
      a.download = getVendorUploadedFileName(fileObj, itemName);
      a.click();
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-[299]" onClick={onClose} />

      <div className="fixed top-0 left-0 h-full w-[48%] min-w-[420px] max-w-[760px] bg-white z-[300] flex flex-col overflow-hidden shadow-2xl border-r border-gray-200">
        <div className="bg-[#010073] text-white shrink-0">
          <div className="px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={onClose} className="flex items-center gap-2 text-sm text-blue-300 hover:text-white transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <div className="w-px h-5 bg-blue-700" />
              <div>
                <h1 className="text-sm font-bold">Vendor Registration Form — Review</h1>
                <p className="text-[11px] text-blue-300 mt-0.5">VRF-{vendor.id.toUpperCase()} · Read-Only Audit View</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setShowDocViewer((v) => !v); if (!showDocViewer) { setPreviewUrl(null); setPreviewDocName(""); } }}
                className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-md text-xs font-semibold transition-colors ${showDocViewer ? "bg-white text-[#010073] border-white hover:bg-blue-50" : "bg-white/10 border-white/20 text-white hover:bg-white/20"}`}
              >
                <FileText className="w-3.5 h-3.5" />
                {showDocViewer ? "Hide Docs" : "Docs"}
              </button>
              <button onClick={onClose} className="text-white/60 hover:text-white transition-colors p-1.5 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="bg-gray-100 border-b border-gray-200 shrink-0">
          <div className="px-5 py-2 flex items-center gap-2 text-xs text-gray-500">
            <span>Procurement</span>
            <ChevronRight className="w-3 h-3" />
            <span>Rejected Vendor History</span>
            <ChevronRight className="w-3 h-3" />
            <span className="font-semibold text-gray-700 truncate">{vendor.companyProfile?.legalName}</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-gray-50">
          <div className="px-5 py-5 space-y-4">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-red-100 border border-red-200 flex items-center justify-center shrink-0">
                  <XCircle className="w-4.5 h-4.5 text-red-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-600 text-white text-[10px] font-bold rounded-full uppercase tracking-wide">
                      <XCircle className="w-3 h-3" />
                      Rejected
                    </span>
                    {vendor.rejectionType && (
                      <span className="text-[10px] font-bold text-red-600 bg-red-100 px-2.5 py-1 rounded border border-red-200 uppercase tracking-wide">
                        {vendor.rejectionType} Issue
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <p className="text-[10px] font-bold text-red-400 uppercase tracking-wide">Rejected Date</p>
                      <p className="text-sm font-semibold text-red-800 mt-0.5">{fmt(vendor.rejectedAt || vendor.submittedAt)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-red-400 uppercase tracking-wide">Rejected By</p>
                      <p className="text-sm font-semibold text-red-800 mt-0.5">{vendor.rejectedBy || "Procurement Team"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-red-400 uppercase tracking-wide">Submission Date</p>
                      <p className="text-sm font-semibold text-red-800 mt-0.5">{fmt(vendor.submittedAt)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-red-400 uppercase tracking-wide">VRF Reference</p>
                      <p className="text-sm font-semibold text-red-800 mt-0.5">VRF-{vendor.id.toUpperCase()}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-red-400 uppercase tracking-wide mb-1">Detailed Rejection Reason</p>
                    <p className="text-sm text-red-800 leading-relaxed">{vendor.rejectionReason || "No reason provided."}</p>
                  </div>
                </div>
              </div>
            </div>
            <VendorDetailContent
              vendor={vendor}
              gstAction={<GstVerificationFlow vendor={vendor} />}
              onViewDocument={handleViewInPane}
              bankNote={
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Bank account verification was not completed due to rejection before final stage.
                </>
              }
            />
          </div>
        </div>

        <div className="bg-white border-t border-gray-200 shrink-0">
          <div className="px-5 py-3 flex items-center justify-between">
            <p className="text-xs text-gray-400 truncate mr-3">VRF-{vendor.id.toUpperCase()} · Read-only</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => { setShowDocViewer((v) => !v); if (!showDocViewer) { setPreviewUrl(null); setPreviewDocName(""); } }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#010073] border border-[#010073]/30 rounded-md hover:bg-[#010073]/5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Documents
              </button>
              <button onClick={onClose} className="px-4 py-2 bg-[#010073] text-white rounded-md text-xs font-semibold hover:bg-[#01006a] transition-colors">
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {previewUrl && (
        <div className="fixed top-0 right-0 h-full w-[52%] bg-gray-50 z-[300] flex flex-col shadow-2xl border-l border-gray-200 animate-in slide-in-from-right duration-300">
          <div className="bg-white border-b border-gray-200 px-5 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-50 rounded flex items-center justify-center text-blue-600">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{previewDocName}</h3>
                <p className="text-xs text-gray-500">Document Preview</p>
              </div>
            </div>
            <button onClick={() => { setPreviewUrl(null); setPreviewDocName(""); }} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 p-0">
            {previewUrl === "__NOT_FOUND__" ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400">
                <FileText className="w-12 h-12 mb-3 text-gray-300" />
                <p>Document not found or inaccessible.</p>
              </div>
            ) : (
              <iframe src={previewUrl} className="w-full h-full border-0" title={previewDocName} />
            )}
          </div>
        </div>
      )}

      <DocumentViewerModal
        open={showDocViewer}
        onClose={() => setShowDocViewer(false)}
        vendorName={vendor.companyProfile?.legalName || "Vendor"}
        vendor={vendor}
        onViewDocument={handleViewInPane}
      />
    </>
  );
}

// ─────────────────────────────────────────
// Editable field helpers for Master Vendor Detail
// ─────────────────────────────────────────
const editInputCls = "w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/30 focus:border-[#010073] bg-white transition-colors";

function EditableField({ label, value, isEdit, onChange, type = "text" }: {
  label: string; value: string; isEdit: boolean; onChange: (v: string) => void; type?: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">{label}</p>
      {isEdit ? (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={editInputCls} />
      ) : (
        <p className="text-sm text-gray-900 font-medium">{value || "—"}</p>
      )}
    </div>
  );
}

function EditableTextarea({ label, value, isEdit, onChange }: {
  label: string; value: string; isEdit: boolean; onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">{label}</p>
      {isEdit ? (
        <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} className={`${editInputCls} resize-none`} />
      ) : (
        <p className="text-sm text-gray-900 font-medium">{value || "—"}</p>
      )}
    </div>
  );
}

function EditableSelect({ label, value, isEdit, onChange, options }: {
  label: string; value: string; isEdit: boolean; onChange: (v: string) => void; options: string[];
}) {
  return (
    <div>
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">{label}</p>
      {isEdit ? (
        <select value={value} onChange={(e) => onChange(e.target.value)} className={`${editInputCls} bg-white`}>
          <option value="">—</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <p className="text-sm text-gray-900 font-medium">{value || "—"}</p>
      )}
    </div>
  );
}

export function MasterVendorDetailScreen({ vendor, masterVendor, onClose, onSaved }: {
  vendor: VendorRegistration; masterVendor: MasterVendor; onClose: () => void; onSaved?: () => void;
}) {
  const [showDocViewer, setShowDocViewer] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewDocName, setPreviewDocName] = useState<string>("");
  const [loadingDoc, setLoadingDoc] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const displayName = vendor.companyProfile?.legalName || masterVendor.vendorName;

  // Editable state — mirrors vendor data sections
  const [cp, setCp] = useState({ ...vendor.companyProfile });
  const [bank, setBank] = useState({ ...vendor.bankDetails });
  const [nob, setNob] = useState({ ...vendor.natureOfBusiness });
  const [experience, setExperience] = useState<any[]>(vendor.experience || []);
  const [financial, setFinancial] = useState<any[]>(vendor.financial || []);
  const [equipmentList, setEquipmentList] = useState<any[]>(vendor.equipmentList || []);
  const [personnel, setPersonnel] = useState<any[]>(vendor.personnel || []);
  const [compliance, setCompliance] = useState<any>({ ...(vendor.compliance || {}) });
  const [escalationMatrix, setEscalationMatrix] = useState<any[]>(normalizeEscalationMatrix(vendor.escalationMatrix));

  const handleViewInPane = async (itemName: string) => {
    setPreviewUrl("__LOADING__");
    setPreviewDocName(itemName);
    const directFile = getVendorDocumentFile(vendor, itemName);
    const directUrl = getVendorUploadedFileUrl(directFile);
    if (directUrl) {
      setPreviewUrl(directUrl);
      setPreviewDocName(getVendorUploadedFileName(directFile, itemName));
      return;
    }
    try {
      const storageFile = await resolveVendorDocumentFromStorage(vendor, itemName);
      const storageUrl = getVendorUploadedFileUrl(storageFile);
      if (storageUrl) {
        setPreviewUrl(storageUrl);
        setPreviewDocName(getVendorUploadedFileName(storageFile, itemName));
        return;
      }
    } catch (err) {
      console.warn("Failed to resolve document from storage:", err);
    }
    setPreviewUrl("__NOT_FOUND__");
    setPreviewDocName(itemName);
  };

  const handleEdit = () => {
    setSaveError(null);
    setSaveSuccess(false);
    setIsEditMode(true);
  };

  const handleCancel = () => {
    // Reset to original values
    setCp({ ...vendor.companyProfile });
    setBank({ ...vendor.bankDetails });
    setNob({ ...vendor.natureOfBusiness });
    setExperience(vendor.experience || []);
    setFinancial(vendor.financial || []);
    setEquipmentList(vendor.equipmentList || []);
    setPersonnel(vendor.personnel || []);
    setCompliance({ ...(vendor.compliance || {}) });
    setEscalationMatrix(normalizeEscalationMatrix(vendor.escalationMatrix));
    setSaveError(null);
    setIsEditMode(false);
  };

  const handleSaveChanges = async () => {
    setIsSaving(true);
    setSaveError(null);
    const updatedFormData = {
      companyProfile: cp,
      bankDetails: bank,
      natureOfBusiness: nob,
      experience,
      financial,
      equipmentList,
      personnel,
      compliance,
      escalationMatrix,
    };
    try {
      await updateVendorMaster(vendor.id, updatedFormData as Record<string, unknown>);
      setSaveSuccess(true);
      setIsEditMode(false);
      onSaved?.();
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setSaveError(err?.message || "Failed to save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-white z-[300] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#010073] text-white shrink-0">
          <div className="max-w-[1400px] mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={onClose} className="flex items-center gap-2 text-sm text-blue-300 hover:text-white transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Back to Master Vendor Table
              </button>
              <div className="w-px h-5 bg-blue-700" />
              <div>
                <h1 className="text-sm font-bold">
                  Vendor Master Record — {isEditMode ? "Editing" : "View"}
                </h1>
                <p className="text-[11px] text-blue-300 mt-0.5">{masterVendor.vendorId} · Approved Master Vendor</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Mode badge */}
              {isEditMode ? (
                <span className="flex items-center gap-1.5 px-3 py-1 bg-amber-400/20 border border-amber-400/40 text-amber-200 rounded-full text-[10px] font-bold uppercase tracking-wide">
                  <Pencil className="w-3 h-3" />
                  Editing…
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-3 py-1 bg-white/10 border border-white/20 text-blue-200 rounded-full text-[10px] font-bold uppercase tracking-wide">
                  <Eye className="w-3 h-3" />
                  Viewing Vendor Master
                </span>
              )}
              <button
                onClick={() => setShowDocViewer(true)}
                className="flex items-center gap-2 px-4 py-2 bg-white/10 border border-white/20 text-white rounded-md text-xs font-semibold hover:bg-white/20 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Documents
              </button>
              <button onClick={onClose} className="text-white/60 hover:text-white transition-colors p-1.5 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Sub-header breadcrumb bar */}
        <div className="bg-gray-100 border-b border-gray-200 shrink-0">
          <div className="max-w-[1400px] mx-auto px-6 py-2 flex items-center gap-2 text-xs text-gray-500">
            <span>Procurement</span>
            <ChevronRight className="w-3 h-3" />
            <span>Vendor Master Data</span>
            <ChevronRight className="w-3 h-3" />
            <span className="font-semibold text-gray-700">{displayName}</span>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto bg-gray-50">
          <div className="max-w-[1400px] mx-auto px-6 py-6 space-y-4">

            {/* Status banner */}
            <div className={`border rounded-lg p-5 ${isEditMode ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200"}`}>
              <div className="flex items-start gap-4">
                <div className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${isEditMode ? "bg-amber-100 border-amber-200" : "bg-emerald-100 border-emerald-200"}`}>
                  {isEditMode ? <Pencil className="w-5 h-5 text-amber-600" /> : <CheckCircle className="w-5 h-5 text-emerald-600" />}
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-white text-[10px] font-bold rounded-full uppercase tracking-wide ${isEditMode ? "bg-amber-500" : "bg-emerald-600"}`}>
                      {isEditMode ? <><Pencil className="w-3 h-3" />Editing Master Record</> : <><CheckCircle className="w-3 h-3" />Approved</>}
                    </span>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded border uppercase tracking-wide ${isEditMode ? "text-amber-700 bg-amber-100 border-amber-200" : "text-emerald-700 bg-emerald-100 border-emerald-200"}`}>
                      Master Vendor
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className={`text-[10px] font-bold uppercase tracking-wide ${isEditMode ? "text-amber-600" : "text-emerald-600"}`}>Master Vendor ID</p>
                      <p className={`text-sm font-semibold mt-0.5 ${isEditMode ? "text-amber-800" : "text-emerald-800"}`}>{masterVendor.vendorId}</p>
                    </div>
                    <div>
                      <p className={`text-[10px] font-bold uppercase tracking-wide ${isEditMode ? "text-amber-600" : "text-emerald-600"}`}>Category</p>
                      <p className={`text-sm font-semibold mt-0.5 ${isEditMode ? "text-amber-800" : "text-emerald-800"}`}>{masterVendor.vendorCategory}</p>
                    </div>
                    <div>
                      <p className={`text-[10px] font-bold uppercase tracking-wide ${isEditMode ? "text-amber-600" : "text-emerald-600"}`}>Vendor Type</p>
                      <p className={`text-sm font-semibold mt-0.5 ${isEditMode ? "text-amber-800" : "text-emerald-800"}`}>{masterVendor.vendorType || "—"}</p>
                    </div>
                    <div>
                      <p className={`text-[10px] font-bold uppercase tracking-wide ${isEditMode ? "text-amber-600" : "text-emerald-600"}`}>Onboarded Date</p>
                      <p className={`text-sm font-semibold mt-0.5 ${isEditMode ? "text-amber-800" : "text-emerald-800"}`}>{fmt(vendor.submittedAt || "")}</p>
                    </div>
                  </div>
                  {isEditMode && (
                    <p className="text-xs text-amber-700 mt-3 font-medium">Fields are now editable. Make your changes and click Save Changes to persist them.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Save error */}
            {saveError && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <p className="text-sm text-red-700 font-medium">{saveError}</p>
              </div>
            )}

            {/* Save success */}
            {saveSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <p className="text-sm text-emerald-700 font-medium">Vendor master record updated successfully.</p>
              </div>
            )}

            {/* ── Editable Sections ── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Company Profile */}
              <VendorDetailSection icon={Building2} title="Company Profile">
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <EditableField label="Legal Name" value={cp?.legalName || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, legalName: v }))} />
                  <EditableField label="Trade / Brand Name" value={cp?.tradeName || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, tradeName: v }))} />
                  <EditableField label="Organisation Type" value={cp?.orgType || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, orgType: v }))} />
                  <EditableField label="Year Established" value={cp?.yearEstablished || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, yearEstablished: v }))} />
                  <EditableField label="Contact Person" value={cp?.contactPerson || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, contactPerson: v }))} />
                  <EditableField label="Mobile" value={cp?.mobile || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, mobile: v }))} type="tel" />
                  <EditableField label="Email Address" value={cp?.email || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, email: v }))} type="email" />
                  <EditableField label="Website" value={cp?.website || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, website: v }))} />
                  <EditableField label="PAN Number" value={cp?.pan || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, pan: v }))} />
                  <EditableField label="GSTIN" value={cp?.gstin || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, gstin: v }))} />
                  <EditableField label="CIN" value={cp?.cin || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, cin: v }))} />
                  <EditableField label="Udyam (MSME) No" value={cp?.udyam || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, udyam: v }))} />
                  <div className="col-span-2">
                    <EditableTextarea label="Registered Address" value={cp?.registeredAddress || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, registeredAddress: v }))} />
                  </div>
                  <div className="col-span-2">
                    <EditableTextarea label="Corporate Address" value={cp?.corporateAddress || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, corporateAddress: v }))} />
                  </div>
                </div>
              </VendorDetailSection>

              {/* Bank Details */}
              <VendorDetailSection icon={Briefcase} title="Bank Details">
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <EditableField label="Bank Name" value={bank?.bankName || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, bankName: v }))} />
                  <EditableField label="Account Number" value={bank?.accountNumber || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, accountNumber: v }))} />
                  <EditableField label="IFSC Code" value={bank?.ifscCode || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, ifscCode: v }))} />
                  <EditableField label="Branch Name" value={bank?.branch || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, branch: v }))} />
                  <EditableField label="Account Name" value={bank?.accountName || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, accountName: v }))} />
                  <EditableField label="MICR Code" value={bank?.micrCode || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, micrCode: v }))} />
                  <EditableSelect label="Cancelled Cheque Submitted" value={bank?.cancelledCheque || ""} isEdit={isEditMode} onChange={(v) => setBank((p: any) => ({ ...p, cancelledCheque: v }))} options={["Yes", "No"]} />
                </div>
              </VendorDetailSection>
            </div>

            {/* Nature of Business */}
            <VendorDetailSection icon={BarChart2} title="Nature of Business">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4">
                <EditableField label="Primary Business" value={nob?.primaryBusiness || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, primaryBusiness: v }))} />
                <EditableField label="Sub-Category" value={nob?.subCategory || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, subCategory: v }))} />
                <EditableField label="Annual Turnover" value={nob?.turnover || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, turnover: v }))} />
                <EditableField label="Total Employees" value={nob?.employees || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, employees: v }))} />
              </div>
            </VendorDetailSection>

            {/* Financial Details */}
            <VendorDetailSection icon={BarChart2} title="Financial Details">
              {financial && financial.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50">
                        {["Financial Year", "Turnover", "Net Profit", "Net Worth"].map((h) => (
                          <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-200">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {financial.map((f: any, i: number) => (
                        <tr key={i} className="border-b border-gray-100">
                          <td className="px-3 py-2.5 text-sm font-medium text-gray-800">{f.year}</td>
                          {["turnover", "netProfit", "netWorth"].map((key) => (
                            <td key={key} className="px-2 py-2">
                              {isEditMode ? (
                                <input type="text" value={f[key] || ""} onChange={(e) => { const u = [...financial]; u[i] = { ...u[i], [key]: e.target.value }; setFinancial(u); }} className={editInputCls} />
                              ) : (
                                <span className="text-sm text-gray-700">{f[key] || "—"}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-6"><p className="text-sm text-gray-400">No financial records submitted</p></div>
              )}
            </VendorDetailSection>

            {/* Experience Details */}
            <VendorDetailSection icon={Briefcase} title="Experience Details">
              {experience && experience.length > 0 ? (
                <div className="space-y-3">
                  {experience.map((exp: any, i: number) => (
                    <div key={i} className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
                      {isEditMode ? (
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                          {["projectName", "clientName", "location", "workDescription", "contractValue", "year", "completionStatus"].map((key) => (
                            <div key={key}>
                              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">{key.replace(/([A-Z])/g, " $1").trim()}</label>
                              <input type="text" value={exp[key] || ""} onChange={(e) => { const u = [...experience]; u[i] = { ...u[i], [key]: e.target.value }; setExperience(u); }} className={editInputCls} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <>
                          <p className="text-sm font-semibold text-gray-900">{exp.projectName}</p>
                          <div className="flex items-center gap-4 mt-1">
                            <span className="text-xs text-gray-500">{exp.clientName}</span>
                            <span className="text-xs text-gray-500">Value: <strong className="text-gray-700">{exp.value || exp.contractValue}</strong></span>
                            <span className="text-xs text-gray-500">Year: <strong className="text-gray-700">{exp.year}</strong></span>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-sm text-gray-400">No prior experience records submitted</div>
              )}
            </VendorDetailSection>

            {/* Technical Capability */}
            <VendorDetailSection icon={Wrench} title="Technical Capability">
              {equipmentList && equipmentList.length > 0 ? (
                <div className="overflow-x-auto mb-4">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50">
                        {["Equipment / Tool", "Capacity", "Quantity", "Owned / Hired"].map((h) => (
                          <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-200">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {equipmentList.map((eq: any, i: number) => (
                        <tr key={i} className="border-b border-gray-100">
                          {["name", "capacity", "quantity", "ownedHired"].map((key) => (
                            <td key={key} className="px-2 py-2">
                              {isEditMode ? (
                                <input type="text" value={eq[key] || ""} onChange={(e) => { const u = [...equipmentList]; u[i] = { ...u[i], [key]: e.target.value }; setEquipmentList(u); }} className={editInputCls} />
                              ) : (
                                <span className="text-sm text-gray-800">{eq[key] || eq.qty || "—"}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-4 text-sm text-gray-400">No equipment list submitted</div>
              )}
              {personnel && personnel.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Key Personnel</p>
                  {personnel.map((p: any, i: number) => (
                    <div key={i} className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 mb-2">
                      <div className="w-7 h-7 rounded-full bg-[#010073]/10 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 text-[#010073]" />
                      </div>
                      {isEditMode ? (
                        <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-2">
                          {["designation", "qualification", "experience", "certification"].map((key) => (
                            <div key={key}>
                              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">{key}</label>
                              <input type="text" value={p[key] || p.name || ""} onChange={(e) => { const u = [...personnel]; u[i] = { ...u[i], [key]: e.target.value }; setPersonnel(u); }} className={editInputCls} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <p className="text-sm font-semibold text-gray-800">{p.name || p.designation}</p>
                          <p className="text-xs text-gray-500">{p.role || p.qualification} {p.experience ? `· ${p.experience} yrs` : ""}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </VendorDetailSection>

            {/* Compliance */}
            <VendorDetailSection icon={ClipboardCheck} title="Compliance & Declaration">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {complianceDisplayItems.map((label) => {
                  const uploadedFile = getVendorDocumentFile(vendor, label);
                  const canView = !!getVendorUploadedFileUrl(uploadedFile);
                  const val = getComplianceValue(compliance, label) || canView;
                  return (
                    <div key={label} className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${val ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}`}>
                      {isEditMode ? (
                        <input type="checkbox" checked={!!val} onChange={(e) => setCompliance((prev: any) => ({ ...prev, [label]: e.target.checked }))} className="w-4 h-4 accent-[#010073]" />
                      ) : (
                        val ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-semibold ${val ? "text-emerald-700" : "text-red-600"}`}>{label}</p>
                        {canView && (
                          <p className="text-[10px] text-gray-500 truncate mt-0.5" title={getVendorUploadedFileName(uploadedFile, label)}>
                            {getVendorUploadedFileName(uploadedFile, label)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleViewInPane(label)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                        title={canView ? `View ${label}` : "Search Storage and view"}
                      >
                        <Eye className="w-3 h-3" />
                        View
                      </button>
                    </div>
                  );
                })}
              </div>
            </VendorDetailSection>

            <VendorDetailSection icon={User} title="Business Escalation Matrix">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50">
                      {["Sr.", "Department", "Name", "Designation", "Email", "Mobile"].map((h) => (
                        <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wide border-b border-gray-200">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {escalationMatrix.map((row: any, i: number) => (
                      <tr key={`${row.srNo || i}-${row.department || i}`} className="border-b border-gray-100">
                        <td className="px-3 py-2.5 text-sm font-bold text-[#010073]">{row.srNo}</td>
                        <td className="px-3 py-2.5 text-sm font-semibold text-gray-800">{row.department}</td>
                        {["nameOfPerson", "designation", "emailId", "mobileNo"].map((key) => (
                          <td key={key} className="px-2 py-2">
                            {isEditMode ? (
                              <input
                                type={key === "emailId" ? "email" : key === "mobileNo" ? "tel" : "text"}
                                value={row[key] || ""}
                                onChange={(e) => {
                                  const updated = [...escalationMatrix];
                                  updated[i] = { ...updated[i], [key]: e.target.value };
                                  setEscalationMatrix(updated);
                                }}
                                className={editInputCls}
                              />
                            ) : (
                              <span className="text-sm text-gray-700">{row[key] || "—"}</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </VendorDetailSection>

            <VendorDetailSection icon={FileText} title="Non-Disclosure Agreement (NDA)">
              {(() => {
                const ndaFile = getVendorDocumentFile(vendor, "NDA");
                const canView = !!getVendorUploadedFileUrl(ndaFile);
                return (
                  <div className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${canView ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
                    {canView ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <FileText className="w-4 h-4 text-gray-400 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-semibold ${canView ? 'text-emerald-700' : 'text-gray-600'}`}>Signed NDA Document</p>
                      {canView ? (
                        <p className="text-[10px] text-gray-500 truncate mt-0.5" title={getVendorUploadedFileName(ndaFile, "NDA")}>
                          {getVendorUploadedFileName(ndaFile, "NDA")}
                        </p>
                      ) : (
                        <p className="text-[10px] text-gray-400 truncate mt-0.5">No NDA document uploaded</p>
                      )}
                    </div>
                    {canView && (
                      <button
                        type="button"
                        onClick={() => handleViewInPane("NDA")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                        title="View NDA"
                      >
                        <Eye className="w-3 h-3" />
                        View
                      </button>
                    )}
                  </div>
                );
              })()}
            </VendorDetailSection>

          </div>
        </div>

        {/* Sticky Footer Action Bar */}
        <div className="bg-white border-t border-gray-200 shrink-0 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]">
          <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center justify-between gap-4">
            <p className="text-xs text-gray-400">
              {masterVendor.vendorId} · {isEditMode ? "Unsaved changes — click Save Changes to persist" : "Read-only master record"}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowDocViewer(true)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#010073] border border-[#010073]/30 rounded-md hover:bg-[#010073]/5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Documents
              </button>

              {/* View mode: show Edit button */}
              {!isEditMode && (
                <button
                  onClick={handleEdit}
                  className="flex items-center gap-2 px-5 py-2 bg-[#010073] text-white rounded-md text-xs font-semibold hover:bg-[#01006a] transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
              )}

              {/* Edit mode: show Cancel + Save Changes */}
              {isEditMode && (
                <>
                  <button
                    onClick={() => setShowCancelConfirm(true)}
                    className="px-5 py-2 border border-gray-300 rounded-md text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveChanges}
                    disabled={isSaving}
                    className={`flex items-center gap-2 px-5 py-2 rounded-md text-xs font-bold text-white transition-colors ${isSaving ? "bg-[#0dc74b]/60 cursor-wait" : "bg-[#0dc74b] hover:bg-[#0ab040]"}`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSaving ? "Saving…" : "Save Changes"}
                  </button>
                </>
              )}

              {!isEditMode && (
                <button onClick={onClose} className="px-5 py-2 border border-gray-300 rounded-md text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <DocumentViewerModal
        open={showDocViewer}
        onClose={() => setShowDocViewer(false)}
        vendorName={displayName}
        vendor={vendor}
        onViewDocument={handleViewInPane}
      />

      {previewUrl && (
        <div className="fixed top-0 right-0 h-full w-[52%] bg-gray-50 z-[350] flex flex-col shadow-2xl border-l border-gray-200 animate-in slide-in-from-right duration-300">
          <div className="bg-white border-b border-gray-200 px-5 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-50 rounded flex items-center justify-center text-blue-600">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{previewDocName}</h3>
                <p className="text-xs text-gray-500">Document Preview</p>
              </div>
            </div>
            <button onClick={() => { setPreviewUrl(null); setPreviewDocName(""); }} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 p-0 relative bg-gray-100">
            {previewUrl === "__NOT_FOUND__" ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400">
                <FileText className="w-12 h-12 mb-3 text-gray-300" />
                <p>Document not found or inaccessible.</p>
              </div>
            ) : previewUrl === "__LOADING__" ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-500">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#010073] mb-4"></div>
                <p>Searching storage for document...</p>
              </div>
            ) : (
              <iframe src={previewUrl} className="w-full h-full border-0" title={previewDocName} />
            )}
          </div>
        </div>
      )}

      <AlertDialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              All edits made in this session will be lost and the form will revert to its last saved state. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancel}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Discard Changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ─────────────────────────────────────────
// Rejected History Full-Screen Overlay
// ─────────────────────────────────────────
function RejectedHistoryScreen({ vendors, onClose, onViewDetails }: {
  vendors: VendorRegistration[];
  onClose: () => void;
  onViewDetails: (v: VendorRegistration) => void;
}) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [locationFilter, setLocationFilter] = useState("All");
  const [reviewerFilter, setReviewerFilter] = useState("All");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const KNOWN_REVIEWERS = ["Kavitha Rajan", "Arjun Pillai", "Procurement Admin"];
  const reviewers = Array.from(new Set([...KNOWN_REVIEWERS, ...vendors.map((v) => v.rejectedBy).filter(Boolean) as string[]]));
  const cities = Array.from(new Set(vendors.map((v) => v.city).filter(Boolean)));
  const rejTypes = Array.from(new Set(vendors.map((v) => v.rejectionType).filter(Boolean)));

  const filtered = vendors.filter((v) => {
    const q = search.toLowerCase();
    const name = v.companyProfile?.legalName?.toLowerCase() || "";
    const gstin = v.companyProfile?.gstin?.toLowerCase() || "";
    const contact = v.companyProfile?.contactPerson?.toLowerCase() || "";
    const matchSearch = !q || name.includes(q) || gstin.includes(q) || contact.includes(q);
    return (
      matchSearch &&
      (catFilter === "All" || v.category === catFilter) &&
      (typeFilter === "All" || v.rejectionType === typeFilter) &&
      (locationFilter === "All" || v.city === locationFilter) &&
      (reviewerFilter === "All" || v.rejectedBy === reviewerFilter)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasFilters = search || catFilter !== "All" || typeFilter !== "All" || locationFilter !== "All" || reviewerFilter !== "All";

  return (
    <div className="fixed inset-0 bg-white z-[200] flex flex-col overflow-hidden" style={{ fontFamily: "'Montserrat', sans-serif" }}>

      {/* Header */}
      <div className="bg-[#010073] text-white shrink-0">
        <div className="max-w-[1600px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={onClose} className="flex items-center gap-2 text-sm text-blue-300 hover:text-white transition-colors">
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div className="w-px h-5 bg-blue-700" />
            <div>
              <h1 className="text-sm font-bold tracking-wide">Rejected Vendor History</h1>
              <p className="text-[11px] text-blue-300 mt-0.5">Procurement Governance · Vendor Compliance Audit Log</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs text-blue-300">
              <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />
              {vendors.length} total rejection{vendors.length !== 1 ? "s" : ""} on record
            </div>
            <button onClick={onClose} className="text-white/50 hover:text-white transition-colors p-1.5 rounded">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border-b border-gray-200 shrink-0 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6 py-3.5">
          <div className="flex flex-wrap items-end gap-3">
            {/* Search */}
            <div className="flex-1 min-w-[240px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search vendor name, GSTIN, contact..."
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073]"
                />
              </div>
            </div>

            {[
              { label: "Category", value: catFilter, set: setCatFilter, options: ["Electrical", "Civil", "Mechanical", "Plumbing", "HVAC", "Materials"] },
              { label: "Rejection Type", value: typeFilter, set: setTypeFilter, options: rejTypes as string[] },
              { label: "Location", value: locationFilter, set: setLocationFilter, options: cities as string[] },
              { label: "Reviewer", value: reviewerFilter, set: setReviewerFilter, options: reviewers as string[] },
            ].map(({ label, value, set, options }) => (
              <div key={label}>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">{label}</label>
                <select
                  value={value}
                  onChange={(e) => { set(e.target.value); setPage(1); }}
                  className="pl-3 pr-7 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] bg-white appearance-none"
                >
                  <option value="All">All</option>
                  {options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            ))}

            {hasFilters && (
              <button
                onClick={() => { setSearch(""); setCatFilter("All"); setTypeFilter("All"); setLocationFilter("All"); setReviewerFilter("All"); setPage(1); }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-500 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors self-end"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}

            <div className="self-end ml-auto text-xs text-gray-400 pb-2">
              Showing <strong className="text-gray-600">{filtered.length}</strong> of <strong className="text-gray-600">{vendors.length}</strong> records
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-y-auto bg-gray-50">
        <div className="max-w-[1600px] mx-auto px-6 py-5">
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm" style={{ minWidth: "1100px" }}>
                <thead>
                  <tr className="bg-[#010073]">
                    {[
                      "Vendor Name",
                      "Vendor Category",
                      "GST Number",
                      "Contact Person",
                      "Rejected Date",
                      "Rejection Reason",
                      "Rejected By",
                      "Status",
                      "Actions",
                    ].map((col) => (
                      <th
                        key={col}
                        className={`px-4 py-3.5 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap ${col === "Actions" ? "text-center" : "text-left"}`}
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-20 text-center">
                        <Search className="w-10 h-10 text-gray-200 mx-auto mb-3" />
                        <p className="text-sm text-gray-400 font-medium">No records match your filters</p>
                        <p className="text-xs text-gray-300 mt-1">Adjust filter criteria to find vendor rejections</p>
                      </td>
                    </tr>
                  ) : (
                    paginated.map((vendor, index) => (
                      <tr
                        key={vendor.id}
                        className={`transition-colors hover:bg-red-50/20 ${index % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}
                      >
                        {/* Vendor Name */}
                        <td className="px-4 py-4">
                          <div className="font-semibold text-gray-900">{vendor.companyProfile?.legalName || "—"}</div>
                          <div className="flex items-center gap-1 text-[11px] text-gray-400 mt-0.5">
                            <MapPin className="w-3 h-3" />
                            {vendor.city || "—"}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="px-4 py-4">
                          <span className="text-[11px] font-bold bg-[#010073]/8 text-[#010073] px-2 py-0.5 rounded">{vendor.category}</span>
                          {vendor.rejectionType && (
                            <div className="text-[10px] text-orange-600 font-semibold mt-1 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              {vendor.rejectionType}
                            </div>
                          )}
                        </td>

                        {/* GST */}
                        <td className="px-4 py-4">
                          <span className="font-mono text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded">
                            {vendor.companyProfile?.gstin || "—"}
                          </span>
                        </td>

                        {/* Contact */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-medium text-gray-800">{vendor.companyProfile?.contactPerson || "—"}</div>
                          <div className="text-[11px] text-gray-400 mt-0.5">{vendor.companyProfile?.mobile || "—"}</div>
                        </td>

                        {/* Rejected Date */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-gray-700 font-medium">{fmt(vendor.rejectedAt || vendor.submittedAt)}</div>
                          <div className="text-[11px] text-gray-400 mt-0.5">Submitted {fmt(vendor.submittedAt)}</div>
                        </td>

                        {/* Rejection Reason */}
                        <td className="px-4 py-4" style={{ maxWidth: "280px" }}>
                          <div className="bg-red-50 border border-red-100 rounded-md px-3 py-2">
                            <p className="text-xs text-red-700 leading-relaxed line-clamp-2">
                              {vendor.rejectionReason || "No reason provided."}
                            </p>
                          </div>
                        </td>

                        {/* Rejected By */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#010073]/10 flex items-center justify-center shrink-0">
                              <User className="w-3 h-3 text-[#010073]" />
                            </div>
                            <span className="text-xs font-medium text-gray-700">{vendor.rejectedBy || "Procurement"}</span>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-700 border border-red-200 rounded-full text-[10px] font-bold uppercase tracking-wide">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
                            Rejected
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-4 text-center">
                          <button
                            onClick={() => onViewDetails(vendor)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Table footer */}
            {filtered.length > 0 && (
              <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                <p className="text-xs text-gray-400">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} record{filtered.length !== 1 ? "s" : ""} in rejection log
                  {hasFilters && ` (filtered from ${vendors.length} total)`}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 text-gray-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`px-3 py-1 text-xs rounded font-bold transition-colors ${p === safePage ? "bg-[#010073] text-white" : "border border-gray-300 text-gray-500 hover:bg-gray-100"}`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 text-gray-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// Slide-Over (Pending Review only)
// ─────────────────────────────────────────
function SlideOver({ open, onClose, title, subtitle, children }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <>
      <div
        className={`fixed inset-0 bg-black/40 z-[90] transition-opacity duration-300 ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />
      <div
        className={`fixed top-0 right-0 h-full w-full max-w-[520px] bg-white z-[100] shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#010073] shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-white">{title}</h2>
            {subtitle && <p className="text-xs text-blue-300 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-white/60 hover:text-white transition-colors p-1 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </>
  );
}

// ─────────────────────────────────────────
function DeadlineSelector({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [mode, setMode] = useState<"week" | "custom" | null>(null);

  const handleWeek = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const iso = d.toISOString().split("T")[0];
    setMode("week");
    onChange(iso);
  };

  const handleCustomMode = () => {
    setMode("custom");
    onChange("");
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={handleWeek}
          className={`flex-1 px-3 py-2 text-xs font-semibold rounded border transition-colors ${
            mode === "week"
              ? "bg-[#010073] text-white border-[#010073]"
              : "bg-white text-gray-600 border-gray-300 hover:border-[#010073] hover:text-[#010073]"
          }`}
        >
          1 Week
        </button>
        <button
          type="button"
          onClick={handleCustomMode}
          className={`flex-1 px-3 py-2 text-xs font-semibold rounded border transition-colors ${
            mode === "custom"
              ? "bg-[#010073] text-white border-[#010073]"
              : "bg-white text-gray-600 border-gray-300 hover:border-[#010073] hover:text-[#010073]"
          }`}
        >
          Custom Date
        </button>
      </div>
      {mode === "week" && value && (
        <p className="text-[11px] text-[#010073] font-medium pl-0.5">{new Date(value + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p>
      )}
      {mode === "custom" && (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] transition-colors"
        />
      )}
    </div>
  );
}

const isUUID = (str: string) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
};

const normalizeStatus = (status?: string): VendorRegistration["status"] => {
  switch ((status || "").toUpperCase()) {
    case "DRAFT": return "Draft";
    case "SUBMITTED": return "Submitted";
    case "PENDING": return "Pending Review";
    case "IN_REVIEW": return "In Review";
    case "CORRECTION_REQUIRED": return "Revisions Requested";
    case "EXPIRED": return "Expired";
    case "REJECTED": return "Rejected";
    case "APPROVED": return "Approved";
    case "BLACKLISTED": return "Blacklisted";
    default: return "Draft";
  }
};

const mapLiveVendor = (req: any): VendorRegistration => {
  const formData = req?.registrationData?.formData || {};
  const compliance = formData?.compliance || {};
  const uploadedFiles = formData?.uploadedFiles || {};
  const totalDocuments = Object.keys(compliance || {}).length || 0;
  const documentsUploaded = Object.values(compliance || {}).filter(Boolean).length || 0;

  // Calculate completion percentage
  const completionPercentage = calculateCompletionPercentage(formData);

  // Use updatedAt from backend or fall back to createdAt
  const lastUpdatedAt = req?.registrationData?.updatedAt || req?.updatedAt || req?.createdAt;

  return {
    id: req.id,
    submittedAt: req.createdAt,
    status: normalizeStatus(req.status),
    rejectionReason: req.rejectionReason ?? null,
    autoSubmittedAt: req.autoSubmittedAt, // Track auto-submission due to expiration
    companyProfile: formData.companyProfile || {},
    bankDetails: formData.bankDetails || {},
    natureOfBusiness: formData.natureOfBusiness || {},
    experience: formData.experience || [],
    financial: formData.financial || [],
    equipmentList: formData.equipmentList || [],
    personnel: formData.personnel || [],
    compliance: compliance || null,
    uploadedFiles,
    documents: req.documents || [],
    escalationMatrix: normalizeEscalationMatrix(formData.escalationMatrix),
    category: formData.category || "—",
    deadline: req.submissionDeadline || undefined,
    city: formData.city || formData.companyProfile?.city || "—",
    vendorEmail: req.vendorEmail || formData.companyProfile?.email || undefined,
    vendorCompany: req.vendorCompany || formData.companyProfile?.legalName || undefined,
    registrationLink: req.registrationLink || undefined,
    formToken: req.formToken || undefined,
    procurementRemarks: req.procurementRemarks || undefined,
    documentsUploaded,
    totalDocuments,
    completionPercentage,
    lastUpdatedAt,
  };
};

const buildRegistrationLink = (requestId?: string, token?: string) => {
  if (!requestId || !token) return "";
  return `${window.location.origin}/vendor-registration?requestId=${requestId}&token=${token}`;
};

// Main Dashboard
// ─────────────────────────────────────────
export default function ProcurementDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"registration" | "masterdata">("registration");
  const [vendors, setVendors] = useState<VendorRegistration[]>([]);
  const [liveOnboardingVendors, setLiveOnboardingVendors] = useState<VendorRegistration[]>([]);
  const [liveLoaded, setLiveLoaded] = useState(false);
  const [blacklistedVendors, setBlacklistedVendors] = useState<VendorRegistration[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<VendorRegistration | null>(null);
  const [showDetailView, setShowDetailView] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [dashboardPreviewUrl, setDashboardPreviewUrl] = useState<string | null>(null);
  const [dashboardPreviewDocName, setDashboardPreviewDocName] = useState<string>("");

  const handleDashboardViewInPane = async (itemName: string) => {
    if (!selectedVendor) return;
    setDashboardPreviewUrl("__LOADING__");
    setDashboardPreviewDocName(itemName);
    
    const directFile = getVendorDocumentFile(selectedVendor, itemName);
    const directUrl = getVendorUploadedFileUrl(directFile);
    if (directUrl) {
      setDashboardPreviewUrl(directUrl);
      setDashboardPreviewDocName(getVendorUploadedFileName(directFile, itemName));
      return;
    }
    try {
      const storageFile = await resolveVendorDocumentFromStorage(selectedVendor, itemName);
      const storageUrl = getVendorUploadedFileUrl(storageFile);
      if (storageUrl) {
        setDashboardPreviewUrl(storageUrl);
        setDashboardPreviewDocName(getVendorUploadedFileName(storageFile, itemName));
        return;
      }
    } catch (err) {
      console.warn("Failed to resolve document from storage:", err);
    }
    setDashboardPreviewUrl("__NOT_FOUND__");
    setDashboardPreviewDocName(itemName);
  };
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showBlacklistModal, setShowBlacklistModal] = useState(false);
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [blacklistReason, setBlacklistReason] = useState("");
  const [generatedLink, setGeneratedLink] = useState("");
  const [showResendModal, setShowResendModal] = useState(false);
  const [resendFormData, setResendFormData] = useState<any>({
    vendorEmail: '',
    vendorCompany: '',
    deadline: '',
    link: '',
    requestId: undefined,
    formToken: undefined,
    sendEmail: true,
    reason: ''
  });

  const [generatedRequestId, setGeneratedRequestId] = useState<string | null>(null);
  const [generatedFormToken, setGeneratedFormToken] = useState<string | null>(null);
  const [showLinkPanel, setShowLinkPanel] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [showPendingPanel, setShowPendingPanel] = useState(false);
  const [showRejectedScreen, setShowRejectedScreen] = useState(false);
  const [showBlacklistedPanel, setShowBlacklistedPanel] = useState(false);
  const [vfrVendor, setVfrVendor] = useState<VendorRegistration | null>(null);



  const [masterVendors, setMasterVendors] = useState<MasterVendor[]>([]);
  const [masterSearch, setMasterSearch] = useState("");
  const [masterPage, setMasterPage] = useState(1);
  const [masterCategoryFilter, setMasterCategoryFilter] = useState("All");
  const [masterTypeFilter, setMasterTypeFilter] = useState("All");
  const [masterCityFilter, setMasterCityFilter] = useState("All");
  const [showBlacklistMasterModal, setShowBlacklistMasterModal] = useState(false);
  const [selectedMasterVendor, setSelectedMasterVendor] = useState<MasterVendor | null>(null);
  const [masterBlacklistReason, setMasterBlacklistReason] = useState("");
  const [masterDetailVendor, setMasterDetailVendor] = useState<VendorRegistration | null>(null);
  const [masterDetailMeta, setMasterDetailMeta] = useState<MasterVendor | null>(null);
  const [activeMasterDropdown, setActiveMasterDropdown] = useState<string | null>(null);

  const [linkFormData, setLinkFormData] = useState<VendorLinkRequest>({ vendorCompany: "", vendorEmail: "", deadline: "", includeNda: true, includeBuilder: false });

  useEffect(() => {
    const handleClickOutside = () => setActiveMasterDropdown(null);
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const handleResendUpdate = async (vendor: MasterVendor) => {
    try {
      await sendVendorRegistrationLink({
        vendorEmail: vendor.contactEmail,
        vendorCompany: vendor.vendorName,
        deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        sendEmail: true,
        isUpdate: true,
        originalVendorId: vendor.vendorId,
        reason: "Detail Change Request",
      });
      alert(`Update VRF link sent to ${vendor.contactEmail}`);
    } catch (error) {
      console.error(error);
      alert("Failed to send update link.");
    }
    setActiveMasterDropdown(null);
  };

  useEffect(() => {
    const stored = localStorage.getItem("vendorRegistrations");
    let base: VendorRegistration[] = [];
    if (stored) {
      const parsed = JSON.parse(stored);
      base = parsed.map((v: any) => ({
        ...v,
        category: v.category || "—",
        deadline: v.deadline || null,
        documentsUploaded: v.documentsUploaded || 0,
        totalDocuments: v.totalDocuments || 0,
      }));
    }
    const existingIds = new Set(base.map((v) => v.id));
    const seeded = ONBOARDING_SEED.filter((v) => !existingIds.has(v.id));
    setVendors([...seeded, ...base]);
  }, []);

  const fetchLive = useCallback(async () => {
    try {
      console.log("­ƒôí Fetching onboarding vendors from API...");
      const resp: any = await getOnboardingVendors();
      
      console.log("­ƒôí API Response:", resp);
      const data = Array.isArray(resp?.data) ? resp.data : [];
      console.log(`✅ API returned ${data.length} vendors:`, data.map((v: any) => ({ id: v.id, email: v.vendorEmail, status: v.status })));
      
      const mappedVendors = data.map(mapLiveVendor);
      console.log(`✅ Mapped vendors:`, mappedVendors.length);
      
      setLiveOnboardingVendors(mappedVendors);
      setLiveLoaded(true);
      console.log(`✅ Live data loaded successfully, liveLoaded set to TRUE`);
    } catch (error) {
      console.error("❌ Failed to fetch onboarding vendors:", error);
      console.error("❌ Error details:", error instanceof Error ? error.message : String(error));
      setLiveLoaded(false);
      console.log(`⚠️ Failed to load live data, will show seeded data instead`);
    }
  }, []);

  useEffect(() => {
    fetchLive();
    // Poll every 30 seconds for live vendor workflow updates
    const interval = setInterval(fetchLive, 30000);
    return () => {
      clearInterval(interval);
    };
  }, [fetchLive]);

  const fetchMasterVendors = useCallback(async () => {
    try {
      const resp: any = await getMasterVendors();
      const data = Array.isArray(resp?.data) ? resp.data : [];
      const mapped: MasterVendor[] = data.map((v: any) => {
        const formData = v.createdFromRequest?.registrationData?.formData ?? {};
        const companyProfile = formData?.companyProfile ?? {};
        return {
          id: v.vendorId,
          registrationRequestId: v.createdFromRequestId || undefined,
          vendorId: `V-${v.vendorId.slice(-6).toUpperCase()}`,
          vendorName: v.companyName,
          vendorCategory: v.vendorCategory,
          gstNumber: v.gstNumber,
          contactPerson: v.contactPersonName,
          contactPhone: companyProfile?.mobile || v.contactDetails || "—",
          contactEmail: companyProfile?.email || v.createdFromRequest?.vendorEmail || "—",
          vendorType: formData?.natureOfBusiness?.primaryBusiness || "—",
          city: formData?.city || companyProfile?.city || "—",
          fullData: {
            ...formData,
            documents: v.createdFromRequest?.documents || [],
          },
        };
      });
      setMasterVendors(mapped);
    } catch (error) {
      console.error("❌ Failed to fetch vendor masters:", error);
    }
  }, []);

  const fetchBlacklistedVendors = useCallback(async () => {
    try {
      const resp: any = await getBlacklistedVendors();
      const data = Array.isArray(resp?.data) ? resp.data : [];
      setBlacklistedVendors(data.map(mapLiveVendor));
    } catch (error) {
      console.error("❌ Failed to fetch blacklisted vendors:", error);
    }
  }, []);

  const syncBlacklistedVendor = useCallback(async () => {
    await fetchBlacklistedVendors();
  }, [fetchBlacklistedVendors]);

  useEffect(() => {
    fetchMasterVendors();
    fetchBlacklistedVendors();
  }, [fetchMasterVendors, fetchBlacklistedVendors]);

  const handleApprove = async (vendor: VendorRegistration) => {
    setIsApproving(true);
    try {
      console.log(`­ƒôØ Approving vendor ${vendor.id} (requestId)`);
      const isSeed = !isUUID(vendor.id);
      if (isSeed) {
        console.log(`­ƒî▒ Seed vendor detected, updating local state and localStorage`);
        const updatedVendors = vendors.map(v => v.id === vendor.id ? { ...v, status: "Approved" as const } : v);
        setVendors(updatedVendors);
        localStorage.setItem("vendorRegistrations", JSON.stringify(updatedVendors));
        alert("Demo/Seed vendor approved locally! They will now appear in the Master Vendor Table.");
      } else {
        const resp: any = await approveVendor(vendor.id);
        if (resp?.success || resp?.data) {
          console.log(`✅ Vendor approved successfully`);
          await fetchLive();
          await fetchMasterVendors();
          alert("Vendor approved successfully! They will now appear in the Master Vendor Table.");
        }
      }
    } catch (error) {
      console.error(`❌ Error approving vendor:`, error);
      alert("Failed to approve vendor. Please try again.");
    } finally {
      setIsApproving(false);
      setShowApproveModal(false);
      setSelectedVendor(null);
    }
  };

  const handleReject = async () => {
    if (!selectedVendor || !rejectionReason.trim()) { alert("Please provide a rejection reason"); return; }
    setIsRejecting(true);
    try {
      console.log(`­ƒôØ Rejecting vendor ${selectedVendor.id} with reason: ${rejectionReason}`);
      const isSeed = !isUUID(selectedVendor.id);
      if (isSeed) {
        console.log(`­ƒî▒ Seed vendor detected, updating local state and localStorage`);
        const updatedVendors = vendors.map(v => v.id === selectedVendor.id ? {
          ...v,
          status: "Rejected" as const,
          rejectionReason,
          rejectedAt: new Date().toISOString().split("T")[0],
          rejectedBy: "Procurement Admin"
        } : v);
        setVendors(updatedVendors);
        localStorage.setItem("vendorRegistrations", JSON.stringify(updatedVendors));
        alert("Demo/Seed vendor rejected locally! They will now appear in the Rejected Vendors tab.");
      } else {
        const resp: any = await rejectVendor(selectedVendor.id, rejectionReason);
        if (resp?.success || resp?.data) {
          console.log(`✅ Vendor rejected successfully`);
          await fetchLive();
          alert("Vendor rejected successfully! They will now appear in the Rejected Vendors tab.");
        }
      }
    } catch (error) {
      console.error(`❌ Error rejecting vendor:`, error);
      alert("Failed to reject vendor. Please try again.");
    } finally {
      setIsRejecting(false);
      setShowRejectModal(false);
      setSelectedVendor(null);
      setRejectionReason("");
    }
  };

  const handleRequestCorrection = async () => {
    if (!selectedVendor || !correctionReason.trim()) { alert("Please provide a correction reason"); return; }
    try {
      console.log(`­ƒôØ Requesting correction for vendor ${selectedVendor.id} with reason: ${correctionReason}`);
      const isSeed = !isUUID(selectedVendor.id);
      if (isSeed) {
        console.log(`­ƒî▒ Seed vendor detected, updating local state and localStorage`);
        const updatedVendors = vendors.map(v => v.id === selectedVendor.id ? {
          ...v,
          status: "Revisions Requested" as const,
          rejectionReason: correctionReason,
        } : v);
        setVendors(updatedVendors);
        localStorage.setItem("vendorRegistrations", JSON.stringify(updatedVendors));
        alert("Demo/Seed vendor status updated locally to Revisions Requested.");
      } else {
        const resp: any = await requestCorrectionFromVendor(selectedVendor.id, correctionReason, selectedVendor.companyProfile?.email || "");
        if (resp?.success || resp?.data) {
          console.log(`✅ Correction requested successfully`);
          await fetchLive();
          alert("Correction requested successfully! An email has been sent to the vendor.");
        }
      }
    } catch (error) {
      console.error(`❌ Error requesting correction:`, error);
      alert("Failed to request correction. Please try again.");
    } finally {
      setShowCorrectionModal(false);
      setSelectedVendor(null);
      setCorrectionReason("");
    }
  };

  const handleBlacklist = async () => {
    if (!selectedVendor || !blacklistReason.trim()) {
      alert("Please provide a blacklist reason");
      return;
    }
    const blacklistedEntry: VendorRegistration = {
      ...selectedVendor,
      status: "Blacklisted" as const,
      blacklistReason,
      blacklistedAt: new Date().toISOString().split("T")[0],
      blacklistedBy: "Procurement Admin",
    };
    try {
      const isSeed = !isUUID(selectedVendor.id);
      if (isSeed) {
        // Seed vendor — update local state only
        const updated = vendors.map((v) =>
          v.id === selectedVendor.id ? blacklistedEntry : v
        );
        setVendors(updated);
        localStorage.setItem("vendorRegistrations", JSON.stringify(updated));
        setBlacklistedVendors((prev) =>
          prev.some((item) => item.id === blacklistedEntry.id)
            ? prev.map((item) => (item.id === blacklistedEntry.id ? blacklistedEntry : item))
            : [...prev, blacklistedEntry]
        );
        alert("Vendor blacklisted locally (demo data).");
      } else {
        const resp: any = await blacklistVendor(selectedVendor.id, blacklistReason);
        if (resp?.success || resp?.data) {
          await fetchLive();
          await syncBlacklistedVendor();
          alert(`${selectedVendor.companyProfile?.legalName || "Vendor"} has been permanently blacklisted.`);
        } else {
          throw new Error("Unexpected response from server");
        }
      }
    } catch (error) {
      console.error("❌ Error blacklisting vendor:", error);
      alert("Failed to blacklist vendor. Please try again.");
    } finally {
      setShowBlacklistModal(false);
      setSelectedVendor(null);
      setBlacklistReason("");
    }
  };

  const openResendModal = (vendor: any) => {
    const existingLink = vendor.registrationLink || buildRegistrationLink(vendor.id, vendor.formToken);
    setResendFormData({
      vendorEmail: vendor.vendorEmail || vendor.companyProfile?.email || '',
      vendorCompany: vendor.vendorCompany || vendor.companyProfile?.legalName || '',
      deadline: vendor.deadline || '',
      link: existingLink,
      requestId: vendor.id,
      formToken: vendor.formToken,
      sendEmail: true,
      reason: vendor.procurementRemarks || ''
    });
    setShowResendModal(true);
  };

  const handleResend = async () => {
    const { vendorEmail, vendorCompany, deadline, requestId, link, reason } = resendFormData;
    if (!vendorEmail || !requestId || !link) {
      alert('Missing existing registration data');
      return;
    }

    // Validate and normalize deadline if provided
    let formattedDeadline: string | undefined = undefined;
    if (deadline) {
      const selectedDate = new Date(deadline);
      if (isNaN(selectedDate.getTime())) {
        alert("Please enter a valid date in YYYY-MM-DD format for New Submission Deadline");
        return;
      }
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selectedDate < today) {
        alert("Deadline must be a future date");
        return;
      }
      formattedDeadline = selectedDate.toISOString().split('T')[0];
    }

    try {
      setSendingLink(true);
      await resendVendorLink({
        vendorEmail,
        vendorCompany,
        deadline: formattedDeadline,
        link,
        requestId,
        reason,
        sendEmail: resendFormData.sendEmail,
      });
      alert('Registration link resent successfully');
      setShowResendModal(false);
    } catch (e: any) {
      console.error(e);
      const msg = e?.message || (typeof e === 'string' ? e : 'Failed to resend link');
      alert(msg);
    } finally {
      setSendingLink(false);
    }
  };

  const appendNdaParam = (link: string, includeNda?: boolean, includeBuilder?: boolean) => {
    if (!link) return link;
    const url = new URL(link, window.location.origin);
    if (includeNda) url.searchParams.set("nda", "1");
    if (includeBuilder) url.searchParams.set("builder", "1");
    return url.toString();
  };

  const handleGenerateLink = async () => {
    if (!linkFormData.vendorCompany || !linkFormData.vendorEmail || !linkFormData.deadline) { alert("Please fill all required fields"); return; }
    try {
      setSendingLink(true);
      const resp: any = await sendVendorRegistrationLink({
        vendorEmail: linkFormData.vendorEmail,
        vendorCompany: linkFormData.vendorCompany,
        deadline: linkFormData.deadline,
        requestId: generatedRequestId || undefined,
        formToken: generatedFormToken || undefined,
        sendEmail: false,
      });
      const link = appendNdaParam(resp?.data?.link || '', linkFormData.includeNda, linkFormData.includeBuilder);
      setGeneratedLink(link);
      setGeneratedRequestId(resp?.data?.requestId || null);
      setGeneratedFormToken(resp?.data?.formToken || null);
      setShowLinkPanel(true);
      setLinkCopied(false);
    } catch (error) {
      console.error(error);
      alert("Failed to generate vendor link. Please try again.");
    } finally {
      setSendingLink(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(generatedLink);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  const handleSendLink = async () => {
    if (!linkFormData.vendorCompany || !linkFormData.vendorEmail || !linkFormData.deadline) {
      alert("Please fill all required fields");
      return;
    }
    try {
      setSendingLink(true);
      const resp: any = await sendVendorRegistrationLink({
        vendorEmail: linkFormData.vendorEmail,
        vendorCompany: linkFormData.vendorCompany,
        deadline: linkFormData.deadline,
        link: generatedLink || undefined,
        requestId: generatedRequestId || undefined,
        formToken: generatedFormToken || undefined,
        sendEmail: true,
      });
      const link = appendNdaParam(resp?.data?.link || generatedLink || '', linkFormData.includeNda, linkFormData.includeBuilder);
      setGeneratedLink(link);
      setGeneratedRequestId(resp?.data?.requestId || generatedRequestId);
      setGeneratedFormToken(resp?.data?.formToken || generatedFormToken);
      alert(`Vendor registration link sent to ${linkFormData.vendorEmail}`);
    } catch (error) {
      console.error(error);
      alert("Failed to send the vendor registration link. Please try again.");
    } finally {
      setSendingLink(false);
    }
  };

  const baseOnboarding = liveLoaded ? liveOnboardingVendors : vendors;
  const onboardingVendors = baseOnboarding.filter((v) => v.status === "Draft" || v.status === "Submitted" || v.status === "Revisions Requested" || v.status === "Pending Review" || v.status === "In Review" || v.status === "Expired");
  const pendingVendors = baseOnboarding.filter((v) => v.status === "Submitted" || v.status === "Revisions Requested" || v.status === "Pending Review" || v.status === "In Review");
  const rejectedVendors = baseOnboarding.filter((v) => v.status === "Rejected");
  const approvedOnboardingVendors = baseOnboarding.filter((v) => v.status === "Approved");

  const allMasterVendors = masterVendors;

  const filteredMasterVendors = allMasterVendors.filter((v) => {
    const q = masterSearch.toLowerCase();
    return (
      (!q ||
        v.vendorId.toLowerCase().includes(q) ||
        v.vendorName.toLowerCase().includes(q) ||
        v.contactPerson.toLowerCase().includes(q) ||
        v.gstNumber.toLowerCase().includes(q)) &&
      (masterCategoryFilter === "All" || v.vendorCategory === masterCategoryFilter) &&
      (masterTypeFilter === "All" || v.vendorType === masterTypeFilter) &&
      (masterCityFilter === "All" || v.city === masterCityFilter)
    );
  });

  useEffect(() => {
    setMasterPage(1);
  }, [masterSearch, masterCategoryFilter, masterTypeFilter, masterCityFilter]);

  const MASTER_ITEMS_PER_PAGE = 10;
  const paginatedMasterVendors = filteredMasterVendors.slice((masterPage - 1) * MASTER_ITEMS_PER_PAGE, masterPage * MASTER_ITEMS_PER_PAGE);
  const totalMasterPages = Math.ceil(filteredMasterVendors.length / MASTER_ITEMS_PER_PAGE) || 1;



  const buildMasterVendorRecord = (master: MasterVendor): VendorRegistration => ({
    id: master.id,
    submittedAt: "",
    status: "Approved",
    rejectionReason: null,
    companyProfile: {
      legalName: master.vendorName,
      contactPerson: master.contactPerson,
      mobile: master.contactPhone,
      email: master.contactEmail,
      gstin: master.gstNumber,
    },
    bankDetails: {},
    natureOfBusiness: {},
    experience: [],
    financial: [],
    equipmentList: [],
    personnel: [],
    compliance: master.fullData?.compliance || null,
    uploadedFiles: master.fullData?.uploadedFiles || {},
    documents: master.fullData?.documents || [],
    category: master.vendorCategory,
    city: master.city,
  });

  const openMasterVendorView = (master: MasterVendor) => {
    const approvedRecord = approvedOnboardingVendors.find((v) => v.id === master.registrationRequestId);
    setMasterDetailVendor(approvedRecord ?? buildMasterVendorRecord(master));
    setMasterDetailMeta(master);
  };

  const closeMasterVendorView = () => {
    setMasterDetailVendor(null);
    setMasterDetailMeta(null);
  };

  const getOnboardingBadge = (status: string, autoSubmittedAt?: string) => {
    // Show special badge for auto-submitted expired forms
    if (status === "Submitted" && autoSubmittedAt) {
      return "bg-amber-100 text-amber-700 border border-amber-300";
    }
    
    switch (status) {
      case "Draft": return "bg-gray-100 text-gray-600 border border-gray-300";
      case "Submitted": return "bg-blue-100 text-blue-700 border border-blue-300";
      case "Expired": return "bg-orange-100 text-orange-700 border border-orange-300";
      case "Revisions Requested": return "bg-amber-100 text-amber-700 border border-amber-300";
      default: return "bg-gray-100 text-gray-600 border border-gray-300";
    }
  };

  const docProgress = (uploaded = 0, total = 8) => (total ? Math.round((uploaded / total) * 100) : 0);

  return (
    <div className="min-h-screen bg-gray-50" style={{ fontFamily: "'Montserrat', sans-serif" }}>

      {/* ── Top Nav ── */}
      <nav className="bg-[#010073] text-white shadow-md">
        <div className="max-w-[1600px] mx-auto px-6 py-3.5 flex items-center justify-between">
          <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm hover:text-blue-200 transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </button>
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-blue-300" />
            <h1 className="text-sm font-semibold tracking-wide">Procurement Module</h1>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <div className="w-7 h-7 rounded-full bg-blue-900 border border-blue-700 flex items-center justify-center">
              <User className="w-3.5 h-3.5" />
            </div>
            <span className="text-gray-300 text-xs">Procurement Admin</span>
          </div>
        </div>
      </nav>

      {/* ── Tabs ── */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6">
          <div className="flex">
            {[
              { key: "registration", label: "Vendor Registration", count: onboardingVendors.length },
              { key: "masterdata", label: "Vendor Master Data", count: allMasterVendors.length },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`px-6 py-3.5 text-sm font-semibold border-b-2 transition-colors tracking-wide flex items-center gap-2 ${
                  activeTab === tab.key
                    ? "border-[#010073] text-[#010073]"
                    : "border-transparent text-gray-400 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  activeTab === tab.key
                    ? "bg-[#010073] text-white"
                    : "bg-gray-200 text-gray-600"
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Content ── */}
      <div className="max-w-[1600px] mx-auto px-6 py-5">

        {/* ══════════════ VENDOR REGISTRATION ══════════════ */}
        {activeTab === "registration" && (
          <div className="space-y-5">

            {/* Link Generator */}
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-sm font-semibold text-[#010073]">Vendor Registration Link Generator</h2>
                <p className="text-xs text-gray-500 mt-0.5">Generate secure onboarding links for new vendors. Vendors complete the form and upload required documents online.</p>
              </div>
              <div className="px-6 py-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  {[
                    { label: "Company Name", type: "text", key: "vendorCompany", placeholder: "Enter company name" },
                    { label: "Vendor Email", type: "email", key: "vendorEmail", placeholder: "vendor@company.com" },
                  ].map(({ label, type, key, placeholder }) => (
                    <div key={key}>
                      <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                        {label} <span className="text-red-500">*</span>
                      </label>
                      <input
                        type={type}
                        value={(linkFormData as any)[key]}
                        onChange={(e) => setLinkFormData({ ...linkFormData, [key]: e.target.value })}
                        placeholder={placeholder}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] transition-colors"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                      Submission Deadline <span className="text-red-500">*</span>
                    </label>
                    <DeadlineSelector
                      value={linkFormData.deadline}
                      onChange={(val) => setLinkFormData({ ...linkFormData, deadline: val })}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        id="includeNdaCheck"
                        type="checkbox"
                        checked={linkFormData.includeNda ?? true}
                        onChange={(e) => setLinkFormData({ ...linkFormData, includeNda: e.target.checked })}
                        className="w-4 h-4 accent-[#010073]"
                      />
                      <span className="text-xs font-semibold text-gray-700">Include NDA document step</span>
                      <span className="text-[10px] text-gray-400">(vendor will see the NDA tab in their form)</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        id="includeBuilderCheck"
                        type="checkbox"
                        checked={linkFormData.includeBuilder ?? false}
                        onChange={(e) => setLinkFormData({ ...linkFormData, includeBuilder: e.target.checked })}
                        className="w-4 h-4 accent-[#010073]"
                      />
                      <span className="text-xs font-semibold text-gray-700">Include builder section</span>
                      <span className="text-[10px] text-gray-400">(vendor will see the Technical Capability tab in their form)</span>
                    </label>
                  </div>
                  <button
                    onClick={handleGenerateLink}
                    className="flex items-center gap-2 px-5 py-2.5 bg-[#0dc74b] text-white rounded-md text-sm font-semibold hover:bg-[#0ab040] active:scale-[0.98] transition-all shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    Generate Vendor Form
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showLinkPanel ? "rotate-180" : ""}`} />
                  </button>
                </div>
                {showLinkPanel && generatedLink && (
                  <div className="mt-4 rounded-lg border border-[#0dc74b]/40 bg-gradient-to-br from-[#f0fdf4] to-[#f0f9f4] p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Generated Vendor Form Link</p>
                      <button onClick={() => setShowLinkPanel(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-md px-3 py-2 mb-3">
                      <a
                        href={generatedLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 text-xs text-[#010073] font-mono truncate select-all hover:underline cursor-pointer"
                      >
                        {generatedLink}
                      </a>
                      <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={handleCopyLink}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold border transition-all ${linkCopied ? "bg-[#0dc74b] text-white border-[#0dc74b]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {linkCopied ? "Copied!" : "Copy Link"}
                      </button>
                      <button
                        onClick={handleSendLink}
                        disabled={sendingLink}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-colors ${sendingLink ? "bg-[#010073]/60 text-white cursor-wait" : "bg-[#010073] text-white hover:bg-[#01006a]"}`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        {sendingLink ? "Sending..." : "Send Link"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setShowPendingPanel(true)}
                className="group bg-white border border-gray-200 rounded-lg p-5 shadow-sm hover:border-[#010073]/40 hover:shadow-md transition-all text-left cursor-pointer"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Pending Review</p>
                    <p className="text-4xl font-bold text-[#010073] leading-none">{pendingVendors.length}</p>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-11 h-11 rounded-lg bg-amber-100 flex items-center justify-center group-hover:bg-amber-200 transition-colors">
                      <Clock className="w-5 h-5 text-amber-600" />
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#010073] transition-colors" />
                  </div>
                </div>
                <div className="h-0.5 w-10 bg-amber-400 rounded-full mb-2" />
                <p className="text-xs text-gray-400 group-hover:text-gray-600 transition-colors">Click to view onboarding queue →</p>
              </button>

              <button
                onClick={() => setShowRejectedScreen(true)}
                className="group bg-white border border-gray-200 rounded-lg p-5 shadow-sm hover:border-red-300 hover:shadow-md transition-all text-left cursor-pointer"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Rejected Vendors</p>
                    <p className="text-4xl font-bold text-[#010073] leading-none">{rejectedVendors.length}</p>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-11 h-11 rounded-lg bg-red-100 flex items-center justify-center group-hover:bg-red-200 transition-colors">
                      <XCircle className="w-5 h-5 text-red-500" />
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-red-500 transition-colors" />
                  </div>
                </div>
                <div className="h-0.5 w-10 bg-red-400 rounded-full mb-2" />
                <p className="text-xs text-gray-400 group-hover:text-gray-600 transition-colors">Click to open rejection audit log →</p>
              </button>
            </div>

            {/* Onboarding Table */}
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-800">Active Onboarding Workflow</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Live queue — vendors under onboarding (Draft · Submitted · Revisions Requested · Expired)</p>
                </div>
                <span className="text-[10px] font-bold bg-[#010073]/10 text-[#010073] px-2.5 py-1 rounded-full uppercase tracking-wide">
                  {onboardingVendors.length} in queue
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["Vendor", "Category", "Status", "Submission Deadline", "Document Progress", "Last Updated", "Actions"].map((col) => (
                        <th key={col} className={`px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider ${col === "Actions" ? "text-center" : "text-left"}`}>
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {onboardingVendors.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-16 text-center">
                          <Building2 className="w-10 h-10 text-gray-200 mx-auto mb-3" />
                          <p className="text-sm text-gray-400 font-medium">No active onboarding vendors</p>
                        </td>
                      </tr>
                    ) : (
                      onboardingVendors.map((vendor, index) => {
                        const pct = docProgress(vendor.documentsUploaded, vendor.totalDocuments);
                        // Compute live — works for both seed vendors (no pre-computed value) and live API vendors
                        const formPct = vendor.completionPercentage ?? calculateCompletionPercentage({
                          companyProfile: vendor.companyProfile,
                          bankDetails: vendor.bankDetails,
                          natureOfBusiness: vendor.natureOfBusiness,
                          experience: vendor.experience,
                          financial: vendor.financial,
                          compliance: vendor.compliance,
                          escalationMatrix: vendor.escalationMatrix,
                        });
                        const isNearComplete = formPct >= 75;
                        const isMid = formPct >= 40 && formPct < 75;
                        return (
                          <tr key={vendor.id} className={`transition-colors hover:bg-blue-50/20 ${index % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                            <td className="px-4 py-3.5">
                              <div className="font-semibold text-gray-900">{vendor.companyProfile?.legalName || "N/A"}</div>
                              <div className="text-[11px] text-gray-400 mt-0.5">{vendor.companyProfile?.contactPerson || "—"}</div>
                            </td>
                            <td className="px-4 py-3.5 text-gray-600">{vendor.category}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getOnboardingBadge(vendor.status, vendor.autoSubmittedAt)}`}>
                                  {vendor.status}
                                </span>
                                {vendor.autoSubmittedAt && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-50 text-orange-700 border border-orange-200" title="Auto-submitted due to form expiration">
                                    Expired
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-gray-600">{vendor.deadline ? fmt(vendor.deadline) : "N/A"}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5 max-w-[160px]">
                                <div className="flex-1">
                                  <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden mb-1">
                                    <div
                                      className="h-full rounded-full transition-all duration-500"
                                      style={{
                                        width: `${formPct}%`,
                                        backgroundColor: isNearComplete ? "#0dc74b" : isMid ? "#60a5fa" : "#9ca3af",
                                      }}
                                    />
                                  </div>
                                  <div className="text-[10px] text-gray-500 font-medium">{pct}% docs · {formPct}% form</div>
                                </div>
                                {isNearComplete && <div className="w-2 h-2 rounded-full bg-[#0dc74b] shrink-0 animate-pulse" />}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                {isActivelyEditing(vendor.lastUpdatedAt) && (
                                  <div className="w-1.5 h-1.5 rounded-full bg-[#0dc74b] animate-pulse" title="Currently Editing" />
                                )}
                                <span className="text-xs text-gray-600">{formatTimeSinceUpdate(vendor.lastUpdatedAt)}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-center gap-1.5">
                                <button onClick={() => { setSelectedVendor(vendor); setShowDetailView(true); }} className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors">View</button>
                                {(vendor.status === "Submitted" || vendor.status === "Revisions Requested") && (
                                  <>
                                    <button onClick={() => { setSelectedVendor(vendor); setShowApproveModal(true); }} className="px-2.5 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors">Approve</button>
                                    <button onClick={() => { setSelectedVendor(vendor); setShowRejectModal(true); }} className="px-2.5 py-1 text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 rounded hover:bg-red-100 transition-colors">Reject</button>
                                  </>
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
          </div>
        )}

        {/* ══════════════ VENDOR MASTER DATA ══════════════ */}
        {activeTab === "masterdata" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Vendor Master Data</h2>
                <p className="text-xs text-gray-400 mt-0.5">Approved vendor records — permanent ERP master database</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => exportVendorsToExcel(filteredMasterVendors)}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-300 bg-emerald-50/40 rounded-md hover:bg-emerald-50 hover:border-emerald-400 transition-all text-emerald-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="text-xs font-semibold">Export</span>
                </button>
                <button
                  onClick={() => setShowBlacklistedPanel(true)}
                  className="flex items-center gap-2 px-3 py-1.5 border border-red-300 bg-red-50/40 rounded-md hover:bg-red-50 hover:border-red-400 transition-all group"
                >
                  <Shield className="w-3.5 h-3.5 text-red-600 group-hover:text-red-700" />
                  <span className="text-xs font-semibold text-red-700 group-hover:text-red-800">Blacklisted Vendors</span>
                  <span className="text-[10px] font-bold bg-red-100 text-red-700 px-1.5 py-0.5 rounded border border-red-200">
                    {blacklistedVendors.length}
                  </span>
                </button>
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 uppercase tracking-wide">
                  {filteredMasterVendors.length} vendors
                </span>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4">
              <div className="flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Search</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input type="text" value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} placeholder="Vendor ID, name, GST, contact..." className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073]" />
                  </div>
                </div>
                {[
                  { label: "Category", value: masterCategoryFilter, set: setMasterCategoryFilter, options: ["Electrical", "Civil", "Mechanical", "Plumbing", "HVAC", "Materials"] },
                  { label: "Vendor Type", value: masterTypeFilter, set: setMasterTypeFilter, options: ["Manufacturer", "Supplier", "Supplier & Installer", "Contractor", "Service Provider", "Trader"] },
                  { label: "City", value: masterCityFilter, set: setMasterCityFilter, options: ["Mumbai", "Pune", "Bengaluru", "Chennai", "Delhi", "Kolkata", "Hyderabad", "Gurugram"] },
                ].map(({ label, value, set, options }) => (
                  <div key={label}>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">{label}</label>
                    <select value={value} onChange={(e) => set(e.target.value)} className="pl-3 pr-8 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] bg-white appearance-none">
                      <option value="All">All</option>
                      {options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                ))}
                {(masterSearch || [masterCategoryFilter, masterTypeFilter, masterCityFilter].some((v) => v !== "All")) && (
                  <button onClick={() => { setMasterSearch(""); setMasterCategoryFilter("All"); setMasterTypeFilter("All"); setMasterCityFilter("All"); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-500 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors">
                    <X className="w-3.5 h-3.5" />Clear
                  </button>
                )}
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["Vendor ID", "Vendor Name", "Vendor Category", "GST Number", "Contact Person", "Contact Details", "Actions"].map((col) => (
                        <th key={col} className={`px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap ${col === "Actions" ? "text-center" : "text-left"}`}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredMasterVendors.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-16 text-center"><Search className="w-10 h-10 text-gray-200 mx-auto mb-3" /><p className="text-sm text-gray-400">No vendors match your filters</p></td></tr>
                    ) : (
                      paginatedMasterVendors.map((vendor, index) => (
                        <tr key={vendor.id} className={`transition-colors hover:bg-blue-50/20 ${index % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                          <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-[#010073] bg-blue-50 px-2 py-1 rounded border border-blue-200">{vendor.vendorId}</span></td>
                          <td className="px-4 py-3.5"><div className="font-semibold text-gray-900">{vendor.vendorName}</div><div className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{vendor.city}</div></td>
                          <td className="px-4 py-3.5"><span className="text-[11px] bg-[#010073]/8 text-[#010073] font-bold px-2 py-0.5 rounded">{vendor.vendorCategory}</span><div className="text-[10px] text-gray-500 mt-1.5 font-medium">{vendor.vendorType}</div></td>
                          <td className="px-4 py-3.5"><span className="font-mono text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{vendor.gstNumber}</span></td>
                          <td className="px-4 py-3.5"><div className="text-xs font-medium text-gray-800">{vendor.contactPerson}</div></td>
                          <td className="px-4 py-3.5"><div className="text-xs text-gray-700">{vendor.contactPhone}</div><div className="text-[11px] text-gray-400 mt-0.5">{vendor.contactEmail}</div></td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-center gap-1.5">
                              <button onClick={() => openMasterVendorView(vendor)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors" title="View"><Eye className="w-4 h-4" /></button>
                              <button onClick={() => { setSelectedMasterVendor(vendor); setShowBlacklistMasterModal(true); }} className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors" title="Blacklist Vendor"><Shield className="w-4 h-4" /></button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="p-1.5 text-gray-500 hover:bg-gray-100 rounded transition-colors" title="More Actions">
                                    <MoreVertical className="w-4 h-4" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                  <DropdownMenuItem
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      import("../utils/vendorPdfGenerator").then(({ printVendorRegistrationForm }) => {
                                        const vendorData = {
                                          vendorId: vendor.vendorId,
                                          vendorName: vendor.vendorName,
                                          email: vendor.contactEmail,
                                          companyName: vendor.fullData?.companyProfile?.legalName || vendor.vendorName,
                                          contactPerson: vendor.contactPerson,
                                          phone: vendor.contactPhone,
                                          approvedAt: vendor.fullData?.approvedAt || new Date().toISOString(),
                                          registrationData: vendor.fullData || {}
                                        };
                                        printVendorRegistrationForm(vendorData);
                                      }).catch(err => {
                                        console.error(err);
                                        alert("Failed to load PDF generator.");
                                      });
                                    }}
                                    className="cursor-pointer flex items-center gap-2 text-xs"
                                  >
                                    <Download className="w-3.5 h-3.5 text-emerald-600" /> Download PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (window.confirm(`Are you sure you want to resend the VRF to ${vendor.vendorName} for detail updates?`)) {
                                        handleResendUpdate(vendor);
                                      }
                                    }}
                                    className="cursor-pointer flex items-center gap-2 text-xs border-t border-gray-100 mt-1 pt-1"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-blue-600" /> Resend Update Form
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {filteredMasterVendors.length > 0 && (
                <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/60 flex items-center justify-between">
                  <p className="text-xs text-gray-400">Showing <strong className="text-gray-600">{(masterPage - 1) * MASTER_ITEMS_PER_PAGE + 1}-{Math.min(masterPage * MASTER_ITEMS_PER_PAGE, filteredMasterVendors.length)}</strong> of <strong className="text-gray-600">{filteredMasterVendors.length}</strong> vendors</p>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setMasterPage(p => Math.max(1, p - 1))} disabled={masterPage === 1} className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 text-gray-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Previous</button>
                    <span className="px-3 py-1 text-xs bg-[#010073] text-white rounded font-bold">{masterPage} of {totalMasterPages}</span>
                    <button onClick={() => setMasterPage(p => Math.min(totalMasterPages, p + 1))} disabled={masterPage === totalMasterPages} className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 text-gray-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ══ Pending Review Slide-Over ══ */}
      <SlideOver open={showPendingPanel} onClose={() => setShowPendingPanel(false)} title="Pending Review Queue" subtitle={`${pendingVendors.length} vendor${pendingVendors.length !== 1 ? "s" : ""} awaiting procurement review`}>
        {pendingVendors.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center px-6">
            <CheckCircle className="w-10 h-10 text-gray-200 mb-3" />
            <p className="text-sm text-gray-400 font-medium">No vendors pending review</p>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            {pendingVendors.map((vendor) => (
              <div key={vendor.id} className="bg-white border border-gray-200 rounded-lg p-4 hover:border-[#010073]/30 hover:shadow-sm transition-all">
                {/* Vendor header */}
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900">{vendor.companyProfile?.legalName || "N/A"}</h4>
                    <p className="text-xs text-gray-400 mt-0.5">{vendor.companyProfile?.contactPerson || "—"}</p>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    vendor.status === "Revisions Requested"
                      ? "bg-amber-100 text-amber-700 border-amber-200"
                      : "bg-blue-100 text-blue-700 border-blue-200"
                  }`}>
                    {vendor.status === "Revisions Requested" ? "Revisions Req." : "Submitted"}
                  </span>
                </div>

                {/* Info grid */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="bg-gray-50 rounded px-2.5 py-1.5">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide font-bold">Category</p>
                    <p className="text-xs font-semibold text-gray-700 mt-0.5">{vendor.category}</p>
                  </div>
                  <div className="bg-gray-50 rounded px-2.5 py-1.5">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide font-bold">Deadline</p>
                    <p className="text-xs font-semibold text-gray-700 mt-0.5">{vendor.deadline ? fmt(vendor.deadline) : "N/A"}</p>
                  </div>
                </div>

                {/* Completion Progress */}
                <div className="mb-3">
                  {(() => {
                    const detailPct = vendor.completionPercentage ?? calculateCompletionPercentage({
                      companyProfile: vendor.companyProfile,
                      bankDetails: vendor.bankDetails,
                      natureOfBusiness: vendor.natureOfBusiness,
                      experience: vendor.experience,
                      financial: vendor.financial,
                      compliance: vendor.compliance,
                      escalationMatrix: vendor.escalationMatrix,
                    });
                    return (<>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide font-bold">Form Completion</p>
                    <span className="text-xs font-bold text-[#010073]">{detailPct}%</span>
                  </div>
                  <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${detailPct}%`,
                        backgroundColor: detailPct >= 75 ? "#0dc74b" : detailPct >= 40 ? "#60a5fa" : "#010073",
                      }}
                    />
                  </div>
                    </>);
                  })()}
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-[10px] text-gray-500">
                      {isActivelyEditing(vendor.lastUpdatedAt) && (
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0dc74b] animate-pulse" />
                          Currently Editing
                        </span>
                      )}
                      {!isActivelyEditing(vendor.lastUpdatedAt) && (
                        <span>Updated {formatTimeSinceUpdate(vendor.lastUpdatedAt)}</span>
                      )}
                    </p>
                  </div>
                </div>
                {vendor.status === "Revisions Requested" && vendor.rejectionReason && (
                  <div className="mb-3 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wide mb-0.5">Correction Issue</p>
                    <p className="text-xs text-amber-800 leading-relaxed line-clamp-2">{vendor.rejectionReason}</p>
                  </div>
                )}

                {/* TOP ACTION: View */}
                <button
                  onClick={() => { setSelectedVendor(vendor); setShowDetailView(true); setShowPendingPanel(false); }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 mb-2 text-xs font-bold text-[#010073] bg-[#010073]/5 border border-[#010073]/20 rounded hover:bg-[#010073]/10 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View
                </button>

                {/* Divider */}
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex-1 h-px bg-gray-100" />
                  <span className="text-[10px] text-gray-300 uppercase tracking-wider font-bold">Decision</span>
                  <div className="flex-1 h-px bg-gray-100" />
                </div>

                {/* BOTTOM ACTIONS: Accept / Reject */}

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => { setSelectedVendor(vendor); setShowApproveModal(true); setShowPendingPanel(false); }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Accept
                  </button>

                  <button
                    onClick={() => { setSelectedVendor(vendor); setShowRejectModal(true); setShowPendingPanel(false); }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded hover:bg-red-100 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>

                  <button
                    onClick={() => { openResendModal(vendor); }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-xs font-bold text-[#010073] bg-white border border-gray-200 rounded hover:bg-gray-50 transition-colors"
                    title="Resend registration link"
                  >
                    <RefreshCcw className="w-3.5 h-3.5" />
                    Resend
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SlideOver>

      {/* ══ Rejected History Full-Screen ══ */}
      {showRejectedScreen && !vfrVendor && (
        <RejectedHistoryScreen
          vendors={rejectedVendors}
          onClose={() => setShowRejectedScreen(false)}
          onViewDetails={(v) => setVfrVendor(v)}
        />
      )}

      {/* ══ VRF Review Full-Screen ══ */}
      {vfrVendor && (
        <VRFReviewScreen
          vendor={vfrVendor}
          onClose={() => setVfrVendor(null)}
        />
      )}

      {/* ══ Master Vendor Full-Screen ══ */}
      {masterDetailVendor && masterDetailMeta && (
        <MasterVendorDetailScreen
          vendor={masterDetailVendor}
          masterVendor={masterDetailMeta}
          onClose={closeMasterVendorView}
          onSaved={fetchMasterVendors}
        />
      )}

      {/* ══ Detail Modal (onboarding view - left pane) ══ */}
      {showDetailView && selectedVendor && (
        <>
          <div className="fixed inset-0 bg-black/40 z-[299]" onClick={() => { setShowDetailView(false); setDashboardPreviewUrl(null); }} />
          <div className="fixed top-0 left-0 h-full w-[48%] min-w-[420px] max-w-[760px] bg-white z-[300] flex flex-col overflow-hidden shadow-2xl border-r border-gray-200">
            <div className="bg-[#010073] text-white shrink-0">
              <div className="px-5 py-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Vendor Detail Review</h2>
                  <p className="text-[11px] text-blue-300 mt-0.5">{selectedVendor.companyProfile?.legalName}</p>
                </div>
                <button onClick={() => { setShowDetailView(false); setDashboardPreviewUrl(null); }} className="text-white/60 hover:text-white transition-colors p-1.5"><X className="w-5 h-5" /></button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 bg-white">
              <VendorDetailContent 
                vendor={selectedVendor} 
                gstAction={<GstVerificationFlow vendor={selectedVendor} />}
                onViewDocument={handleDashboardViewInPane}
              />
            </div>
            
            <div className="px-5 py-4 border-t border-gray-200 bg-gray-50 shrink-0 flex items-center justify-end gap-3">
              <button onClick={() => { setShowDetailView(false); setDashboardPreviewUrl(null); }} className="px-5 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors">Close</button>
              {(selectedVendor.status === "Submitted" || selectedVendor.status === "Revisions Requested") && (
                <>
                  <button onClick={() => { setShowDetailView(false); setShowCorrectionModal(true); }} className="px-4 py-2 bg-amber-500 text-white rounded-md text-xs font-semibold hover:bg-amber-600 transition-colors">Request Correction</button>
                  <button onClick={() => { setShowDetailView(false); setShowRejectModal(true); }} className="px-4 py-2 bg-red-600 text-white rounded-md text-xs font-semibold hover:bg-red-700 transition-colors">Reject</button>
                  <button onClick={() => { setShowDetailView(false); setShowApproveModal(true); }} className="px-4 py-2 bg-[#0dc74b] text-white rounded-md text-xs font-semibold hover:bg-[#0ab040] transition-colors">Approve Vendor</button>
                </>
              )}
            </div>
          </div>

          {dashboardPreviewUrl && (
            <div className="fixed top-0 right-0 h-full w-[52%] bg-gray-50 z-[300] flex flex-col shadow-2xl border-l border-gray-200 animate-in slide-in-from-right duration-300">
              <div className="bg-white border-b border-gray-200 px-5 py-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-blue-50 rounded flex items-center justify-center text-blue-600">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{dashboardPreviewDocName}</h3>
                    <p className="text-xs text-gray-500">Document Preview</p>
                  </div>
                </div>
                <button onClick={() => { setDashboardPreviewUrl(null); setDashboardPreviewDocName(""); }} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 p-0">
                {dashboardPreviewUrl === "__NOT_FOUND__" ? (
                  <div className="h-full flex flex-col items-center justify-center text-gray-400">
                    <FileText className="w-12 h-12 mb-3 text-gray-300" />
                    <p>Document not found or inaccessible.</p>
                  </div>
                ) : (
                  <iframe src={dashboardPreviewUrl} className="w-full h-full border-0" title={dashboardPreviewDocName} />
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ══ Approve Modal ══ */}
      {showApproveModal && selectedVendor && (
        <div className="fixed inset-0 bg-black/50 z-[210] flex items-center justify-center p-4" onClick={() => setShowApproveModal(false)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-[#0dc74b]">
              <h2 className="text-sm font-semibold text-white">Approve Vendor</h2>
              <button onClick={() => setShowApproveModal(false)} className="text-white/70 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-emerald-100 flex items-center justify-center shrink-0"><CheckCircle className="w-6 h-6 text-emerald-600" /></div>
                <div><p className="text-sm font-semibold text-gray-900">{selectedVendor.companyProfile?.legalName}</p><p className="text-xs text-gray-400">{selectedVendor.category}</p></div>
              </div>
              <p className="text-sm text-gray-600 mb-5 leading-relaxed">Approving this vendor will add them to the Vendor Master Data as an active approved record.</p>
              <div className="flex gap-3">
                <button onClick={() => setShowApproveModal(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
                <button onClick={() => handleApprove(selectedVendor)} disabled={isApproving} className={`flex-1 px-4 py-2.5 bg-[#0dc74b] text-white rounded-md text-sm font-semibold hover:bg-[#0ab040] ${isApproving ? 'opacity-70 cursor-wait' : ''}`}>{isApproving ? 'Approving...' : 'Confirm Approval'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Correction Modal ══ */}
      {showCorrectionModal && selectedVendor && (
        <div className="fixed inset-0 bg-black/50 z-[210] flex items-center justify-center p-4" onClick={() => { setShowCorrectionModal(false); setCorrectionReason(""); }}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-amber-600">
              <h2 className="text-sm font-semibold text-white">Request Correction</h2>
              <button onClick={() => { setShowCorrectionModal(false); setCorrectionReason(""); }} className="text-white/70 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center shrink-0"><AlertTriangle className="w-6 h-6 text-amber-600" /></div>
                <div><p className="text-sm font-semibold text-gray-900">{selectedVendor.companyProfile?.legalName}</p><p className="text-xs text-gray-400">{selectedVendor.category}</p></div>
              </div>
              <div className="mb-5">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Correction Note <span className="text-red-500">*</span></label>
                <textarea value={correctionReason} onChange={(e) => setCorrectionReason(e.target.value)} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400 resize-none" placeholder="Provide a detailed note about what needs to be fixed..." />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowCorrectionModal(false); setCorrectionReason(""); }} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
                <button onClick={handleRequestCorrection} className="flex-1 px-4 py-2.5 bg-amber-600 text-white rounded-md text-sm font-semibold hover:bg-amber-700">Send Request</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Reject Modal ══ */}
      {showRejectModal && selectedVendor && (
        <div className="fixed inset-0 bg-black/50 z-[210] flex items-center justify-center p-4" onClick={() => { setShowRejectModal(false); setRejectionReason(""); }}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-red-600">
              <h2 className="text-sm font-semibold text-white">Reject Vendor</h2>
              <button onClick={() => { setShowRejectModal(false); setRejectionReason(""); }} className="text-white/70 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-red-100 flex items-center justify-center shrink-0"><XCircle className="w-6 h-6 text-red-600" /></div>
                <div><p className="text-sm font-semibold text-gray-900">{selectedVendor.companyProfile?.legalName}</p><p className="text-xs text-gray-400">{selectedVendor.category}</p></div>
              </div>
              <div className="mb-5">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Rejection Reason <span className="text-red-500">*</span></label>
                <textarea value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-red-400/30 focus:border-red-400 resize-none" placeholder="Provide a detailed reason (e.g., incomplete documentation, failed verification...)" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowRejectModal(false); setRejectionReason(""); }} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
                <button onClick={handleReject} disabled={isRejecting} className={`flex-1 px-4 py-2.5 bg-red-600 text-white rounded-md text-sm font-semibold hover:bg-red-700 ${isRejecting ? 'opacity-70 cursor-wait' : ''}`}>{isRejecting ? 'Rejecting...' : 'Confirm Rejection'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Resend Modal ══ */}
      {showResendModal && (
        <div className="fixed inset-0 bg-black/50 z-[210] flex items-center justify-center p-4" onClick={() => setShowResendModal(false)}>
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-[#010073]">
              <div>
                <h2 className="text-sm font-semibold text-white">Resend Registration Link</h2>
                <p className="text-[11px] text-blue-200 mt-0.5">Resend onboarding form with optional admin note</p>
              </div>
              <button onClick={() => setShowResendModal(false)} className="text-white/70 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-blue-100 flex items-center justify-center shrink-0"><Send className="w-5 h-5 text-blue-600" /></div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{resendFormData.vendorCompany || 'Vendor'}</p>
                  <p className="text-xs text-gray-400">{resendFormData.vendorEmail || '—'}</p>
                </div>
              </div>

              <div className="bg-gray-50 border border-gray-100 rounded p-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Message to Vendor (optional)</p>
                <textarea value={resendFormData.reason} onChange={(e) => setResendFormData({ ...resendFormData, reason: e.target.value })} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] resize-none" placeholder="Add a short note for the vendor (e.g., please correct missing signature)..." />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">New Submission Deadline</label>
                <input type="date" value={resendFormData.deadline || ''} onChange={(e) => setResendFormData({ ...resendFormData, deadline: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073]" />
              </div>

              <div className="flex items-center gap-3">
                <input id="sendEmail" type="checkbox" checked={resendFormData.sendEmail} onChange={(e) => setResendFormData({ ...resendFormData, sendEmail: e.target.checked })} className="w-4 h-4" />
                <label htmlFor="sendEmail" className="text-sm text-gray-700">Send email to vendor</label>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-3">
              <button onClick={() => setShowResendModal(false)} className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={handleResend} className={`px-4 py-2 bg-[#010073] text-white rounded-md text-sm font-semibold hover:bg-[#01006a] ${sendingLink ? 'opacity-70 cursor-wait' : ''}`}>
                <Send className="w-4 h-4 inline-block mr-2" />
                {sendingLink ? 'Sending...' : 'Resend'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ Blacklist Modal ══ */}
      {showBlacklistModal && selectedVendor && (
        <div className="fixed inset-0 bg-black/60 z-[210] flex items-center justify-center p-4" onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }}>
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-900">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-red-400" />
                <h2 className="text-sm font-semibold text-white">Blacklist Vendor</h2>
              </div>
              <button onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }} className="text-white/70 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-red-900 mb-1">Critical Action Warning</p>
                    <p className="text-xs text-red-700 leading-relaxed">Blacklisting permanently blocks this vendor from all future procurement processes. This action is irreversible and reserved for fraud, repeated failures, or legal violations.</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center shrink-0 border-2 border-red-500"><Shield className="w-6 h-6 text-red-600" /></div>
                <div><p className="text-sm font-semibold text-gray-900">{selectedVendor.companyProfile?.legalName}</p><p className="text-xs text-gray-400">{selectedVendor.category}</p></div>
              </div>
              <div className="mb-5">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Blacklist Reason <span className="text-red-500">*</span></label>
                <textarea value={blacklistReason} onChange={(e) => setBlacklistReason(e.target.value)} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-red-400/30 focus:border-red-400 resize-none" placeholder="Provide detailed justification (e.g., fraud detected, repeated contract failures, legal violations...)" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
                <button onClick={handleBlacklist} className="flex-1 px-4 py-2.5 bg-gray-900 text-white rounded-md text-sm font-semibold hover:bg-gray-800 flex items-center justify-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Confirm Blacklist
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Blacklist Master Vendor Modal ══ */}
      {showBlacklistMasterModal && selectedMasterVendor && (
        <div className="fixed inset-0 bg-black/60 z-[210] flex items-center justify-center p-4" onClick={() => { setShowBlacklistMasterModal(false); setMasterBlacklistReason(""); }}>
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-red-200 bg-red-600">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-white" />
                <h2 className="text-sm font-semibold text-white">Blacklist Vendor — Compliance Action</h2>
              </div>
              <button onClick={() => { setShowBlacklistMasterModal(false); setMasterBlacklistReason(""); }} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-red-900 mb-1">Governance Warning — Irreversible Action</p>
                    <p className="text-xs text-red-700 leading-relaxed">This action removes the vendor from the approved master database and permanently blocks them from all procurement activities. Reserved for fraud, compliance violations, or critical policy breaches.</p>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Vendor ID</p>
                    <p className="text-sm font-mono font-bold text-[#010073]">{selectedMasterVendor.vendorId}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Category</p>
                    <p className="text-sm font-semibold text-gray-800">{selectedMasterVendor.vendorCategory}</p>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Vendor Name</p>
                  <p className="text-sm font-bold text-gray-900">{selectedMasterVendor.vendorName}</p>
                </div>
              </div>
              <div className="mb-5">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Blacklist Reason <span className="text-red-600">*</span></label>
                <textarea value={masterBlacklistReason} onChange={(e) => setMasterBlacklistReason(e.target.value)} rows={5} className="w-full px-3 py-2.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 resize-none" placeholder="Document the compliance issue, fraud detection, or policy violation that requires blacklisting..." />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowBlacklistMasterModal(false); setMasterBlacklistReason(""); }} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-md text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
                <button onClick={async () => {
                  if (!masterBlacklistReason.trim()) { alert("Please provide a blacklist reason for audit compliance"); return; }
                  try {
                    const isSeed = !isUUID(selectedMasterVendor.id);
                    if (isSeed) {
                      const newBlacklistedVendor: VendorRegistration = {
                        id: selectedMasterVendor.id,
                        submittedAt: new Date().toISOString().split("T")[0],
                        status: "Blacklisted",
                        blacklistReason: masterBlacklistReason,
                        blacklistedAt: new Date().toISOString().split("T")[0],
                        blacklistedBy: "Procurement Admin",
                        rejectionReason: null,
                        companyProfile: {
                          legalName: selectedMasterVendor.vendorName,
                          contactPerson: selectedMasterVendor.contactPerson,
                          mobile: selectedMasterVendor.contactPhone,
                          email: selectedMasterVendor.contactEmail,
                          gstin: selectedMasterVendor.gstNumber,
                        },
                        bankDetails: {},
                        natureOfBusiness: {},
                        experience: [],
                        financial: [],
                        equipmentList: [],
                        personnel: [],
                        compliance: {},
                        category: selectedMasterVendor.vendorCategory,
                        city: selectedMasterVendor.city,
                      };
                      setMasterVendors(masterVendors.filter((v) => v.id !== selectedMasterVendor.id));
                      setBlacklistedVendors((prev) =>
                        prev.some((item) => item.id === newBlacklistedVendor.id)
                          ? prev.map((item) => (item.id === newBlacklistedVendor.id ? newBlacklistedVendor : item))
                          : [...prev, newBlacklistedVendor]
                      );
                      alert("Demo/Seed master vendor blacklisted locally!");
                    } else {
                      // The blacklist endpoint expects the VendorRegistrationRequest UUID
                      // (createdFromRequestId), not the Vendor table's own vendorId.
                      const registrationRequestId = selectedMasterVendor.registrationRequestId;
                      if (!registrationRequestId) {
                        alert("Cannot blacklist this vendor: no linked registration request found.");
                        return;
                      }
                      const resp: any = await blacklistVendor(registrationRequestId, masterBlacklistReason);
                      if (resp?.success || resp?.data) {
                        console.log(`✅ Vendor blacklisted successfully`);
                        await fetchLive();
                        await fetchMasterVendors();
                        await syncBlacklistedVendor();
                        alert("Vendor blacklisted successfully! They will now appear in the Rejected/Blacklisted Vendors tab.");
                      }
                    }
                  } catch (error) {
                    console.error(`❌ Error blacklisting vendor:`, error);
                    alert("Failed to blacklist vendor. Please try again.");
                  } finally {
                    setShowBlacklistMasterModal(false);
                    setSelectedMasterVendor(null);
                    setMasterBlacklistReason("");
                  }
                }} className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-md text-sm font-semibold hover:bg-red-700 transition-colors flex items-center justify-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Confirm Blacklist
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* ══ Blacklisted Vendors Slide-Over ══ */}
      <SlideOver open={showBlacklistedPanel} onClose={() => setShowBlacklistedPanel(false)} title="Blacklisted Vendors — Compliance Registry" subtitle={`${blacklistedVendors.length} vendor${blacklistedVendors.length !== 1 ? "s" : ""} permanently blocked from procurement`}>
        {blacklistedVendors.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center px-6">
            <Shield className="w-10 h-10 text-gray-200 mb-3" />
            <p className="text-sm text-gray-400 font-medium">No blacklisted vendors</p>
            <p className="text-xs text-gray-400 mt-1">Clean compliance registry</p>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            {blacklistedVendors.map((vendor) => (
              <div key={vendor.id} className="bg-white border border-red-200 rounded-lg p-4 hover:border-red-300 hover:shadow-sm transition-all">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900">{vendor.companyProfile?.legalName || "N/A"}</h4>
                    <div className="flex items-center gap-1 text-[11px] text-gray-400 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      {vendor.city || "—"} · {vendor.category}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white">
                    <Shield className="w-2.5 h-2.5" />
                    Blacklisted
                  </span>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 mb-3">
                  <p className="text-[10px] font-bold text-red-600 uppercase tracking-wide mb-1">Blacklist Reason</p>
                  <p className="text-xs text-red-900 leading-relaxed">{vendor.blacklistReason || "Policy violation."}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-gray-50 rounded px-2.5 py-1.5 border border-gray-200">
                    <p className="text-[10px] text-gray-500 uppercase tracking-wide font-bold">Blacklisted Date</p>
                    <p className="text-xs font-semibold text-gray-800 mt-0.5">{fmt(vendor.blacklistedAt || vendor.submittedAt)}</p>
                  </div>
                  <div className="bg-gray-50 rounded px-2.5 py-1.5 border border-gray-200">
                    <p className="text-[10px] text-gray-500 uppercase tracking-wide font-bold">Blacklisted By</p>
                    <p className="text-xs font-semibold text-gray-800 mt-0.5">{vendor.blacklistedBy || "Procurement"}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-end">
                  <button onClick={() => { setSelectedVendor(vendor); setShowDetailView(true); setShowBlacklistedPanel(false); }} className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-gray-600 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors">
                    <Eye className="w-3 h-3" />
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SlideOver>
    </div>
  );
}
