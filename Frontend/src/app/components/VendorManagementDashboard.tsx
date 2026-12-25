import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router";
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
  FileSearch,
  Ban,
  ExternalLink,
  Save,
  Pencil,
  MoreVertical,
  FileSpreadsheet,
  Mail,
  Trash2,
} from "lucide-react";
import { getOnboardingVendors, sendVendorRegistrationLink, rejectVendor, approveVendor, resendVendorLink, updateVendorMaster, blacklistVendor, getMasterVendors, requestCorrectionFromVendor, getBlacklistedVendors } from "../services/procurementApi";
import { calculateCompletionPercentage, formatTimeSinceUpdate, isActivelyEditing } from "../services/workflowCalculations";
import { exportVendorsToExcel } from "../utils/vendorExcelGenerator";
import { listFiles as getAllFiles } from "../utils/supabaseStorage";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { DateInput } from "./ui/date-input";

import { askConfirm } from "./ui/confirm-dialog";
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
  status: "Draft" | "Submitted" | "Approved" | "Rejected" | "Expired" | "Revise" | "Blacklisted" | "Pending Review" | "In Review";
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
      const files = await getAllFiles(folder);
      if (files.length > 0) {
        return {
          name: files[0].key,
          downloadURL: files[0].downloadURL,
          storagePath: files[0].key,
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

const ONBOARDING_SEED: VendorRegistration[] = [];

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
      <div className="bg-card rounded-card shadow-overlay w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border rounded-t-lg">
          <div>
            <h3 className="text-body font-semibold text-foreground">Document Viewer</h3>
            <p className="text-caption text-muted-foreground mt-0.5">{vendorName}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground/70 hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-2 max-h-[60vh] overflow-y-auto">
          {attachedItems.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-4">No documents attached.</p>
          ) : (
            attachedItems.map((itemName) => (
              <div key={itemName} className="flex items-center justify-between bg-muted border border-border rounded-card px-4 py-3 hover:bg-muted transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-crit-soft rounded flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-crit" />
                  </div>
                  <div>
                    <p className="text-body font-medium text-foreground">{itemName}</p>
                    <p className="text-caption text-muted-foreground/70">{getVendorUploadedFileName(uploadedFiles[itemName], itemName)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleView(itemName)} className="flex items-center gap-1.5 px-3 py-1.5 text-caption font-semibold text-primary bg-primary/5 border border-primary/20 rounded hover:bg-primary/10 transition-colors">
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                  <button onClick={() => handleDownload(itemName)} className="flex items-center gap-1.5 px-3 py-1.5 text-caption font-semibold text-muted-foreground bg-card border border-border rounded hover:bg-muted transition-colors">
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="px-5 pb-4 flex justify-end">
          <button onClick={onClose} className="px-4 py-2 text-body font-medium text-muted-foreground border border-border rounded-field hover:bg-muted transition-colors">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

const VendorDetailSection = ({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) => (
  <div className="bg-card rounded-card border border-border overflow-hidden">
    <div className="flex items-center gap-2.5 px-5 py-3.5 bg-primary/5 border-b border-border">
      <div className="w-7 h-7 rounded bg-primary/10 flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5 text-primary" />
      </div>
      <h3 className="text-label text-primary">{title}</h3>
    </div>
    <div className="p-5">{children}</div>
  </div>
);

const VendorDetailField = ({ label, value, span = false, action }: { label: string; value?: string; span?: boolean; action?: React.ReactNode }) => (
  <div className={span ? "col-span-2" : ""}>
    <p className="text-label text-muted-foreground  mb-0.5">{label}</p>
    <div className="flex items-center gap-2">
      <p className="text-body text-foreground font-medium">{value || "-"}</p>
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
      <div className="grid grid-cols-1 @5xl:grid-cols-2 gap-4">
        <VendorDetailSection icon={Building2} title="Company Profile">
          <div className="grid grid-cols-1 @lg:grid-cols-2 gap-x-6 gap-y-4">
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
            <VendorDetailField label="GSTIN" value={vendor.companyProfile?.gstDetails?.length > 0 ? vendor.companyProfile.gstDetails.map((g:any) => `${g.state ? g.state + ': ' : ''}${g.gstin}`).join(' | ') : vendor.companyProfile?.gstin} action={gstAction} />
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
          <div className="grid grid-cols-1 @lg:grid-cols-2 gap-x-6 gap-y-4">
            <VendorDetailField label="Bank Name" value={vendor.bankDetails?.bankName} />
            <VendorDetailField label="Branch" value={vendor.bankDetails?.branch} />
            <VendorDetailField label="Account Name" value={vendor.bankDetails?.accountName} />
            <VendorDetailField label="Account Number" value={vendor.bankDetails?.accountNumber} />
            <VendorDetailField label="IFSC Code" value={vendor.bankDetails?.ifscCode} />
            <VendorDetailField label="MICR Code" value={vendor.bankDetails?.micrCode} />
            <VendorDetailField label="Cancelled Cheque Submitted" value={vendor.bankDetails?.cancelledCheque ? "Yes" : "No"} />
          </div>
          {bankNote && (
            <div className="mt-4 p-3 bg-warn-soft border border-warn/20 rounded-card">
              <p className="text-caption text-warn font-semibold flex items-center gap-1.5">{bankNote}</p>
            </div>
          )}
        </VendorDetailSection>
      </div>

      <div className="grid grid-cols-1 @5xl:grid-cols-2 gap-4">
        <VendorDetailSection icon={BarChart2} title="Nature of Business">
          <div className="grid grid-cols-1 @md:grid-cols-2 gap-3">
            {businessCategories.map((item) => (
              <div key={item.label} className="rounded-card border border-border bg-muted px-4 py-3">
                <p className="text-caption text-muted-foreground/70 font-semibold">{item.label}</p>
                <p className="text-body text-foreground mt-1 font-semibold">{item.value ? 'Yes' : 'No'}</p>
              </div>
            ))}
          </div>
        </VendorDetailSection>

        <VendorDetailSection icon={BarChart2} title="Financial Details">
          {vendor.financial && vendor.financial.length > 0 ? (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-body">
                <thead>
                  <tr className="bg-muted">
                    {['Financial Year', 'Turnover', 'Net Profit', 'CA Certified'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-label text-muted-foreground  border-b border-border">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vendor.financial.map((f: any, i: number) => (
                    <tr key={i} className="border-b border-border">
                      <td className="px-3 py-2.5 text-body font-medium text-foreground">{f.year || `Year ${i + 1}`}</td>
                      <td className="px-3 py-2.5 text-body text-foreground">{f.turnover || '-'}</td>
                      <td className="px-3 py-2.5 text-body text-foreground">{f.netProfit || '-'}</td>
                      <td className="px-3 py-2.5 text-body text-foreground">{f.caCertified || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-6"><p className="text-body text-muted-foreground/70">No financial records submitted</p></div>
          )}
        </VendorDetailSection>
      </div>

      <div className="grid grid-cols-1 @5xl:grid-cols-2 gap-4">
        <VendorDetailSection icon={Briefcase} title="Experience Details">
          {vendor.experience && vendor.experience.length > 0 ? (
            <div className="space-y-3">
              {vendor.experience.map((exp: any, i: number) => (
                <div key={i} className="bg-muted border border-border rounded-card px-4 py-3">
                  <p className="text-body font-semibold text-foreground">{exp.projectName || 'Project'}</p>
                  <div className="mt-2 grid gap-2 text-body text-foreground">
                    <div><span className="font-semibold">Client:</span> {exp.clientName || '-'}</div>
                    <div><span className="font-semibold">Location:</span> {exp.location || '-'}</div>
                    <div><span className="font-semibold">Description:</span> {exp.workDescription || '-'}</div>
                    <div className="flex flex-wrap gap-4 pt-1 text-caption text-muted-foreground">
                      <span>Contract: {exp.contractValue || '-'}</span>
                      <span>Year: {exp.year || '-'}</span>
                      <span>Status: {exp.completionStatus || '-'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 text-body text-muted-foreground/70">No experience records submitted</div>
          )}
        </VendorDetailSection>

        <VendorDetailSection icon={Wrench} title="Technical Capability">
          {vendor.equipmentList && vendor.equipmentList.length > 0 ? (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-body">
                <thead>
                  <tr className="bg-muted">
                    {['Equipment / Machinery', 'Capacity / Specification', 'Quantity', 'Owned / Hired'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-label text-muted-foreground  border-b border-border">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vendor.equipmentList.map((eq: any, i: number) => (
                    <tr key={i} className="border-b border-border">
                      <td className="px-3 py-2.5 text-body text-foreground">{eq.name || '-'}</td>
                      <td className="px-3 py-2.5 text-body text-foreground">{eq.capacity || '-'}</td>
                      <td className="px-3 py-2.5 text-body text-foreground">{eq.quantity || '-'}</td>
                      <td className="px-3 py-2.5 text-body text-foreground">{eq.ownedHired || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-6 text-body text-muted-foreground/70">No equipment details submitted</div>
          )}
          {vendor.personnel && vendor.personnel.length > 0 && (
            <div className="mt-4">
              <p className="text-label text-muted-foreground  mb-2">Key Personnel</p>
              {vendor.personnel.map((p: any, i: number) => (
                <div key={i} className="flex items-center gap-3 bg-muted border border-border rounded-card px-4 py-2.5">
                  <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <div>
                    <p className="text-body font-semibold text-foreground">{p.designation || '-'}</p>
                    <p className="text-caption text-muted-foreground">{p.qualification || '-'} · {p.experience || '-'} yrs</p>
                    <p className="text-caption text-muted-foreground">{p.certification || '-'}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </VendorDetailSection>
      </div>

      <VendorDetailSection icon={ClipboardCheck} title="Compliance & Declaration">
        <div className="grid grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-3 gap-3">
          {complianceDisplayItems.map((label) => {
            const uploadedFile = getVendorDocumentFile(vendor, label);
            const canView = !!getVendorUploadedFileUrl(uploadedFile);
            const val = getComplianceValue(vendor.compliance, label) || canView;
            return (
              <div key={label} className={`rounded-card border px-4 py-3 flex items-center gap-3 ${val ? 'bg-good-soft border-good/20' : 'bg-crit-soft border-crit/20'}`}>
                {val ? <CheckCircle className="w-4 h-4 text-good shrink-0" /> : <XCircle className="w-4 h-4 text-crit shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className={`text-caption font-semibold ${val ? 'text-good' : 'text-crit'}`}>{label}</p>
                  {canView && (
                    <p className="text-caption text-muted-foreground truncate mt-0.5" title={getVendorUploadedFileName(uploadedFile, label)}>
                      {getVendorUploadedFileName(uploadedFile, label)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onViewDocument ? onViewDocument(label) : openVendorDocumentForLabel(vendor, label)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-caption font-semibold rounded border border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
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
          <div className="mt-3 p-3 bg-crit-soft border border-crit/20 rounded-card">
            <p className="text-caption text-crit font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              No compliance declaration was submitted by this vendor.
            </p>
          </div>
        )}
      </VendorDetailSection>

      <VendorDetailSection icon={User} title="Business Escalation Matrix">
        {vendor.escalationMatrix && vendor.escalationMatrix.length > 0 ? (
          <div className="overflow-x-auto min-w-0">
            <table className="w-full text-body">
              <thead>
                <tr className="bg-muted">
                  {['Sr.', 'Department', 'Name', 'Designation', 'Email', 'Mobile'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-label text-muted-foreground  border-b border-border">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vendor.escalationMatrix.map((row: any, i: number) => (
                  <tr key={`${row.srNo || i}-${row.department || i}`} className="border-b border-border">
                    <td className="px-3 py-2.5 text-body font-semibold text-primary">{row.srNo || '-'}</td>
                    <td className="px-3 py-2.5 text-body font-semibold text-foreground">{row.department || '-'}</td>
                    <td className="px-3 py-2.5 text-body text-foreground">{row.nameOfPerson || '-'}</td>
                    <td className="px-3 py-2.5 text-body text-foreground">{row.designation || '-'}</td>
                    <td className="px-3 py-2.5 text-body text-foreground">{row.emailId || '-'}</td>
                    <td className="px-3 py-2.5 text-body text-foreground">{row.mobileNo || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-6 text-body text-muted-foreground/70">No escalation contacts submitted</div>
        )}
      </VendorDetailSection>

      <VendorDetailSection icon={FileText} title="Non-Disclosure Agreement (NDA)">
        {(() => {
          const ndaFile = getVendorDocumentFile(vendor, "NDA");
          const canView = !!getVendorUploadedFileUrl(ndaFile);
          return (
            <div className={`rounded-card border px-4 py-3 flex items-center gap-3 ${canView ? 'bg-good-soft border-good/20' : 'bg-muted border-border'}`}>
              {canView ? <CheckCircle className="w-4 h-4 text-good shrink-0" /> : <FileText className="w-4 h-4 text-muted-foreground/70 shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className={`text-caption font-semibold ${canView ? 'text-good' : 'text-muted-foreground'}`}>Signed NDA Document</p>
                {canView ? (
                  <p className="text-caption text-muted-foreground truncate mt-0.5" title={getVendorUploadedFileName(ndaFile, "NDA")}>
                    {getVendorUploadedFileName(ndaFile, "NDA")}
                  </p>
                ) : (
                  <p className="text-caption text-muted-foreground/70 truncate mt-0.5">No NDA document uploaded</p>
                )}
              </div>
              {canView && (
                <button
                  type="button"
                  onClick={() => onViewDocument ? onViewDocument("NDA") : openVendorDocumentForLabel(vendor, "NDA")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-caption font-semibold rounded border border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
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
  const gstin = vendor?.companyProfile?.gstDetails?.[0]?.gstin || vendor?.companyProfile?.gstin;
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
      <div className="col-span-2 @md:col-span-1">
        <div className="flex items-center gap-2 mb-1">
          <p className="text-caption text-muted-foreground/70 font-semibold">{label}</p>
          {matchType === 'match' && <span className="text-caption text-good font-semibold flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Match</span>}
          {matchType === 'partial' && <span className="text-caption text-warn font-semibold flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Partial Match</span>}
          {matchType === 'mismatch' && <span className="text-caption text-crit font-semibold flex items-center gap-1"><XCircle className="w-3 h-3"/> Mismatch</span>}
        </div>
        <p className="text-body text-foreground font-medium">{gstValue || '-'}</p>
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
      const res = await fetch('http://localhost:8000/api/gst/verify', { credentials: "same-origin",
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
        className="flex items-center gap-1.5 px-2 py-1 bg-primary/5 text-primary border border-primary/20 rounded text-caption font-semibold hover:bg-primary/10 transition-colors"
      >
        <Shield className="w-3 h-3" />
        Verify GSTIN
      </button>

      {/* CAPTCHA Modal */}
      {(state === 'captcha_loading' || state === 'captcha_ready' || state === 'verifying' || state === 'error') && !gstData && (
        <div className="fixed inset-0 bg-black/50 z-[400] flex items-center justify-center p-4">
          <div className="bg-card rounded-card shadow-overlay max-w-sm w-full overflow-hidden">
            <div className="border-b border-border px-4 py-3 flex justify-between items-center">
              <h3 className="font-semibold text-body flex items-center gap-2 text-foreground"><Shield className="w-4 h-4 text-primary"/> GST Verification</h3>
              <button onClick={() => setState('idle')} className="text-muted-foreground/70 hover:text-foreground"><X className="w-4 h-4"/></button>
            </div>
            <div className="p-5 flex flex-col items-center">
              <p className="text-body text-muted-foreground text-center mb-4">Please solve the CAPTCHA to fetch details for GSTIN <strong className="text-foreground">{gstin}</strong> from the GST Portal.</p>
              
              {state === 'captcha_loading' ? (
                <div className="h-12 flex items-center justify-center text-body text-muted-foreground">Loading CAPTCHA...</div>
              ) : captchaImg ? (
                <img src={captchaImg} alt="CAPTCHA" className="border border-border rounded mb-4 max-w-full" />
              ) : null}

              {errorMsg && <p className="text-caption text-crit mb-3 bg-crit-soft p-2 rounded w-full text-center">{errorMsg}</p>}

              <input 
                type="text" 
                value={captchaInput}
                onChange={(e) => setCaptchaInput(e.target.value)}
                placeholder="Enter text from image" 
                className="w-full border border-border rounded px-3 py-2 text-body mb-4 text-center tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={state === 'verifying' || state === 'captcha_loading'}
                onKeyDown={(e) => e.key === 'Enter' && verifyGst()}
              />

              <button 
                onClick={verifyGst}
                disabled={!captchaInput || state === 'verifying'}
                className="w-full bg-primary text-primary-foreground rounded py-2 text-body font-semibold hover:bg-primary disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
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
        <div className="fixed top-0 right-0 h-full w-[52%] bg-card z-[300] shadow-overlay flex flex-col border-l border-border animate-in slide-in-from-right duration-300">
          <div className="bg-brand-2 text-primary-foreground px-5 py-4 flex justify-between items-center shrink-0">
            <h3 className="font-semibold flex items-center gap-2"><CheckCircle className="w-5 h-5"/> GST Details Verified</h3>
            <button onClick={() => setState('idle')} className="text-primary-foreground/80 hover:text-primary-foreground"><X className="w-5 h-5"/></button>
          </div>
          
          <div className="p-6 overflow-y-auto bg-muted flex-1">
            <div className="bg-card rounded-card border border-border p-5 mb-5">
              <h4 className="text-label text-foreground mb-4 border-b border-border pb-2">Taxpayer Details Comparison</h4>
              <div className="grid grid-cols-2 gap-y-5 gap-x-6">
                {renderComparison('GSTIN', vendor?.companyProfile?.gstin, gstData.details?.gstin)}
                {renderComparison('PAN', vendor?.companyProfile?.pan, gstData.details?.gstin?.substring(2, 12))}
                {renderComparison('Legal Name', vendor?.companyProfile?.legalName, gstData.details?.lgnm)}
                {renderComparison('Trade Name', vendor?.companyProfile?.tradeName, gstData.details?.tradeNam)}
                {renderComparison('Organization Type', vendor?.companyProfile?.orgType, gstData.details?.ctb)}
                {renderComparison('Registered Address', vendor?.companyProfile?.registeredAddress, gstData.details?.pradr?.adr)}
                
                <div className="col-span-2 @md:col-span-1">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-caption text-muted-foreground/70 font-semibold">Status</p>
                  </div>
                  <p className={`text-body font-semibold ${gstData.details?.sts === 'Active' ? 'text-good' : 'text-crit'}`}>
                    {gstData.details?.sts || '-'}
                  </p>
                </div>
                <div className="col-span-2 @md:col-span-1">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-caption text-muted-foreground/70 font-semibold">Registration Date</p>
                  </div>
                  <p className="text-body text-foreground font-medium">{gstData.details?.rgdt || '-'}</p>
                </div>
              </div>
            </div>

              {gstData.filing_frequency && gstData.filing_frequency.length > 0 && (
                <div className="bg-card rounded border border-border p-4 mb-4">
                  <h4 className="text-label text-foreground mb-3 border-b border-border pb-2">Filing Frequency</h4>
                  <div className="grid grid-cols-2 @md:grid-cols-4 gap-3">
                    {gstData.filing_frequency.map((f: any, i: number) => (
                      <div key={i} className="bg-muted p-2 rounded border border-border text-center">
                        <p className="text-caption text-muted-foreground">{f.quarter}</p>
                        <p className="text-caption font-semibold text-primary">{f.frequency}</p>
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

      <div className="fixed top-0 left-0 h-full w-[48%] min-w-[420px] max-w-[760px] bg-card z-[300] flex flex-col overflow-hidden shadow-overlay border-r border-border">
        <div className="bg-card border-b border-border shrink-0">
          <div className="px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={onClose} className="flex items-center gap-2 text-body text-muted-foreground hover:text-primary/90 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <div className="w-px h-5 bg-secondary" />
              <div>
                <h1 className="text-body font-semibold text-foreground">Vendor Registration Form: Review</h1>
                <p className="text-caption text-muted-foreground mt-0.5">VRF-{vendor.id.toUpperCase()} · Read-Only Audit View</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setShowDocViewer((v) => !v); if (!showDocViewer) { setPreviewUrl(null); setPreviewDocName(""); } }}
                className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-field text-caption font-semibold transition-colors ${showDocViewer ? "bg-primary text-primary-foreground border-primary hover:bg-primary/90" : "bg-muted border-border text-foreground hover:bg-muted"}`}
              >
                <FileText className="w-3.5 h-3.5" />
                {showDocViewer ? "Hide Docs" : "Docs"}
              </button>
              <button onClick={onClose} className="text-muted-foreground/70 hover:text-foreground hover:bg-muted transition-colors p-1.5 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="bg-muted border-b border-border shrink-0">
          <div className="px-5 py-2 flex items-center gap-2 text-caption text-muted-foreground">
            <span>Procurement</span>
            <ChevronRight className="w-3 h-3" />
            <span>Rejected Vendor History</span>
            <ChevronRight className="w-3 h-3" />
            <span className="font-semibold text-foreground truncate">{vendor.companyProfile?.legalName}</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-muted">
          <div className="px-5 py-5 space-y-4">
            <div className="bg-crit-soft border border-crit/20 rounded-card p-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-crit-soft border border-crit/20 flex items-center justify-center shrink-0">
                  <XCircle className="w-4.5 h-4.5 text-crit" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-crit text-primary-foreground text-overline rounded-full">
                      <XCircle className="w-3 h-3" />
                      Rejected
                    </span>
                    {vendor.rejectionType && (
                      <span className="text-caption font-semibold text-crit bg-crit-soft px-2.5 py-1 rounded border border-crit/20">
                        {vendor.rejectionType} Issue
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <p className="text-label text-crit">Rejected Date</p>
                      <p className="text-body font-semibold text-crit mt-0.5">{fmt(vendor.rejectedAt || vendor.submittedAt)}</p>
                    </div>
                    <div>
                      <p className="text-label text-crit">Rejected By</p>
                      <p className="text-body font-semibold text-crit mt-0.5">{vendor.rejectedBy || "Procurement Team"}</p>
                    </div>
                    <div>
                      <p className="text-label text-crit">Submission Date</p>
                      <p className="text-body font-semibold text-crit mt-0.5">{fmt(vendor.submittedAt)}</p>
                    </div>
                    <div>
                      <p className="text-label text-crit">VRF Reference</p>
                      <p className="text-body font-semibold text-crit mt-0.5">VRF-{vendor.id.toUpperCase()}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-label text-crit mb-1">Detailed Rejection Reason</p>
                    <p className="text-body text-crit leading-relaxed">{vendor.rejectionReason || "No reason provided."}</p>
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

        <div className="bg-card border-t border-border shrink-0">
          <div className="px-5 py-3 flex items-center justify-between">
            <p className="text-caption text-muted-foreground/70 truncate mr-3">VRF-{vendor.id.toUpperCase()} · Read-only</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => { setShowDocViewer((v) => !v); if (!showDocViewer) { setPreviewUrl(null); setPreviewDocName(""); } }}
                className="flex items-center gap-1.5 px-3 py-2 text-caption font-semibold text-primary border border-primary/30 rounded-field hover:bg-primary/90/5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Documents
              </button>
              <button onClick={onClose} className="px-4 py-2 bg-primary text-primary-foreground rounded-field text-caption font-semibold hover:bg-primary/90 transition-colors">
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {previewUrl && (
        <div className="fixed top-0 right-0 h-full w-[52%] bg-muted z-[300] flex flex-col shadow-overlay border-l border-border animate-in slide-in-from-right duration-300">
          <div className="bg-card border-b border-border px-5 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary/5 rounded flex items-center justify-center text-primary">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-body font-semibold text-foreground">{previewDocName}</h3>
                <p className="text-caption text-muted-foreground">Document Preview</p>
              </div>
            </div>
            <button onClick={() => { setPreviewUrl(null); setPreviewDocName(""); }} className="p-2 hover:bg-muted rounded-full text-muted-foreground transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 p-0">
            {previewUrl === "__NOT_FOUND__" ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground/70">
                <FileText className="w-12 h-12 mb-3 text-muted-foreground/70" />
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
const editInputCls = "w-full px-3 py-1.5 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/90 bg-card transition-colors";

function EditableField({ label, value, isEdit, onChange, type = "text" }: {
  label: string; value: string; isEdit: boolean; onChange: (v: string) => void; type?: string;
}) {
  return (
    <div>
      <p className="text-label text-muted-foreground  mb-0.5">{label}</p>
      {isEdit ? (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={editInputCls} />
      ) : (
        <p className="text-body text-foreground font-medium">{value || "-"}</p>
      )}
    </div>
  );
}

function EditableTextarea({ label, value, isEdit, onChange }: {
  label: string; value: string; isEdit: boolean; onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="text-label text-muted-foreground  mb-0.5">{label}</p>
      {isEdit ? (
        <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} className={`${editInputCls} resize-none`} />
      ) : (
        <p className="text-body text-foreground font-medium">{value || "-"}</p>
      )}
    </div>
  );
}

function EditableSelect({ label, value, isEdit, onChange, options }: {
  label: string; value: string; isEdit: boolean; onChange: (v: string) => void; options: string[];
}) {
  return (
    <div>
      <p className="text-label text-muted-foreground  mb-0.5">{label}</p>
      {isEdit ? (
        <select value={value} onChange={(e) => onChange(e.target.value)} className={`${editInputCls} bg-card`}>
          <option value="">-</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <p className="text-body text-foreground font-medium">{value || "-"}</p>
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

  // Editable state - mirrors vendor data sections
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
      <div className="fixed inset-0 bg-card z-[300] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-card border-b border-border shrink-0">
          <div className="max-w-[1400px] mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={onClose} className="flex items-center gap-2 text-body text-muted-foreground hover:text-primary/90 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Back to Master Vendor Table
              </button>
              <div className="w-px h-5 bg-secondary" />
              <div>
                <h1 className="text-body font-semibold text-foreground">
                  Vendor Master Record: {isEditMode ? "Editing" : "View"}
                </h1>
                <p className="text-caption text-muted-foreground mt-0.5">{masterVendor.vendorId} · Approved Master Vendor</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Mode badge */}
              {isEditMode ? (
                <span className="flex items-center gap-1.5 px-3 py-1 bg-warn-soft border border-warn/20 text-warn rounded-full text-label text-muted-foreground">
                  <Pencil className="w-3 h-3" />
                  Editing...
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-3 py-1 bg-muted border border-border text-muted-foreground rounded-full text-label text-muted-foreground">
                  <Eye className="w-3 h-3" />
                  Viewing Vendor Master
                </span>
              )}
              <button
                onClick={() => setShowDocViewer(true)}
                className="flex items-center gap-2 px-4 py-2 bg-primary border border-primary text-primary-foreground rounded-field text-caption font-semibold hover:bg-primary/90 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Documents
              </button>
              <button onClick={onClose} className="text-muted-foreground/70 hover:text-foreground hover:bg-muted transition-colors p-1.5 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Sub-header breadcrumb bar */}
        <div className="bg-muted border-b border-border shrink-0">
          <div className="max-w-[1400px] mx-auto px-6 py-2 flex items-center gap-2 text-caption text-muted-foreground">
            <span>Procurement</span>
            <ChevronRight className="w-3 h-3" />
            <span>Vendor Master Data</span>
            <ChevronRight className="w-3 h-3" />
            <span className="font-semibold text-foreground">{displayName}</span>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto bg-muted">
          <div className="max-w-[1400px] mx-auto px-6 py-6 space-y-4">

            {/* Status banner */}
            <div className={`border rounded-card p-5 ${isEditMode ? "bg-warn-soft border-warn/20" : "bg-good-soft border-good/20"}`}>
              <div className="flex items-start gap-4">
                <div className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${isEditMode ? "bg-warn-soft border-warn/20" : "bg-good-soft border-good/20"}`}>
                  {isEditMode ? <Pencil className="w-5 h-5 text-warn" /> : <CheckCircle className="w-5 h-5 text-good" />}
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-primary-foreground text-overline rounded-full ${isEditMode ? "bg-warn" : "bg-good"}`}>
                      {isEditMode ? <><Pencil className="w-3 h-3" />Editing Master Record</> : <><CheckCircle className="w-3 h-3" />Approved</>}
                    </span>
                    <span className={`text-caption font-semibold px-2.5 py-1 rounded border ${isEditMode ? "text-warn bg-warn-soft border-warn/20" : "text-good bg-good-soft border-good/20"}`}>
                      Master Vendor
                    </span>
                  </div>
                  <div className="grid grid-cols-2 @lg:grid-cols-4 gap-4">
                    <div>
                      <p className={`text-label text-muted-foreground ${isEditMode ? "text-warn" : "text-good"}`}>Master Vendor ID</p>
                      <p className={`text-body font-semibold mt-0.5 ${isEditMode ? "text-warn" : "text-good"}`}>{masterVendor.vendorId}</p>
                    </div>
                    <div>
                      <p className={`text-label text-muted-foreground ${isEditMode ? "text-warn" : "text-good"}`}>Category</p>
                      <p className={`text-body font-semibold mt-0.5 ${isEditMode ? "text-warn" : "text-good"}`}>{masterVendor.vendorCategory}</p>
                    </div>
                    <div>
                      <p className={`text-label text-muted-foreground ${isEditMode ? "text-warn" : "text-good"}`}>Vendor Type</p>
                      <p className={`text-body font-semibold mt-0.5 ${isEditMode ? "text-warn" : "text-good"}`}>{masterVendor.vendorType || "-"}</p>
                    </div>
                    <div>
                      <p className={`text-label text-muted-foreground ${isEditMode ? "text-warn" : "text-good"}`}>Onboarded Date</p>
                      <p className={`text-body font-semibold mt-0.5 ${isEditMode ? "text-warn" : "text-good"}`}>{fmt(vendor.submittedAt || "")}</p>
                    </div>
                  </div>
                  {isEditMode && (
                    <p className="text-caption text-warn mt-3 font-medium">Fields are now editable. Make your changes and click Save Changes to persist them.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Save error */}
            {saveError && (
              <div className="bg-crit-soft border border-crit/20 rounded-card px-4 py-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-crit shrink-0" />
                <p className="text-body text-crit font-medium">{saveError}</p>
              </div>
            )}

            {/* Save success */}
            {saveSuccess && (
              <div className="bg-good-soft border border-good/20 rounded-card px-4 py-3 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-good shrink-0" />
                <p className="text-body text-good font-medium">Vendor master record updated successfully.</p>
              </div>
            )}

            {/* ── Editable Sections ── */}
            <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-4">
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
                  {cp?.gstDetails && cp.gstDetails.length > 0 ? (
                    <div className="col-span-2">
                      <label className="block text-label text-muted-foreground  mb-1">GST Details (State-wise)</label>
                      <div className="space-y-2">
                        {cp.gstDetails.map((g: any, i: number) => (
                          <div key={i} className="flex gap-2">
                            <input type="text" value={g.state || ""} onChange={(e) => { const n = [...cp.gstDetails]; n[i].state = e.target.value; setCp((p: any) => ({ ...p, gstDetails: n })); }} disabled={!isEditMode} className="flex-1 bg-card border border-border rounded text-body px-2 py-1" placeholder="State" />
                            <input type="text" value={g.gstin || ""} onChange={(e) => { const n = [...cp.gstDetails]; n[i].gstin = e.target.value; setCp((p: any) => ({ ...p, gstDetails: n })); }} disabled={!isEditMode} className="flex-1 bg-card border border-border rounded text-body px-2 py-1" placeholder="GSTIN" />
                            {isEditMode && cp.gstDetails.length > 1 && (
                              <button onClick={() => { const n = [...cp.gstDetails]; n.splice(i, 1); setCp((p: any) => ({ ...p, gstDetails: n })); }} className="text-crit hover:text-crit p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        ))}
                        {isEditMode && (
                          <button onClick={() => setCp((p: any) => ({ ...p, gstDetails: [...(p.gstDetails || []), { state: "", gstin: "" }] }))} className="text-caption text-primary font-semibold">+ Add GSTIN</button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <EditableField label="GSTIN" value={cp?.gstin || ""} isEdit={isEditMode} onChange={(v) => setCp((p: any) => ({ ...p, gstin: v }))} />
                  )}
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
              <div className="grid grid-cols-2 @lg:grid-cols-4 gap-x-6 gap-y-4">
                <EditableField label="Primary Business" value={nob?.primaryBusiness || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, primaryBusiness: v }))} />
                <EditableField label="Sub-Category" value={nob?.subCategory || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, subCategory: v }))} />
                <EditableField label="Annual Turnover" value={nob?.turnover || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, turnover: v }))} />
                <EditableField label="Total Employees" value={nob?.employees || ""} isEdit={isEditMode} onChange={(v) => setNob((p: any) => ({ ...p, employees: v }))} />
              </div>
            </VendorDetailSection>

            {/* Financial Details */}
            <VendorDetailSection icon={BarChart2} title="Financial Details">
              {financial && financial.length > 0 ? (
                <div className="overflow-x-auto min-w-0">
                  <table className="w-full text-body">
                    <thead>
                      <tr className="bg-muted">
                        {["Financial Year", "Turnover", "Net Profit", "Net Worth"].map((h) => (
                          <th key={h} className="px-3 py-2 text-left text-label text-muted-foreground  border-b border-border">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {financial.map((f: any, i: number) => (
                        <tr key={i} className="border-b border-border">
                          <td className="px-3 py-2.5 text-body font-medium text-foreground">{f.year}</td>
                          {["turnover", "netProfit", "netWorth"].map((key) => (
                            <td key={key} className="px-2 py-2">
                              {isEditMode ? (
                                <input type="text" value={f[key] || ""} onChange={(e) => { const u = [...financial]; u[i] = { ...u[i], [key]: e.target.value }; setFinancial(u); }} className={editInputCls} />
                              ) : (
                                <span className="text-body text-foreground">{f[key] || "-"}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-6"><p className="text-body text-muted-foreground/70">No financial records submitted</p></div>
              )}
            </VendorDetailSection>

            {/* Experience Details */}
            <VendorDetailSection icon={Briefcase} title="Experience Details">
              {experience && experience.length > 0 ? (
                <div className="space-y-3">
                  {experience.map((exp: any, i: number) => (
                    <div key={i} className="bg-muted border border-border rounded-card px-4 py-3">
                      {isEditMode ? (
                        <div className="grid grid-cols-2 @lg:grid-cols-3 gap-3">
                          {["projectName", "clientName", "location", "workDescription", "contractValue", "year", "completionStatus"].map((key) => (
                            <div key={key}>
                              <label className="block text-label text-muted-foreground  mb-0.5">{key.replace(/([A-Z])/g, " $1").trim()}</label>
                              <input type="text" value={exp[key] || ""} onChange={(e) => { const u = [...experience]; u[i] = { ...u[i], [key]: e.target.value }; setExperience(u); }} className={editInputCls} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <>
                          <p className="text-body font-semibold text-foreground">{exp.projectName}</p>
                          <div className="flex items-center gap-4 mt-1">
                            <span className="text-caption text-muted-foreground">{exp.clientName}</span>
                            <span className="text-caption text-muted-foreground">Value: <strong className="text-foreground">{exp.value || exp.contractValue}</strong></span>
                            <span className="text-caption text-muted-foreground">Year: <strong className="text-foreground">{exp.year}</strong></span>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-body text-muted-foreground/70">No prior experience records submitted</div>
              )}
            </VendorDetailSection>

            {/* Technical Capability */}
            <VendorDetailSection icon={Wrench} title="Technical Capability">
              {equipmentList && equipmentList.length > 0 ? (
                <div className="overflow-x-auto mb-4">
                  <table className="w-full text-body">
                    <thead>
                      <tr className="bg-muted">
                        {["Equipment / Tool", "Capacity", "Quantity", "Owned / Hired"].map((h) => (
                          <th key={h} className="px-3 py-2 text-left text-label text-muted-foreground  border-b border-border">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {equipmentList.map((eq: any, i: number) => (
                        <tr key={i} className="border-b border-border">
                          {["name", "capacity", "quantity", "ownedHired"].map((key) => (
                            <td key={key} className="px-2 py-2">
                              {isEditMode ? (
                                <input type="text" value={eq[key] || ""} onChange={(e) => { const u = [...equipmentList]; u[i] = { ...u[i], [key]: e.target.value }; setEquipmentList(u); }} className={editInputCls} />
                              ) : (
                                <span className="text-body text-foreground">{eq[key] || eq.qty || "-"}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-4 text-body text-muted-foreground/70">No equipment list submitted</div>
              )}
              {personnel && personnel.length > 0 && (
                <div>
                  <p className="text-label text-muted-foreground  mb-2">Key Personnel</p>
                  {personnel.map((p: any, i: number) => (
                    <div key={i} className="flex items-center gap-3 bg-muted border border-border rounded-card px-4 py-2.5 mb-2">
                      <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 text-primary" />
                      </div>
                      {isEditMode ? (
                        <div className="flex-1 grid grid-cols-2 @lg:grid-cols-4 gap-2">
                          {["designation", "qualification", "experience", ...(masterVendor.vendorCategory === "Export" ? [] : ["certification"])].map((key) => (
                            <div key={key}>
                              <label className="block text-label text-muted-foreground  mb-0.5">{key}</label>
                              <input type="text" value={p[key] || p.name || ""} onChange={(e) => { const u = [...personnel]; u[i] = { ...u[i], [key]: e.target.value }; setPersonnel(u); }} className={editInputCls} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <p className="text-body font-semibold text-foreground">{p.name || p.designation}</p>
                          <p className="text-caption text-muted-foreground">{p.role || p.qualification} {p.experience ? `· ${p.experience} yrs` : ""}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </VendorDetailSection>

            {/* Compliance */}
            <VendorDetailSection icon={ClipboardCheck} title="Compliance & Declaration">
              <div className="grid grid-cols-2 @lg:grid-cols-3 gap-3">
                {complianceDisplayItems.map((label) => {
                  const uploadedFile = getVendorDocumentFile(vendor, label);
                  const canView = !!getVendorUploadedFileUrl(uploadedFile);
                  const val = getComplianceValue(compliance, label) || canView;
                  return (
                    <div key={label} className={`rounded-card border px-4 py-3 flex items-center gap-3 ${val ? "bg-good-soft border-good/20" : "bg-crit-soft border-crit/20"}`}>
                      {isEditMode ? (
                        <input type="checkbox" checked={!!val} onChange={(e) => setCompliance((prev: any) => ({ ...prev, [label]: e.target.checked }))} className="w-4 h-4 accent-primary" />
                      ) : (
                        val ? <CheckCircle className="w-4 h-4 text-good shrink-0" /> : <XCircle className="w-4 h-4 text-crit shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={`text-caption font-semibold ${val ? "text-good" : "text-crit"}`}>{label}</p>
                        {canView && (
                          <p className="text-caption text-muted-foreground truncate mt-0.5" title={getVendorUploadedFileName(uploadedFile, label)}>
                            {getVendorUploadedFileName(uploadedFile, label)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleViewInPane(label)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-caption font-semibold rounded border border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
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
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-body">
                  <thead>
                    <tr className="bg-muted">
                      {["Sr.", "Department", "Name", "Designation", "Email", "Mobile"].map((h) => (
                        <th key={h} className="px-3 py-2 text-left text-label text-muted-foreground  border-b border-border">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {escalationMatrix.map((row: any, i: number) => (
                      <tr key={`${row.srNo || i}-${row.department || i}`} className="border-b border-border">
                        <td className="px-3 py-2.5 text-body font-semibold text-primary">{row.srNo}</td>
                        <td className="px-3 py-2.5 text-body font-semibold text-foreground">{row.department}</td>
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
                              <span className="text-body text-foreground">{row[key] || "-"}</span>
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
                  <div className={`rounded-card border px-4 py-3 flex items-center gap-3 ${canView ? 'bg-good-soft border-good/20' : 'bg-muted border-border'}`}>
                    {canView ? <CheckCircle className="w-4 h-4 text-good shrink-0" /> : <FileText className="w-4 h-4 text-muted-foreground/70 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className={`text-caption font-semibold ${canView ? 'text-good' : 'text-muted-foreground'}`}>Signed NDA Document</p>
                      {canView ? (
                        <p className="text-caption text-muted-foreground truncate mt-0.5" title={getVendorUploadedFileName(ndaFile, "NDA")}>
                          {getVendorUploadedFileName(ndaFile, "NDA")}
                        </p>
                      ) : (
                        <p className="text-caption text-muted-foreground/70 truncate mt-0.5">No NDA document uploaded</p>
                      )}
                    </div>
                    {canView && (
                      <button
                        type="button"
                        onClick={() => handleViewInPane("NDA")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-caption font-semibold rounded border border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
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
        <div className="bg-card border-t border-border shrink-0 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]">
          <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center justify-between gap-4">
            <p className="text-caption text-muted-foreground/70">
              {masterVendor.vendorId} · {isEditMode ? "Unsaved changes - click Save Changes to persist" : "Read-only master record"}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowDocViewer(true)}
                className="flex items-center gap-2 px-4 py-2 text-caption font-semibold text-primary border border-primary/30 rounded-field hover:bg-primary/90/5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Documents
              </button>

              {/* View mode: show Edit button */}
              {!isEditMode && (
                <button
                  onClick={handleEdit}
                  className="flex items-center gap-2 px-5 py-2 bg-primary text-primary-foreground rounded-field text-caption font-semibold hover:bg-primary/90 transition-colors"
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
                    className="px-5 py-2 border border-border rounded-field text-caption font-semibold text-muted-foreground hover:bg-muted transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveChanges}
                    disabled={isSaving}
                    className={`flex items-center gap-2 px-5 py-2 rounded-field text-caption font-semibold text-primary-foreground transition-colors ${isSaving ? "bg-brand-2/60 cursor-wait" : "bg-brand-2 hover:bg-brand-2/90"}`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSaving ? "Saving..." : "Save Changes"}
                  </button>
                </>
              )}

              {!isEditMode && (
                <button onClick={onClose} className="px-5 py-2 border border-border rounded-field text-caption font-semibold text-muted-foreground hover:bg-muted transition-colors">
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
        <div className="fixed top-0 right-0 h-full w-[52%] bg-muted z-[350] flex flex-col shadow-overlay border-l border-border animate-in slide-in-from-right duration-300">
          <div className="bg-card border-b border-border px-5 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary/5 rounded flex items-center justify-center text-primary">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-body font-semibold text-foreground">{previewDocName}</h3>
                <p className="text-caption text-muted-foreground">Document Preview</p>
              </div>
            </div>
            <button onClick={() => { setPreviewUrl(null); setPreviewDocName(""); }} className="p-2 hover:bg-muted rounded-full text-muted-foreground transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 p-0 relative bg-muted">
            {previewUrl === "__NOT_FOUND__" ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground/70">
                <FileText className="w-12 h-12 mb-3 text-muted-foreground/70" />
                <p>Document not found or inaccessible.</p>
              </div>
            ) : previewUrl === "__LOADING__" ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4"></div>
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
              className="bg-crit hover:bg-crit text-primary-foreground"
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
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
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
      (locationFilter === "All" || v.city === locationFilter)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasFilters = search || catFilter !== "All" || typeFilter !== "All" || locationFilter !== "All";

  return (
    <div className="fixed inset-0 bg-card z-[200] flex flex-col overflow-hidden" style={{ fontFamily: "var(--font-sans)" }}>

      {/* Header */}
      <div className="bg-card border-b border-border shrink-0">
        <div className="max-w-[1600px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={onClose} className="flex items-center gap-2 text-body text-muted-foreground hover:text-primary/90 transition-colors">
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div className="w-px h-5 bg-secondary" />
            <div>
              <h1 className="text-body font-semibold tracking-wide text-foreground">Rejected Vendor History</h1>
              <p className="text-caption text-muted-foreground mt-0.5">Procurement Governance · Vendor Compliance Audit Log</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-caption text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-crit inline-block" />
              {vendors.length} total rejection{vendors.length !== 1 ? "s" : ""} on record
            </div>
            <button onClick={onClose} className="text-muted-foreground/70 hover:text-foreground hover:bg-muted transition-colors p-1.5 rounded">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-card border-b border-border shrink-0">
        <div className="max-w-[1600px] mx-auto px-6 py-3.5">
          <div className="flex flex-wrap items-end gap-3">
            {/* Search */}
            <div className="flex-1 min-w-[240px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search vendor name, GSTIN, contact..."
                  className="w-full pl-9 pr-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90"
                />
              </div>
            </div>

            {[
              { label: "Category", value: catFilter, set: setCatFilter, options: ["Electrical", "Civil", "Mechanical", "Plumbing", "HVAC", "Materials"] },
              { label: "Rejection Type", value: typeFilter, set: setTypeFilter, options: rejTypes as string[] },
              { label: "Location", value: locationFilter, set: setLocationFilter, options: cities as string[] },
            ].map(({ label, value, set, options }) => (
              <div key={label}>
                <label className="block text-label text-muted-foreground  mb-1">{label}</label>
                <select
                  value={value}
                  onChange={(e) => { set(e.target.value); setPage(1); }}
                  className="pl-3 pr-7 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 bg-card appearance-none"
                >
                  <option value="All">All</option>
                  {options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            ))}

            {hasFilters && (
              <button
                onClick={() => { setSearch(""); setCatFilter("All"); setTypeFilter("All"); setLocationFilter("All"); setPage(1); }}
                className="flex items-center gap-1.5 px-3 py-2 text-caption font-semibold text-muted-foreground border border-border rounded-field hover:bg-muted transition-colors self-end"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}

            <div className="self-end ml-auto text-caption text-muted-foreground/70 pb-2">
              Showing <strong className="text-muted-foreground">{filtered.length}</strong> of <strong className="text-muted-foreground">{vendors.length}</strong> records
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-y-auto bg-muted">
        <div className="max-w-[1600px] mx-auto px-6 py-5">
          <div className="bg-card rounded-card border border-border overflow-hidden">
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-body" style={{ minWidth: "1100px" }}>
                <thead>
                  <tr className="bg-muted border-b border-border">
                    {[
                      "Vendor Name",
                      "Vendor Category",
                      "GST Number",
                      "Contact Person",
                      "Rejected Date",
                      "Rejection Reason",
                      "Status",
                      "Actions",
                    ].map((col) => (
                      <th
                        key={col}
                        className={`px-4 py-3.5 text-label text-muted-foreground  whitespace-nowrap ${col === "Actions" ? "text-center" : "text-left"}`}
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-20 text-center">
                        <Search className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
                        <p className="text-body text-muted-foreground/70 font-medium">No records match your filters</p>
                        <p className="text-caption text-muted-foreground/70 mt-1">Adjust filter criteria to find vendor rejections</p>
                      </td>
                    </tr>
                  ) : (
                    paginated.map((vendor, index) => (
                      <tr
                        key={vendor.id}
                        className={`transition-colors hover:bg-crit-soft/20 ${index % 2 === 0 ? "bg-card" : "bg-muted/40"}`}
                      >
                        {/* Vendor Name */}
                        <td className="px-4 py-4">
                          <div className="font-semibold text-foreground">{vendor.companyProfile?.legalName || "-"}</div>
                          <div className="flex items-center gap-1 text-caption text-muted-foreground/70 mt-0.5">
                            <MapPin className="w-3 h-3" />
                            {vendor.city || "-"}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="px-4 py-4">
                          <span className="text-caption font-semibold bg-primary/8 text-primary px-2 py-0.5 rounded">{vendor.category}</span>
                          {vendor.rejectionType && (
                            <div className="text-caption text-warn font-semibold mt-1 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              {vendor.rejectionType}
                            </div>
                          )}
                        </td>

                        {/* GST */}
                        <td className="px-4 py-4">
                          <span className="font-mono text-caption text-foreground bg-muted px-2 py-0.5 rounded">
                            {vendor.companyProfile?.gstin || "-"}
                          </span>
                        </td>

                        {/* Contact */}
                        <td className="px-4 py-4">
                          <div className="text-body font-medium text-foreground">{vendor.companyProfile?.contactPerson || "-"}</div>
                          <div className="text-caption text-muted-foreground/70 mt-0.5">{vendor.companyProfile?.mobile || "-"}</div>
                        </td>

                        {/* Rejected Date */}
                        <td className="px-4 py-4">
                          <div className="text-body text-foreground font-medium">{fmt(vendor.rejectedAt || vendor.submittedAt)}</div>
                          <div className="text-caption text-muted-foreground/70 mt-0.5">Submitted {fmt(vendor.submittedAt)}</div>
                        </td>

                        {/* Rejection Reason */}
                        <td className="px-4 py-4" style={{ maxWidth: "280px" }}>
                          <div className="bg-crit-soft border border-crit/15 rounded-field px-3 py-2">
                            <p className="text-caption text-crit leading-relaxed line-clamp-2">
                              {vendor.rejectionReason || "No reason provided."}
                            </p>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-crit-soft text-crit border border-crit/20 rounded-full text-label text-muted-foreground">
                            <span className="w-1.5 h-1.5 rounded-full bg-crit inline-block" />
                            Rejected
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-4 text-center">
                          <button
                            onClick={() => onViewDetails(vendor)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-caption font-semibold text-primary bg-primary/5 border border-primary/20 rounded-field hover:bg-primary/10 transition-colors whitespace-nowrap"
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
              <div className="px-5 py-3 bg-muted border-t border-border flex items-center justify-between">
                <p className="text-caption text-muted-foreground/70">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}-{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} record{filtered.length !== 1 ? "s" : ""} in rejection log
                  {hasFilters && ` (filtered from ${vendors.length} total)`}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="px-3 py-1 text-caption border border-border rounded hover:bg-muted text-muted-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`px-3 py-1 text-caption rounded font-semibold transition-colors ${p === safePage ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:bg-muted"}`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="px-3 py-1 text-caption border border-border rounded hover:bg-muted text-muted-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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
        className={`fixed top-0 right-0 h-full w-full max-w-[520px] bg-card z-[100] shadow-overlay flex flex-col transition-transform duration-300 ease-in-out ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between px-6 py-4 bg-card border-b border-border shrink-0">
          <div>
            <h2 className="text-body font-semibold text-foreground">{title}</h2>
            {subtitle && <p className="text-caption text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-muted-foreground/70 hover:text-foreground hover:bg-muted transition-colors p-1 rounded">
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
          className={`flex-1 px-3 py-2 text-caption font-semibold rounded border transition-colors ${
            mode === "week"
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-muted-foreground border-border hover:border-primary/90 hover:text-primary/90"
          }`}
        >
          1 Week
        </button>
        <button
          type="button"
          onClick={handleCustomMode}
          className={`flex-1 px-3 py-2 text-caption font-semibold rounded border transition-colors ${
            mode === "custom"
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-muted-foreground border-border hover:border-primary/90 hover:text-primary/90"
          }`}
        >
          Custom Date
        </button>
      </div>
      {mode === "week" && value && (
        <p className="text-caption text-primary font-medium pl-0.5">{new Date(value + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p>
      )}
      {mode === "custom" && (
        <DateInput
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 transition-colors"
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
    case "CORRECTION_REQUIRED": return "Revise";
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
    category: formData.category || "-",
    deadline: req.submissionDeadline || undefined,
    city: formData.city || formData.companyProfile?.city || "-",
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
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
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



  const fetchLive = useCallback(async () => {
    try {
      const resp: any = await getOnboardingVendors();
      const data = Array.isArray(resp?.data) ? resp.data : [];
      const mappedVendors = data.map(mapLiveVendor);
      setLiveOnboardingVendors(mappedVendors);
      setLiveLoaded(true);
    } catch (error) {
      console.error("❌ Failed to fetch onboarding vendors:", error);
      setLiveLoaded(false);
    }
  }, []);

  useEffect(() => {
    fetchLive();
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
          vendorId: v.vendorId, // Already formatted as V-X from backend
          vendorName: v.companyName,
          vendorCategory: v.vendorCategory,
          gstNumber: v.gstNumber,
          contactPerson: v.contactPersonName,
          contactPhone: companyProfile?.mobile || v.contactDetails || "-",
          contactEmail: companyProfile?.email || v.createdFromRequest?.vendorEmail || "-",
          vendorType: formData?.natureOfBusiness?.primaryBusiness || "-",
          city: formData?.city || companyProfile?.city || "-",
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
      console.log(`📡 Approving vendor ${vendor.id} (requestId)`);
      const resp: any = await approveVendor(vendor.id);
      if (resp?.success || resp?.data) {
        console.log(`✅ Vendor approved successfully`);
        await fetchLive();
        await fetchMasterVendors();
        alert("Vendor approved successfully! They will now appear in the Master Vendor Table.");
      }
    } catch (error) {
      console.error(`❌ Error approving vendor:`, error);
      alert("Failed to approve vendor. Please try again.");
    } finally {
      setIsApproving(false);
      setShowApproveModal(false);
    }
  };

  const handleReject = async () => {
    if (!selectedVendor || !rejectionReason.trim()) { alert("Please provide a rejection reason"); return; }
    setIsRejecting(true);
    try {
      console.log(`📡 Rejecting vendor ${selectedVendor.id}`);
      const resp: any = await rejectVendor(selectedVendor.id, rejectionReason);
      if (resp?.success || resp?.data) {
        console.log(`✅ Vendor rejected successfully`);
        await fetchLive();
        alert("Vendor rejected successfully!");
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
      const resp: any = await blacklistVendor(selectedVendor.id, blacklistReason);
      if (resp?.success || resp?.data) {
        await fetchLive();
        await syncBlacklistedVendor();
        alert(`${selectedVendor.companyProfile?.legalName || "Vendor"} has been permanently blacklisted.`);
      } else {
        throw new Error("Unexpected response from server");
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

  const baseOnboarding = liveOnboardingVendors;
  const onboardingVendors = baseOnboarding.filter((v) => v.status === "Draft" || v.status === "Submitted" || v.status === "Revise" || v.status === "Pending Review" || v.status === "In Review" || v.status === "Expired");
  const pendingVendors = baseOnboarding.filter((v) => v.status === "Submitted" || v.status === "Pending Review" || v.status === "In Review");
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
      return "bg-warn-soft text-warn border border-warn/30";
    }
    
    switch (status) {
      case "Draft": return "bg-muted text-muted-foreground border border-border";
      case "Submitted": return "bg-primary/10 text-primary border border-primary/30";
      case "Expired": return "bg-warn-soft text-warn border border-warn/30";
      case "Revise": return "bg-warn-soft text-warn border border-warn/30";
      default: return "bg-muted text-muted-foreground border border-border";
    }
  };

  const docProgress = (uploaded = 0, total = 8) => (total ? Math.round((uploaded / total) * 100) : 0);

  return (
    <div className="bg-muted" style={{ fontFamily: "var(--font-sans)" }}>

      {/* ── Top Nav ── */}
      <nav className="bg-card border-b border-border">
        <div className="max-w-[1600px] mx-auto px-6 py-3.5 flex items-center justify-between">
          <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-body text-muted-foreground hover:text-primary/90 transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-primary" />
            <h1 className="text-body font-semibold tracking-wide text-foreground">Procurement Module</h1>
          </div>
        </div>
      </nav>

      {/* ── Tabs ── */}
      <div className="bg-card border-b border-border">
        <div className="max-w-[1600px] mx-auto px-6">
          <div className="flex">
            {[
              { key: "registration", label: "Vendor Registration", count: onboardingVendors.length },
              { key: "masterdata", label: "Vendor Master Data", count: allMasterVendors.length },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`px-6 py-3.5 text-body font-semibold border-b-2 transition-colors tracking-wide flex items-center gap-2 ${
                  activeTab === tab.key
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground/70 hover:text-foreground hover:border-border"
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-caption font-semibold px-2 py-0.5 rounded-full ${
                  activeTab === tab.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground"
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
            <div className="bg-card rounded-card border border-border">
              <div className="px-6 py-4 border-b border-border">
                <h2 className="text-label text-foreground">Vendor Registration Link Generator</h2>
                <p className="text-caption text-muted-foreground mt-0.5">Generate secure onboarding links for new vendors. Vendors complete the form and upload required documents online.</p>
              </div>
              <div className="px-6 py-4">
                <div className="grid grid-cols-1 @lg:grid-cols-3 gap-4 mb-4">
                  {[
                    { label: "Company Name", type: "text", key: "vendorCompany", placeholder: "Enter company name" },
                    { label: "Vendor Email", type: "email", key: "vendorEmail", placeholder: "vendor@company.com" },
                  ].map(({ label, type, key, placeholder }) => (
                    <div key={key}>
                      <label className="block text-label text-muted-foreground mb-1.5 ">
                        {label} <span className="text-crit">*</span>
                      </label>
                      <input
                        type={type}
                        value={(linkFormData as any)[key]}
                        onChange={(e) => setLinkFormData({ ...linkFormData, [key]: e.target.value })}
                        placeholder={placeholder}
                        className="w-full px-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 transition-colors"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block text-label text-muted-foreground mb-1.5 ">
                      Submission Deadline <span className="text-crit">*</span>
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
                        className="w-4 h-4 accent-primary"
                      />
                      <span className="text-caption font-semibold text-foreground">Include NDA document step</span>
                      <span className="text-caption text-muted-foreground/70">(vendor will see the NDA tab in their form)</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        id="includeBuilderCheck"
                        type="checkbox"
                        checked={linkFormData.includeBuilder ?? false}
                        onChange={(e) => setLinkFormData({ ...linkFormData, includeBuilder: e.target.checked })}
                        className="w-4 h-4 accent-primary"
                      />
                      <span className="text-caption font-semibold text-foreground">Include builder section</span>
                      <span className="text-caption text-muted-foreground/70">(vendor will see the Technical Capability tab in their form)</span>
                    </label>
                  </div>
                  <button
                    onClick={handleGenerateLink}
                    className="flex items-center gap-2 px-5 py-2.5 bg-brand-2 text-primary-foreground rounded-field text-body font-semibold hover:bg-brand-2/90 active:scale-[0.98] transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    Generate Vendor Form
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showLinkPanel ? "rotate-180" : ""}`} />
                  </button>
                </div>
                {showLinkPanel && generatedLink && (
                  <div className="mt-4 rounded-card border border-brand-2/40 bg-good-soft p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-label text-muted-foreground ">Generated Vendor Form Link</p>
                      <button onClick={() => setShowLinkPanel(false)} className="text-muted-foreground/70 hover:text-foreground transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 bg-card border border-border rounded-field px-3 py-2 mb-3">
                      <a
                        href={generatedLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 text-caption text-primary font-mono truncate select-all hover:underline cursor-pointer"
                      >
                        {generatedLink}
                      </a>
                      <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={handleCopyLink}
                        className={`flex items-center gap-2 px-4 py-2 rounded-field text-caption font-semibold border transition-all ${linkCopied ? "bg-brand-2 text-primary-foreground border-brand-2" : "bg-card text-foreground border-border hover:bg-muted"}`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {linkCopied ? "Copied!" : "Copy Link"}
                      </button>
                      <button
                        onClick={handleSendLink}
                        disabled={sendingLink}
                        className={`flex items-center gap-2 px-4 py-2 rounded-field text-caption font-semibold transition-colors ${sendingLink ? "bg-primary/60 text-primary-foreground cursor-wait" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}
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
                className="group bg-card border border-border rounded-card p-5 hover:border-primary/40 transition-all text-left cursor-pointer"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-label text-muted-foreground  mb-1">Pending Review</p>
                    <p className="text-display font-semibold text-primary leading-none">{pendingVendors.length}</p>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-11 h-11 rounded-card bg-warn-soft flex items-center justify-center group-hover:bg-warn-soft transition-colors">
                      <FileSearch className="w-5 h-5 text-warn" />
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/70 group-hover:text-primary/90 transition-colors" />
                  </div>
                </div>
                <div className="h-0.5 w-10 bg-warn rounded-full mb-2" />
                <p className="text-caption text-muted-foreground/70 group-hover:text-foreground transition-colors">Click to view onboarding queue →</p>
              </button>

              <button
                onClick={() => setShowRejectedScreen(true)}
                className="group bg-card border border-border rounded-card p-5 hover:border-crit/30 transition-all text-left cursor-pointer"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-label text-muted-foreground  mb-1">Rejected Vendors</p>
                    <p className="text-display font-semibold text-primary leading-none">{rejectedVendors.length}</p>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-11 h-11 rounded-card bg-crit-soft flex items-center justify-center group-hover:bg-crit-soft transition-colors">
                      <Ban className="w-5 h-5 text-crit" />
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/70 group-hover:text-crit transition-colors" />
                  </div>
                </div>
                <div className="h-0.5 w-10 bg-crit rounded-full mb-2" />
                <p className="text-caption text-muted-foreground/70 group-hover:text-foreground transition-colors">Click to open rejection audit log →</p>
              </button>
            </div>

            {/* Onboarding Table */}
            <div className="bg-card rounded-card border border-border overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border bg-muted/70 flex items-center justify-between">
                <div>
                  <h3 className="text-body font-semibold text-foreground">Active Onboarding Workflow</h3>
                  <p className="text-caption text-muted-foreground/70 mt-0.5">Live queue - vendors under onboarding (Draft · Submitted · Revise · Expired)</p>
                </div>
                <span className="text-caption font-semibold bg-primary/10 text-primary px-2.5 py-1 rounded-full">
                  {onboardingVendors.length} in queue
                </span>
              </div>
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-body">
                  <thead>
                    <tr className="bg-muted border-b border-border">
                      {["Vendor", "Category", "Status", "Submission Deadline", "Document Progress", "Last Updated", "Actions"].map((col) => (
                        <th key={col} className={`px-4 py-3 text-label text-muted-foreground  ${col === "Actions" ? "text-center" : "text-left"}`}>
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {onboardingVendors.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-16 text-center">
                          <Building2 className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
                          <p className="text-body text-muted-foreground/70 font-medium">No active onboarding vendors</p>
                        </td>
                      </tr>
                    ) : (
                      onboardingVendors.map((vendor, index) => {
                        const pct = docProgress(vendor.documentsUploaded, vendor.totalDocuments);
                        // Compute live - works for both seed vendors (no pre-computed value) and live API vendors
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
                          <tr key={vendor.id} className={`transition-colors hover:bg-primary/5/20 ${index % 2 === 0 ? "bg-card" : "bg-muted/40"}`}>
                            <td className="px-4 py-3.5">
                              <div className="font-semibold text-foreground">{vendor.companyProfile?.legalName || "N/A"}</div>
                              <div className="text-caption text-muted-foreground/70 mt-0.5">{vendor.companyProfile?.contactPerson || "-"}</div>
                            </td>
                            <td className="px-4 py-3.5 text-muted-foreground">{vendor.category}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-caption font-semibold ${getOnboardingBadge(vendor.status, vendor.autoSubmittedAt)}`}>
                                  {vendor.status}
                                </span>
                                {vendor.autoSubmittedAt && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-caption font-semibold bg-warn-soft text-warn border border-warn/20" title="Auto-submitted due to form expiration">
                                    Expired
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-muted-foreground">{vendor.deadline ? fmt(vendor.deadline) : "N/A"}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5 max-w-[160px]">
                                <div className="flex-1">
                                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden mb-1">
                                    <div
                                      className="h-full rounded-full transition-all duration-500"
                                      style={{
                                        width: `${formPct}%`,
                                        backgroundColor: isNearComplete ? "var(--brand-2)" : isMid ? "var(--chart-2)" : "var(--muted-foreground)",
                                      }}
                                    />
                                  </div>
                                  <div className="text-caption text-muted-foreground font-medium">{pct}% docs · {formPct}% form</div>
                                </div>
                                {isNearComplete && <div className="w-2 h-2 rounded-full bg-brand-2 shrink-0 animate-pulse" />}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                {isActivelyEditing(vendor.lastUpdatedAt) && (
                                  <div className="w-1.5 h-1.5 rounded-full bg-brand-2 animate-pulse" title="Currently Editing" />
                                )}
                                <span className="text-caption text-muted-foreground">{formatTimeSinceUpdate(vendor.lastUpdatedAt)}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-center gap-1.5">
                                <button onClick={() => { setSelectedVendor(vendor); setShowDetailView(true); }} className="px-2.5 py-1 text-caption font-semibold text-primary bg-primary/5 border border-primary/20 rounded hover:bg-primary/10 transition-colors">View</button>
                                {(vendor.status === "Submitted") && (
                                  <>
                                    <button onClick={() => { setSelectedVendor(vendor); setShowApproveModal(true); }} className="px-2.5 py-1 text-caption font-semibold text-good bg-good-soft border border-good/20 rounded hover:bg-good-soft transition-colors">Approve</button>
                                    <button onClick={() => { setSelectedVendor(vendor); setShowRejectModal(true); }} className="px-2.5 py-1 text-caption font-semibold text-crit bg-crit-soft border border-crit/20 rounded hover:bg-crit-soft transition-colors">Reject</button>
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
                <h2 className="text-body font-semibold text-foreground">Vendor Master Data</h2>
                <p className="text-caption text-muted-foreground/70 mt-0.5">Approved vendor records - permanent ERP master database</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => exportVendorsToExcel(filteredMasterVendors)}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-good/30 bg-good-soft/40 rounded-field hover:bg-good-soft hover:border-good/40 transition-all text-good"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="text-caption font-semibold">Export</span>
                </button>
                <button
                  onClick={() => setShowBlacklistedPanel(true)}
                  className="flex items-center gap-2 px-3 py-1.5 border border-crit/30 bg-crit-soft/40 rounded-field hover:bg-crit-soft hover:border-crit/40 transition-all group"
                >
                  <Shield className="w-3.5 h-3.5 text-crit group-hover:text-crit" />
                  <span className="text-caption font-semibold text-crit group-hover:text-crit">Blacklisted Vendors</span>
                  <span className="text-caption font-semibold bg-crit-soft text-crit px-1.5 py-0.5 rounded border border-crit/20">
                    {blacklistedVendors.length}
                  </span>
                </button>
                <span className="text-caption font-semibold bg-good-soft text-good px-2.5 py-1 rounded-full border border-good/20">
                  {filteredMasterVendors.length} vendors
                </span>
              </div>
            </div>
            <div className="bg-card rounded-card border border-border p-4">
              <div className="flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-label text-muted-foreground  mb-1.5">Search</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
                    <input type="text" value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} placeholder="Vendor ID, name, GST, contact..." className="w-full pl-9 pr-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90" />
                  </div>
                </div>
                {[
                  { label: "Category", value: masterCategoryFilter, set: setMasterCategoryFilter, options: ["Electrical", "Civil", "Mechanical", "Plumbing", "HVAC", "Materials"] },
                  { label: "Vendor Type", value: masterTypeFilter, set: setMasterTypeFilter, options: ["Manufacturer", "Supplier", "Supplier & Installer", "Contractor", "Service Provider", "Trader"] },
                  { label: "City", value: masterCityFilter, set: setMasterCityFilter, options: ["Mumbai", "Pune", "Bengaluru", "Chennai", "Delhi", "Kolkata", "Hyderabad", "Gurugram"] },
                ].map(({ label, value, set, options }) => (
                  <div key={label}>
                    <label className="block text-label text-muted-foreground  mb-1.5">{label}</label>
                    <select value={value} onChange={(e) => set(e.target.value)} className="pl-3 pr-8 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 bg-card appearance-none">
                      <option value="All">All</option>
                      {options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                ))}
                {(masterSearch || [masterCategoryFilter, masterTypeFilter, masterCityFilter].some((v) => v !== "All")) && (
                  <button onClick={() => { setMasterSearch(""); setMasterCategoryFilter("All"); setMasterTypeFilter("All"); setMasterCityFilter("All"); }} className="flex items-center gap-1.5 px-3 py-2 text-caption font-semibold text-muted-foreground border border-border rounded-field hover:bg-muted transition-colors">
                    <X className="w-3.5 h-3.5" />Clear
                  </button>
                )}
              </div>
            </div>
            <div className="bg-card rounded-card border border-border overflow-hidden">
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-body">
                  <thead>
                    <tr className="bg-muted border-b border-border">
                      {["Vendor ID", "Vendor Name", "Vendor Category", "GST Number", "Contact Person", "Contact Details", "Actions"].map((col) => (
                        <th key={col} className={`px-4 py-3 text-label text-muted-foreground  whitespace-nowrap ${col === "Actions" ? "text-center" : "text-left"}`}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredMasterVendors.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-16 text-center"><Search className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" /><p className="text-body text-muted-foreground/70">No vendors match your filters</p></td></tr>
                    ) : (
                      paginatedMasterVendors.map((vendor, index) => (
                        <tr key={vendor.id} className={`transition-colors hover:bg-primary/5/20 ${index % 2 === 0 ? "bg-card" : "bg-muted/40"}`}>
                          <td className="px-4 py-3.5"><span className="font-mono text-caption font-semibold text-primary bg-primary/5 px-2 py-1 rounded border border-primary/20">{vendor.vendorId}</span></td>
                          <td className="px-4 py-3.5"><div className="font-semibold text-foreground">{vendor.vendorName}</div><div className="text-caption text-muted-foreground/70 mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{vendor.city}</div></td>
                          <td className="px-4 py-3.5"><span className="text-caption bg-primary/8 text-primary font-semibold px-2 py-0.5 rounded">{vendor.vendorCategory}</span><div className="text-caption text-muted-foreground mt-1.5 font-medium">{vendor.vendorType}</div></td>
                          <td className="px-4 py-3.5"><span className="font-mono text-caption text-foreground bg-muted px-2 py-0.5 rounded">{vendor.gstNumber}</span></td>
                          <td className="px-4 py-3.5"><div className="text-caption font-medium text-foreground">{vendor.contactPerson}</div></td>
                          <td className="px-4 py-3.5"><div className="text-caption text-foreground">{vendor.contactPhone}</div><div className="text-caption text-muted-foreground/70 mt-0.5">{vendor.contactEmail}</div></td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-center gap-1.5">
                              <button onClick={() => openMasterVendorView(vendor)} className="p-1.5 text-primary hover:bg-primary/5 rounded transition-colors" title="View"><Eye className="w-4 h-4" /></button>
                              <button onClick={() => { setSelectedMasterVendor(vendor); setShowBlacklistMasterModal(true); }} className="p-1.5 text-crit hover:bg-crit-soft rounded transition-colors" title="Blacklist Vendor"><Shield className="w-4 h-4" /></button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="p-1.5 text-muted-foreground hover:bg-muted rounded transition-colors" title="More Actions">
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
                                    className="cursor-pointer flex items-center gap-2 text-caption"
                                  >
                                    <Download className="w-3.5 h-3.5 text-good" /> Download PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      if ((await askConfirm(`Are you sure you want to resend the VRF to ${vendor.vendorName} for detail updates?`))) {
                                        handleResendUpdate(vendor);
                                      }
                                    }}
                                    className="cursor-pointer flex items-center gap-2 text-caption border-t border-border mt-1 pt-1"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-primary" /> Resend Update Form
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
                <div className="px-5 py-3 border-t border-border bg-muted/60 flex items-center justify-between">
                  <p className="text-caption text-muted-foreground/70">Showing <strong className="text-muted-foreground">{(masterPage - 1) * MASTER_ITEMS_PER_PAGE + 1}-{Math.min(masterPage * MASTER_ITEMS_PER_PAGE, filteredMasterVendors.length)}</strong> of <strong className="text-muted-foreground">{filteredMasterVendors.length}</strong> vendors</p>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setMasterPage(p => Math.max(1, p - 1))} disabled={masterPage === 1} className="px-3 py-1 text-caption border border-border rounded hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Previous</button>
                    <span className="px-3 py-1 text-caption bg-primary text-primary-foreground rounded font-semibold">{masterPage} of {totalMasterPages}</span>
                    <button onClick={() => setMasterPage(p => Math.min(totalMasterPages, p + 1))} disabled={masterPage === totalMasterPages} className="px-3 py-1 text-caption border border-border rounded hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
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
            <CheckCircle className="w-10 h-10 text-muted-foreground/50 mb-3" />
            <p className="text-body text-muted-foreground/70 font-medium">No vendors pending review</p>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            {pendingVendors.map((vendor) => (
              <div key={vendor.id} className="bg-card border border-border rounded-card p-4 hover:border-primary/30 transition-all">
                {/* Vendor header */}
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="text-body font-semibold text-foreground">{vendor.companyProfile?.legalName || "N/A"}</h4>
                    <p className="text-caption text-muted-foreground/70 mt-0.5">{vendor.companyProfile?.contactPerson || "-"}</p>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-caption font-semibold border ${
                    vendor.status === "Revise"
                      ? "bg-warn-soft text-warn border-warn/20"
                      : "bg-primary/10 text-primary border-primary/20"
                  }`}>
                    {vendor.status === "Revise" ? "Revise" : "Submitted"}
                  </span>
                </div>

                {/* Info grid */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="bg-muted rounded px-2.5 py-1.5">
                    <p className="text-caption text-muted-foreground/70 font-semibold">Category</p>
                    <p className="text-caption font-semibold text-foreground mt-0.5">{vendor.category}</p>
                  </div>
                  <div className="bg-muted rounded px-2.5 py-1.5">
                    <p className="text-caption text-muted-foreground/70 font-semibold">Deadline</p>
                    <p className="text-caption font-semibold text-foreground mt-0.5">{vendor.deadline ? fmt(vendor.deadline) : "N/A"}</p>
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
                    <p className="text-caption text-muted-foreground/70 font-semibold">Form Completion</p>
                    <span className="text-caption font-semibold text-primary">{detailPct}%</span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${detailPct}%`,
                        backgroundColor: detailPct >= 75 ? "var(--brand-2)" : detailPct >= 40 ? "var(--chart-2)" : "var(--primary)",
                      }}
                    />
                  </div>
                    </>);
                  })()}
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-caption text-muted-foreground">
                      {isActivelyEditing(vendor.lastUpdatedAt) && (
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-2 animate-pulse" />
                          Currently Editing
                        </span>
                      )}
                      {!isActivelyEditing(vendor.lastUpdatedAt) && (
                        <span>Updated {formatTimeSinceUpdate(vendor.lastUpdatedAt)}</span>
                      )}
                    </p>
                  </div>
                </div>
                {vendor.status === "Revise" && vendor.rejectionReason && (
                  <div className="mb-3 bg-warn-soft border border-warn/20 rounded-field px-3 py-2">
                    <p className="text-caption font-semibold text-warn mb-0.5">Correction Issue</p>
                    <p className="text-caption text-warn leading-relaxed line-clamp-2">{vendor.rejectionReason}</p>
                  </div>
                )}

                {/* TOP ACTION: View */}
                <button
                  onClick={() => { setSelectedVendor(vendor); setShowDetailView(true); setShowPendingPanel(false); }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 mb-2 text-caption font-semibold text-primary bg-primary/5 border border-primary/20 rounded hover:bg-primary/90/10 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View
                </button>

                {/* Divider */}
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex-1 h-px bg-muted" />
                  <span className="text-caption text-muted-foreground/70 font-semibold">Decision</span>
                  <div className="flex-1 h-px bg-muted" />
                </div>

                {/* BOTTOM ACTIONS: Accept / Reject */}

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => { setSelectedVendor(vendor); setShowApproveModal(true); setShowPendingPanel(false); }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-caption font-semibold text-good bg-good-soft border border-good/20 rounded hover:bg-good-soft transition-colors"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Accept
                  </button>

                  <button
                    onClick={() => { setSelectedVendor(vendor); setShowRejectModal(true); setShowPendingPanel(false); }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-caption font-semibold text-crit bg-crit-soft border border-crit/20 rounded hover:bg-crit-soft transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>

                  <button
                    onClick={() => { openResendModal(vendor); }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-caption font-semibold text-primary bg-card border border-border rounded hover:bg-muted transition-colors"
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
          <div className="fixed top-0 left-0 h-full w-[48%] min-w-[420px] max-w-[760px] bg-card z-[300] flex flex-col overflow-hidden shadow-overlay border-r border-border">
            <div className="bg-card border-b border-border shrink-0">
              <div className="px-5 py-4 flex items-center justify-between">
                <div>
                  <h2 className="text-body font-semibold text-foreground">Vendor Detail Review</h2>
                  <p className="text-caption text-muted-foreground mt-0.5">{selectedVendor.companyProfile?.legalName}</p>
                </div>
                <button onClick={() => { setShowDetailView(false); setDashboardPreviewUrl(null); }} className="text-muted-foreground/70 hover:text-foreground hover:bg-muted transition-colors p-1.5 rounded"><X className="w-5 h-5" /></button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 bg-card">
              <VendorDetailContent 
                vendor={selectedVendor} 
                gstAction={<GstVerificationFlow vendor={selectedVendor} />}
                onViewDocument={handleDashboardViewInPane}
              />
            </div>
            
            <div className="px-5 py-4 border-t border-border bg-muted shrink-0 flex items-center justify-end gap-3">
              <button onClick={() => { setShowDetailView(false); setDashboardPreviewUrl(null); }} className="px-5 py-2 border border-border rounded-field text-body font-medium text-muted-foreground hover:bg-muted transition-colors">Close</button>
              {(selectedVendor.status === "Submitted" || selectedVendor.status === "Revise") && (
                <button onClick={() => { setShowDetailView(false); openResendModal(selectedVendor); }} className="flex items-center gap-1.5 px-4 py-2 text-caption font-semibold text-primary bg-card border border-border rounded-field hover:bg-muted transition-colors"><RefreshCcw className="w-3.5 h-3.5" />Resend Form</button>
              )}
              {selectedVendor.status === "Submitted" && (
                <>
                  <button onClick={() => { setShowDetailView(false); setShowRejectModal(true); }} className="px-4 py-2 bg-crit text-primary-foreground rounded-field text-caption font-semibold hover:bg-crit transition-colors">Reject</button>
                  <button onClick={() => { setShowDetailView(false); setShowApproveModal(true); }} className="px-4 py-2 bg-brand-2 text-primary-foreground rounded-field text-caption font-semibold hover:bg-brand-2/90 transition-colors">Approve Vendor</button>
                </>
              )}
            </div>
          </div>

          {dashboardPreviewUrl && (
            <div className="fixed top-0 right-0 h-full w-[52%] bg-muted z-[300] flex flex-col shadow-overlay border-l border-border animate-in slide-in-from-right duration-300">
              <div className="bg-card border-b border-border px-5 py-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/5 rounded flex items-center justify-center text-primary">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-body font-semibold text-foreground">{dashboardPreviewDocName}</h3>
                    <p className="text-caption text-muted-foreground">Document Preview</p>
                  </div>
                </div>
                <button onClick={() => { setDashboardPreviewUrl(null); setDashboardPreviewDocName(""); }} className="p-2 hover:bg-muted rounded-full text-muted-foreground transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 p-0">
                {dashboardPreviewUrl === "__NOT_FOUND__" ? (
                  <div className="h-full flex flex-col items-center justify-center text-muted-foreground/70">
                    <FileText className="w-12 h-12 mb-3 text-muted-foreground/70" />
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
          <div className="bg-card rounded-card shadow-overlay w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-brand-2">
              <h2 className="text-body font-semibold text-primary-foreground">Approve Vendor</h2>
              <button onClick={() => setShowApproveModal(false)} className="text-primary-foreground/70 hover:text-primary-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-good-soft flex items-center justify-center shrink-0"><CheckCircle className="w-6 h-6 text-good" /></div>
                <div><p className="text-body font-semibold text-foreground">{selectedVendor.companyProfile?.legalName}</p><p className="text-caption text-muted-foreground/70">{selectedVendor.category}</p></div>
              </div>
              <p className="text-body text-muted-foreground mb-5 leading-relaxed">Approving this vendor will add them to the Vendor Master Data as an active approved record.</p>
              <div className="flex gap-3">
                <button onClick={() => setShowApproveModal(false)} className="flex-1 px-4 py-2.5 border border-border rounded-field text-body font-medium text-muted-foreground hover:bg-muted">Cancel</button>
                <button onClick={() => handleApprove(selectedVendor)} disabled={isApproving} className={`flex-1 px-4 py-2.5 bg-brand-2 text-primary-foreground rounded-field text-body font-semibold hover:bg-brand-2/90 ${isApproving ? 'opacity-70 cursor-wait' : ''}`}>{isApproving ? 'Approving...' : 'Confirm Approval'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Reject Modal ══ */}
      {showRejectModal && selectedVendor && (
        <div className="fixed inset-0 bg-black/50 z-[210] flex items-center justify-center p-4" onClick={() => { setShowRejectModal(false); setRejectionReason(""); }}>
          <div className="bg-card rounded-card shadow-overlay w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-crit">
              <h2 className="text-body font-semibold text-primary-foreground">Reject Vendor</h2>
              <button onClick={() => { setShowRejectModal(false); setRejectionReason(""); }} className="text-primary-foreground/70 hover:text-primary-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-crit-soft flex items-center justify-center shrink-0"><XCircle className="w-6 h-6 text-crit" /></div>
                <div><p className="text-body font-semibold text-foreground">{selectedVendor.companyProfile?.legalName}</p><p className="text-caption text-muted-foreground/70">{selectedVendor.category}</p></div>
              </div>
              <div className="mb-5">
                <label className="block text-label text-muted-foreground  mb-2">Rejection Reason <span className="text-crit">*</span></label>
                <textarea value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} rows={4} className="w-full px-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-crit/30 focus:border-crit/40 resize-none" placeholder="Provide a detailed reason (e.g., incomplete documentation, failed verification...)" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowRejectModal(false); setRejectionReason(""); }} className="flex-1 px-4 py-2.5 border border-border rounded-field text-body font-medium text-muted-foreground hover:bg-muted">Cancel</button>
                <button onClick={handleReject} disabled={isRejecting} className={`flex-1 px-4 py-2.5 bg-crit text-primary-foreground rounded-field text-body font-semibold hover:bg-crit ${isRejecting ? 'opacity-70 cursor-wait' : ''}`}>{isRejecting ? 'Rejecting...' : 'Confirm Rejection'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Resend Modal ══ */}
      {showResendModal && (
        <div className="fixed inset-0 bg-black/50 z-[210] flex items-center justify-center p-4" onClick={() => setShowResendModal(false)}>
          <div className="bg-card rounded-card shadow-overlay w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <div>
                <h2 className="text-body font-semibold text-foreground">Resend Registration Link</h2>
                <p className="text-caption text-muted-foreground mt-0.5">Resend onboarding form with optional admin note</p>
              </div>
              <button onClick={() => setShowResendModal(false)} className="text-muted-foreground/70 hover:text-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><Send className="w-5 h-5 text-primary" /></div>
                <div>
                  <p className="text-body font-semibold text-foreground">{resendFormData.vendorCompany || 'Vendor'}</p>
                  <p className="text-caption text-muted-foreground/70">{resendFormData.vendorEmail || '-'}</p>
                </div>
              </div>

              <div className="bg-muted border border-border rounded p-4">
                <p className="text-label text-muted-foreground  mb-2">Message to Vendor (optional)</p>
                <textarea value={resendFormData.reason} onChange={(e) => setResendFormData({ ...resendFormData, reason: e.target.value })} rows={4} className="w-full px-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 resize-none" placeholder="Add a short note for the vendor (e.g., please correct missing signature)..." />
              </div>

              <div>
                <label className="block text-label text-muted-foreground  mb-2">New Submission Deadline</label>
                <DateInput value={resendFormData.deadline || ''} onChange={(e) => setResendFormData({ ...resendFormData, deadline: e.target.value })} className="w-full px-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90" />
              </div>


            </div>
            <div className="px-6 py-4 border-t border-border bg-muted flex items-center justify-end gap-3">
              <button onClick={() => setShowResendModal(false)} className="px-4 py-2 border border-border rounded-field text-body font-medium text-muted-foreground hover:bg-muted">Cancel</button>
              <button onClick={handleResend} className={`px-4 py-2 bg-primary text-primary-foreground rounded-field text-body font-semibold hover:bg-primary/90 ${sendingLink ? 'opacity-70 cursor-wait' : ''}`}>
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
          <div className="bg-card rounded-card shadow-overlay w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-foreground">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-crit" />
                <h2 className="text-body font-semibold text-primary-foreground">Blacklist Vendor</h2>
              </div>
              <button onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }} className="text-primary-foreground/70 hover:text-primary-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="bg-crit-soft border border-crit/20 rounded-card p-4 mb-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-crit shrink-0 mt-0.5" />
                  <div>
                    <p className="text-caption font-semibold text-crit mb-1">Critical Action Warning</p>
                    <p className="text-caption text-crit leading-relaxed">Blacklisting permanently blocks this vendor from all future procurement processes. This action is irreversible and reserved for fraud, repeated failures, or legal violations.</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-muted flex items-center justify-center shrink-0 border-2 border-crit/40"><Shield className="w-6 h-6 text-crit" /></div>
                <div><p className="text-body font-semibold text-foreground">{selectedVendor.companyProfile?.legalName}</p><p className="text-caption text-muted-foreground/70">{selectedVendor.category}</p></div>
              </div>
              <div className="mb-5">
                <label className="block text-label text-muted-foreground  mb-2">Blacklist Reason <span className="text-crit">*</span></label>
                <textarea value={blacklistReason} onChange={(e) => setBlacklistReason(e.target.value)} rows={4} className="w-full px-3 py-2 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-crit/30 focus:border-crit/40 resize-none" placeholder="Provide detailed justification (e.g., fraud detected, repeated contract failures, legal violations...)" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }} className="flex-1 px-4 py-2.5 border border-border rounded-field text-body font-medium text-muted-foreground hover:bg-muted">Cancel</button>
                <button onClick={handleBlacklist} className="flex-1 px-4 py-2.5 bg-foreground text-primary-foreground rounded-field text-body font-semibold hover:bg-secondary flex items-center justify-center gap-1.5">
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
          <div className="bg-card rounded-card shadow-overlay w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-crit/20 bg-crit">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary-foreground" />
                <h2 className="text-body font-semibold text-primary-foreground">Blacklist Vendor - Compliance Action</h2>
              </div>
              <button onClick={() => { setShowBlacklistMasterModal(false); setMasterBlacklistReason(""); }} className="text-primary-foreground/80 hover:text-primary-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="bg-crit-soft border border-crit/20 rounded-card p-4 mb-5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-crit shrink-0 mt-0.5" />
                  <div>
                    <p className="text-caption font-semibold text-crit mb-1">Governance Warning - Irreversible Action</p>
                    <p className="text-caption text-crit leading-relaxed">This action removes the vendor from the approved master database and permanently blocks them from all procurement activities. Reserved for fraud, compliance violations, or critical policy breaches.</p>
                  </div>
                </div>
              </div>
              <div className="bg-muted border border-border rounded-card p-4 mb-5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-label text-muted-foreground  mb-1">Vendor ID</p>
                    <p className="text-body font-mono font-semibold text-primary">{selectedMasterVendor.vendorId}</p>
                  </div>
                  <div>
                    <p className="text-label text-muted-foreground  mb-1">Category</p>
                    <p className="text-body font-semibold text-foreground">{selectedMasterVendor.vendorCategory}</p>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-border">
                  <p className="text-label text-muted-foreground  mb-1">Vendor Name</p>
                  <p className="text-body font-semibold text-foreground">{selectedMasterVendor.vendorName}</p>
                </div>
              </div>
              <div className="mb-5">
                <label className="block text-label text-muted-foreground  mb-2">Blacklist Reason <span className="text-crit">*</span></label>
                <textarea value={masterBlacklistReason} onChange={(e) => setMasterBlacklistReason(e.target.value)} rows={5} className="w-full px-3 py-2.5 border border-border rounded-field text-body focus:outline-none focus:ring-2 focus:ring-crit/30 focus:border-crit/40 resize-none" placeholder="Document the compliance issue, fraud detection, or policy violation that requires blacklisting..." />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowBlacklistMasterModal(false); setMasterBlacklistReason(""); }} className="flex-1 px-4 py-2.5 border border-border rounded-field text-body font-semibold text-muted-foreground hover:bg-muted transition-colors">Cancel</button>
                <button onClick={async () => {
                  if (!masterBlacklistReason.trim()) { alert("Please provide a blacklist reason for audit compliance"); return; }
                  try {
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
                      alert("Vendor blacklisted successfully.");
                    } else {
                      throw new Error("Unexpected response from server");
                    }
                  } catch (error) {
                    console.error(`❌ Error blacklisting vendor:`, error);
                    alert("Failed to blacklist vendor. Please try again.");
                  } finally {
                    setShowBlacklistMasterModal(false);
                    setSelectedMasterVendor(null);
                    setMasterBlacklistReason("");
                  }
                }} className="flex-1 px-4 py-2.5 bg-crit text-primary-foreground rounded-field text-body font-semibold hover:bg-crit transition-colors flex items-center justify-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Confirm Blacklist
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* ══ Blacklisted Vendors Slide-Over ══ */}
      <SlideOver open={showBlacklistedPanel} onClose={() => setShowBlacklistedPanel(false)} title="Blacklisted Vendors - Compliance Registry" subtitle={`${blacklistedVendors.length} vendor${blacklistedVendors.length !== 1 ? "s" : ""} permanently blocked from procurement`}>
        {blacklistedVendors.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center px-6">
            <Shield className="w-10 h-10 text-muted-foreground/50 mb-3" />
            <p className="text-body text-muted-foreground/70 font-medium">No blacklisted vendors</p>
            <p className="text-caption text-muted-foreground/70 mt-1">Clean compliance registry</p>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            {blacklistedVendors.map((vendor) => (
              <div key={vendor.id} className="bg-card border border-crit/20 rounded-card p-4 hover:border-crit/30 transition-all">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="text-body font-semibold text-foreground">{vendor.companyProfile?.legalName || "N/A"}</h4>
                    <div className="flex items-center gap-1 text-caption text-muted-foreground/70 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      {vendor.city || "-"} · {vendor.category}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-caption font-semibold bg-crit text-primary-foreground">
                    <Shield className="w-2.5 h-2.5" />
                    Blacklisted
                  </span>
                </div>
                <div className="bg-crit-soft border border-crit/20 rounded-field px-3 py-2 mb-3">
                  <p className="text-label text-crit mb-1">Blacklist Reason</p>
                  <p className="text-caption text-crit leading-relaxed">{vendor.blacklistReason || "Policy violation."}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-muted rounded px-2.5 py-1.5 border border-border">
                    <p className="text-caption text-muted-foreground font-semibold">Blacklisted Date</p>
                    <p className="text-caption font-semibold text-foreground mt-0.5">{fmt(vendor.blacklistedAt || vendor.submittedAt)}</p>
                  </div>
                  <div className="bg-muted rounded px-2.5 py-1.5 border border-border">
                    <p className="text-caption text-muted-foreground font-semibold">Blacklisted By</p>
                    <p className="text-caption font-semibold text-foreground mt-0.5">{vendor.blacklistedBy || "Procurement"}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-end">
                  <button onClick={() => { setSelectedVendor(vendor); setShowDetailView(true); setShowBlacklistedPanel(false); }} className="flex items-center gap-1.5 px-2.5 py-1 text-caption font-semibold text-muted-foreground bg-card border border-border rounded hover:bg-muted transition-colors">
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
