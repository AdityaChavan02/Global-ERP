// ─── Company Document Numbering Standard ─────────────────────────────────────
// Format: XXXX-ORG-AA-DD-SSS-TTT-RR

// ── Organization Codes (ORG) ────────────────────────────────────────────────
export const ORG_CODES: { code: string; description: string; keywords: string[] }[] = [
  { code: "M&M", description: "Mahindra", keywords: ["m&m", "mahindra"] },
  { code: "CEAT", description: "Ceat Tyre", keywords: ["ceat"] },
  { code: "PROLO", description: "Prologis Warehouse", keywords: ["prologis", "prolo"] },
  { code: "WL", description: "Windsor Laguna", keywords: ["windsor", "laguna"] },
  { code: "GEN", description: "General / Other", keywords: [] },
];

// ── Area / Zone Codes (AA) ──────────────────────────────────────────────────
export const AREA_CODES: { code: string; description: string }[] = [
  { code: "00", description: "Common / Entire Project" },
  { code: "01", description: "Production Area 1" },
  { code: "02", description: "Production Area 2" },
  { code: "03", description: "Production Area 3" },
  { code: "04", description: "Production Area 4" },
  { code: "05", description: "Utility Area" },
  { code: "06", description: "Warehouse 1" },
  { code: "07", description: "Warehouse 2" },
  { code: "08", description: "Admin Building" },
  { code: "09", description: "External Works" },
  { code: "10", description: "Infrastructure" },
  { code: "11", description: "Tank Farm" },
  { code: "12", description: "Substation" },
];

// ── Discipline Codes (DD) ───────────────────────────────────────────────────
export const DISCIPLINE_CODES: { code: string; description: string }[] = [
  { code: "PM", description: "Project Management" },
  { code: "CI", description: "Civil" },
  { code: "ST", description: "Structural" },
  { code: "AR", description: "Architecture" },
  { code: "EL", description: "Electrical" },
  { code: "ME", description: "Mechanical" },
  { code: "UT", description: "Utilities" },
  { code: "FP", description: "Fire Protection" },
  { code: "PL", description: "Plumbing / PHE" },
  { code: "EN", description: "Environmental" },
  { code: "ELV", description: "ELV / IBMS" },
  { code: "PR", description: "Procurement" },
  { code: "QA", description: "Quality Assurance" },
  { code: "HS", description: "HSE / Safety" },
  { code: "IN", description: "Instrumentation" },
  { code: "BIM", description: "BIM / 3D" },
];

// Map department prop → default discipline code
export const DEPARTMENT_TO_DISCIPLINE: Record<string, string> = {
  "Architecture": "AR",
  "Structural": "ST",
  "Mechanical": "ME",
  "Electrical": "EL",
  "PHE&FF": "PL",
};

