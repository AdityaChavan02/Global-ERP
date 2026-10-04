// ─── Company Document Numbering Standard ─────────────────────────────────────
// Format: XXXX-SSS-TTT-RR (Simplified from XXXX-ORG-AA-DD-SSS-TTT-RR)

// ── Document Type Codes (TTT) ───────────────────────────────────────────────
export const DOC_TYPE_CODES: { code: string; description: string; category: string }[] = [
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

// ── Helper: Compose full document number ────────────────────────────────────
export function composeDocNumber(
  projectId: string,
  seqNo: number,
  docTypeCode: string,
  revisionCode: string
): string {
  const seq = String(seqNo).padStart(3, "0");
  return `${projectId}-${seq}-${docTypeCode}-${revisionCode}`;
}

// ── Helper: Get unique DOC_TYPE categories ──────────────────────────────────
export function getDocTypeCategories(): string[] {
  const cats = new Set(DOC_TYPE_CODES.map((d) => d.category));
  return Array.from(cats);
}