// ── Document Type Codes (TTT) ───────────────────────────────────────────────
export const DOC_TYPE_CODES: { code: string; description: string; category: string }[] = [
  // Engineering & Design
  { code: "DWG", description: "Drawing", category: "Engineering & Design" },
  { code: "GA", description: "General Arrangement", category: "Engineering & Design" },
  { code: "GFC", description: "Good for Construction", category: "Engineering & Design" },
  { code: "IFC", description: "Issued for Construction", category: "Engineering & Design" },
  { code: "CAL", description: "Calculation", category: "Engineering & Design" },
  { code: "DBR", description: "Design Basis Report", category: "Engineering & Design" },
  { code: "SPEC", description: "Specification", category: "Engineering & Design" },
  { code: "CN", description: "Concept Note", category: "Engineering & Design" },
  { code: "SLD", description: "Single Line Diagram", category: "Engineering & Design" },
  { code: "PFD", description: "Process Flow Diagram", category: "Engineering & Design" },
  { code: "P&ID", description: "Piping & Instrumentation Diagram", category: "Engineering & Design" },

  // Project Management
  { code: "MOM", description: "Minutes of Meeting", category: "Project Management" },
  { code: "SCH", description: "Schedule", category: "Project Management" },
  { code: "REP", description: "Report", category: "Project Management" },
  { code: "LOG", description: "Log Register", category: "Project Management" },
  { code: "KPI", description: "KPI Report", category: "Project Management" },
  { code: "DPR", description: "Daily Progress Report", category: "Project Management" },
  { code: "WPR", description: "Weekly Progress Report", category: "Project Management" },
  { code: "MPR", description: "Monthly Progress Report", category: "Project Management" },

  // Procurement & Contracts
  { code: "RFQ", description: "Request for Quotation", category: "Procurement & Contracts" },
  { code: "RFP", description: "Request for Proposal", category: "Procurement & Contracts" },
  { code: "TDR", description: "Tender Document", category: "Procurement & Contracts" },
  { code: "BOQ", description: "Bill of Quantities", category: "Procurement & Contracts" },
  { code: "MTO", description: "Material Take-Off", category: "Procurement & Contracts" },
  { code: "BID", description: "Bid Evaluation", category: "Procurement & Contracts" },
  { code: "LOA", description: "Letter of Award", category: "Procurement & Contracts" },
  { code: "PO", description: "Purchase Order", category: "Procurement & Contracts" },
  { code: "CNT", description: "Contract", category: "Procurement & Contracts" },
  { code: "AGR", description: "Agreement", category: "Procurement & Contracts" },

  // Construction & Site
  { code: "MTD", description: "Method Statement", category: "Construction & Site" },
  { code: "ITP", description: "Inspection Test Plan", category: "Construction & Site" },
  { code: "MIR", description: "Material Inspection Request", category: "Construction & Site" },
  { code: "WIR", description: "Work Inspection Request", category: "Construction & Site" },
  { code: "NCR", description: "Non-Conformance Report", category: "Construction & Site" },
  { code: "RFI", description: "Request for Information", category: "Construction & Site" },
  { code: "CLS", description: "Checklist", category: "Construction & Site" },
  { code: "INS", description: "Inspection Report", category: "Construction & Site" },

  // Vendor & Shop Drawings
  { code: "VDR", description: "Vendor Drawing", category: "Vendor & Shop Drawings" },
  { code: "SHP", description: "Shop Drawing", category: "Vendor & Shop Drawings" },
  { code: "FAB", description: "Fabrication Drawing", category: "Vendor & Shop Drawings" },
  { code: "ASB", description: "As-Built Drawing", category: "Vendor & Shop Drawings" },
  { code: "O&M", description: "Operation & Maintenance Manual", category: "Vendor & Shop Drawings" },
  { code: "DAT", description: "Data Sheet", category: "Vendor & Shop Drawings" },

  // Utilities & Systems
  { code: "CA", description: "Compressed Air", category: "Utilities & Systems" },
  { code: "HVAC", description: "HVAC System", category: "Utilities & Systems" },
  { code: "PWR", description: "Power Distribution", category: "Utilities & Systems" },
  { code: "LTG", description: "Lighting", category: "Utilities & Systems" },
  { code: "EAR", description: "Earthing", category: "Utilities & Systems" },
  { code: "WTR", description: "Water System", category: "Utilities & Systems" },
  { code: "FIR", description: "Fire Protection", category: "Utilities & Systems" },
  { code: "GAS", description: "Gas System", category: "Utilities & Systems" },
  { code: "FUEL", description: "Fuel System", category: "Utilities & Systems" },

  // Statutory & Approvals
  { code: "SUB", description: "Submission Drawing", category: "Statutory & Approvals" },
  { code: "APR", description: "Approval Document", category: "Statutory & Approvals" },
  { code: "NOC", description: "No Objection Certificate", category: "Statutory & Approvals" },
  { code: "LIC", description: "License", category: "Statutory & Approvals" },
  { code: "COM", description: "Compliance Document", category: "Statutory & Approvals" },
];

// ── Revision Codes (RR) ────────────────────────────────────────────────────
export const REVISION_CODES: { code: string; description: string }[] = [
  { code: "R0", description: "Initial Issue" },
  { code: "R1", description: "Revision 1" },
  { code: "R2", description: "Revision 2" },
  { code: "R3", description: "Revision 3" },
  { code: "R4", description: "Revision 4" },
  { code: "R5", description: "Revision 5" },
  { code: "A", description: "Approved" },
  { code: "B", description: "For Review" },
  { code: "C", description: "For Construction" },
];

// ── Helper: Auto-derive ORG code from project name ─────────────────────────
export function deriveOrgCode(projectName: string): string {
  const lower = projectName.toLowerCase();
  for (const org of ORG_CODES) {
    if (org.keywords.some((kw) => lower.includes(kw))) {
      return org.code;
    }
  }
  // Fallback to first 4 alphanumeric characters of project name in uppercase
  const clean = projectName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return clean.slice(0, 4) || "GEN";
}

// ── Helper: Compose full document number ────────────────────────────────────
export function composeDocNumber(
  projectId: string,
  orgCode: string,
  areaCode: string,
  disciplineCode: string,
  seqNo: number,
  docTypeCode: string,
  revisionCode: string
): string {
  const seq = String(seqNo).padStart(3, "0");
  return `${projectId}-${orgCode}-${areaCode}-${disciplineCode}-${seq}-${docTypeCode}-${revisionCode}`;
}

// ── Helper: Get unique DOC_TYPE categories ──────────────────────────────────
export function getDocTypeCategories(): string[] {
  const cats = new Set(DOC_TYPE_CODES.map((d) => d.category));
  return Array.from(cats);
}
