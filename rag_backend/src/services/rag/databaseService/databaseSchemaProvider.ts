/**
 * Provides a static schema context string derived from the Prisma schema.
 *
 * Using a static description (rather than Prisma.dmmf which requires a
 * generated client) gives us:
 *  1. Full TypeScript compatibility regardless of Prisma version
 *  2. Ability to annotate tables with business-context hints for the LLM
 *  3. No runtime dependency on the Prisma build output
 *
 * Keep this file in sync with prisma/schema.prisma.
 */

export interface SchemaTableInfo {
  /** Prisma model name */
  modelName: string;
  /** Actual PostgreSQL table name */
  tableName: string;
  /** Business description for LLM context */
  description: string;
  /** Column definitions */
  columns: {
    name: string;
    type: string;
    notes?: string;
  }[];
  /** Optional array of departments that can access this table. If undefined, all can access. */
  authorizedDepartments?: string[];
}

/** Complete, business-annotated schema for all queryable tables */
export const QUERYABLE_SCHEMA: SchemaTableInfo[] = [
  {
    modelName: "Employee",
    tableName: "Employee",
    description: "Master employee records (HR). Primary key is EMPNO (string).",
    columns: [
      { name: "EMPNO", type: "TEXT", notes: "PRIMARY KEY - use double quotes in SQL: \"EMPNO\". Values are prefixed with 'EMP', e.g., 'EMP002'. Use LIKE '%002%' if user provides only numbers." },
      { name: "candidateId", type: "TEXT", notes: "NULLABLE" },
      { name: "name", type: "TEXT" },
      { name: "nationality", type: "TEXT", notes: "NULLABLE" },
      { name: "reportingManager", type: "TEXT", notes: "NULLABLE" },
      { name: "department", type: "TEXT", notes: "NULLABLE - free-text department name on the employee record" },
      { name: "dateOfBirth", type: "TEXT", notes: "NULLABLE" },
      { name: "grade", type: "TEXT", notes: "NULLABLE" },
      { name: "designation", type: "TEXT", notes: "NULLABLE" },
      { name: "maritalStatus", type: "TEXT", notes: "NULLABLE" },
      { name: "bloodGroup", type: "TEXT", notes: "NULLABLE" },
      { name: "panNo", type: "TEXT", notes: "NULLABLE" },
      { name: "aadhaar", type: "TEXT", notes: "NULLABLE" },
      { name: "presentAddress", type: "TEXT", notes: "NULLABLE" },
      { name: "presentMobile", type: "TEXT", notes: "NULLABLE" },
      { name: "presentEmail", type: "TEXT", notes: "NULLABLE" },
      { name: "permanentAddress", type: "TEXT", notes: "NULLABLE" },
      { name: "permanentMobile", type: "TEXT", notes: "NULLABLE" },
      { name: "permanentEmail", type: "TEXT", notes: "NULLABLE" },
      { name: "emergencyContactPerson", type: "TEXT", notes: "NULLABLE" },
      { name: "emergencyMobile", type: "TEXT", notes: "NULLABLE" },
      { name: "emergencyAddress", type: "TEXT", notes: "NULLABLE" },
      { name: "family", type: "JSON", notes: "JSON array of family members (relation, name, dob, occupation)" },
      { name: "education", type: "JSON", notes: "JSON array of educational degrees" },
      { name: "training", type: "JSON", notes: "JSON array of training programs" },
      { name: "employment", type: "JSON", notes: "JSON array of past employment history" },
      { name: "languages", type: "JSON", notes: "JSON array of known languages and proficiencies" },
      { name: "references", type: "JSON", notes: "JSON array of professional references" },
      { name: "computerProficiency", type: "TEXT", notes: "NULLABLE" },
      { name: "specialTraining", type: "TEXT", notes: "NULLABLE" },
      { name: "passportNo", type: "TEXT", notes: "NULLABLE" },
      { name: "licenseNo", type: "TEXT", notes: "NULLABLE" },
      { name: "hobbies", type: "TEXT", notes: "NULLABLE" },
      { name: "photoDataUrl", type: "TEXT", notes: "NULLABLE - base64-encoded photo of the employee. Always include this in SELECT when querying employee details." },
      { name: "created_at", type: "TIMESTAMPTZ" },
      { name: "updated_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "Department",
    tableName: "Department",
    description: "Organizational departments. Used to scope users and vendors.",
    columns: [
      { name: "id", type: "TEXT", notes: "PRIMARY KEY" },
      { name: "name", type: "TEXT", notes: "UNIQUE" },
      { name: "code", type: "TEXT", notes: "NULLABLE, UNIQUE" },
      { name: "created_at", type: "TIMESTAMPTZ" },
      { name: "updated_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "AssetAssignment",
    tableName: "AssetAssignment",
    description: "IT asset assignments to employees. Join with ITAssetDetail for specific assets.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "employeeId", type: "TEXT", notes: "FK → Employee.EMPNO" },
      { name: "employeeName", type: "TEXT" },
      { name: "employeeEmail", type: "TEXT", notes: "NULLABLE" },
      { name: "status", type: "TEXT", notes: "Active | Inactive | Returned" },
      { name: "assignedAt", type: "TIMESTAMPTZ" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "ITAssetDetail",
    tableName: "ITAssetDetail",
    description: "Individual IT assets linked to an AssetAssignment. Has one-to-many with AssetAssignment.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "assetAssignmentId", type: "UUID", notes: "FK → AssetAssignment.id" },
      { name: "assetName", type: "TEXT" },
      { name: "modelName", type: "TEXT" },
      { name: "serialNumber", type: "TEXT", notes: "NULLABLE" },
      { name: "assetId", type: "TEXT" },
      { name: "dateAssigned", type: "TEXT", notes: "NULLABLE" },
      { name: "dateExpires", type: "TEXT", notes: "NULLABLE" },
      { name: "warrantyDate", type: "TEXT", notes: "NULLABLE" },
      { name: "description", type: "TEXT", notes: "NULLABLE" },
    ],
  },
  {
    modelName: "ExportVendor",
    tableName: "export_vendors",
    description: "Approved export vendors. Use this table to answer questions about vendor lists.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "vendorId", type: "TEXT", notes: "UNIQUE business ID" },
      { name: "vendorName", type: "TEXT" },
      { name: "companyName", type: "TEXT", notes: "NULLABLE" },
      { name: "contactPerson", type: "TEXT", notes: "NULLABLE" },
      { name: "email", type: "TEXT", notes: "UNIQUE" },
      { name: "phone", type: "TEXT", notes: "NULLABLE" },
      { name: "logisticsModes", type: "TEXT[]", notes: "Array of logistics modes" },
      { name: "registrationData", type: "JSON", notes: "Contains registered address, bank details, PAN, GST, etc." },
      { name: "submissionId", type: "TEXT", notes: "NULLABLE" },
      { name: "sourceInquiryId", type: "TEXT", notes: "NULLABLE" },
      { name: "approvedAt", type: "TIMESTAMPTZ", notes: "NULLABLE" },
      { name: "remarks", type: "TEXT", notes: "NULLABLE" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "ExportVendorSubmission",
    tableName: "export_vendor_submissions",
    description: "Pending/draft export vendor registration submissions awaiting review.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "vendorEmail", type: "TEXT", notes: "UNIQUE" },
      { name: "vendorName", type: "TEXT" },
      { name: "companyName", type: "TEXT", notes: "NULLABLE" },
      { name: "contactPerson", type: "TEXT", notes: "NULLABLE" },
      { name: "phone", type: "TEXT", notes: "NULLABLE" },
      { name: "remarks", type: "TEXT", notes: "NULLABLE" },
      { name: "reviewedBy", type: "TEXT", notes: "NULLABLE" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
      { name: "reviewedAt", type: "TIMESTAMPTZ", notes: "NULLABLE" },
    ],
  },
  {
    modelName: "Vendor",
    tableName: "vendors",
    description: "Approved procurement vendors. Each belongs to a department.",
    columns: [
      { name: "vendor_id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "department_id", type: "TEXT", notes: "NULLABLE FK → Department.id" },
      { name: "company_name", type: "TEXT" },
      { name: "vendor_category", type: "TEXT" },
      { name: "gst_number", type: "TEXT" },
      { name: "contact_person_name", type: "TEXT" },
      { name: "contact_details", type: "TEXT" },
      { name: "created_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "VendorRegistrationRequest",
    tableName: "vendor_registration_requests",
    description: "Procurement vendor onboarding requests with status tracking.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "form_token", type: "TEXT", notes: "UNIQUE" },
      { name: "vendor_email", type: "TEXT" },
      { name: "vendor_company", type: "TEXT", notes: "NULLABLE" },
      {
        name: "status",
        type: "TEXT",
        notes:
          "Enum: DRAFT | SUBMITTED | PENDING | IN_REVIEW | CORRECTION_REQUIRED | APPROVED | REJECTED | BLACKLISTED | EXPIRED",
      },
      { name: "submission_deadline", type: "TIMESTAMPTZ", notes: "NULLABLE" },
      { name: "rejection_reason", type: "TEXT", notes: "NULLABLE" },
      { name: "created_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "OnboardingSubmission",
    tableName: "OnboardingSubmission",
    description: "Candidate onboarding form submissions. Status: Pending | Approved | Rejected.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "name", type: "TEXT" },
      { name: "email", type: "TEXT" },
      { name: "department", type: "TEXT", notes: "NULLABLE" },
      { name: "status", type: "TEXT", notes: "Pending | Approved | Rejected" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "ExportInquiry",
    tableName: "export_inquiries",
    description: "Export inquiry/RFQ forms created by the EXIM department and sent to vendors for quotation. formType: OCEAN_FREIGHT | AIR_FREIGHT | RAIL_FREIGHT | ROAD_FREIGHT | CUSTOMS_CLEARANCE | TRANSPORT | PACKING_LABELLING_WH_RFQ. status: DRAFT | SENT | SUBMITTED | APPROVED | REJECTED.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "referenceNumber", type: "TEXT", notes: "UNIQUE - auto-generated e.g. REF-2025-001" },
      { name: "formType", type: "TEXT", notes: "Enum: OCEAN_FREIGHT | AIR_FREIGHT | RAIL_FREIGHT | ROAD_FREIGHT | CUSTOMS_CLEARANCE | TRANSPORT | PACKING_LABELLING_WH_RFQ" },
      { name: "status", type: "TEXT", notes: "Enum: DRAFT | SENT | SUBMITTED | APPROVED | REJECTED" },
      { name: "sectionA", type: "JSON", notes: "NULLABLE - Inquiry details" },
      { name: "sectionB", type: "JSON", notes: "NULLABLE - Routing / Cargo & Packing" },
      { name: "sectionC", type: "JSON", notes: "NULLABLE - Cargo & Container / Labelling" },
      { name: "sectionD", type: "JSON", notes: "NULLABLE - Storage Requirements (PACKING_LABELLING_WH_RFQ only)" },
      { name: "createdBy", type: "TEXT", notes: "EXIM user email who created the inquiry" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
      { name: "updatedAt", type: "TIMESTAMPTZ" },
      { name: "sentAt", type: "TIMESTAMPTZ", notes: "NULLABLE - when sent to vendors" },
      { name: "expiresAt", type: "TIMESTAMPTZ", notes: "NULLABLE - inquiry deadline" },
      { name: "deletedAt", type: "TIMESTAMPTZ", notes: "NULLABLE - soft delete timestamp" },
    ],
  },
  {
    modelName: "ESISubmission",
    tableName: "ESISubmission",
    description: "ESI submission records for employees. Admin only.",
    authorizedDepartments: ["admin"],
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "candidateId", type: "TEXT" },
      { name: "name", type: "TEXT" },
      { name: "email", type: "TEXT" },
      { name: "formData", type: "JSON", notes: "Complete ESI form data" },
      { name: "status", type: "TEXT", notes: "Pending | Approved | Rejected" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "EPFSubmission",
    tableName: "EPFSubmission",
    description: "EPF submission records for employees. Admin only.",
    authorizedDepartments: ["admin"],
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "candidateId", type: "TEXT" },
      { name: "name", type: "TEXT" },
      { name: "email", type: "TEXT" },
      { name: "formData", type: "JSON", notes: "Complete EPF form data" },
      { name: "status", type: "TEXT", notes: "Pending | Approved | Rejected" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "NominationSubmission",
    tableName: "NominationSubmission",
    description: "Employee nomination details. Admin only.",
    authorizedDepartments: ["admin"],
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "candidateId", type: "TEXT" },
      { name: "name", type: "TEXT" },
      { name: "email", type: "TEXT" },
      { name: "formData", type: "JSON", notes: "Complete Nomination form data" },
      { name: "status", type: "TEXT", notes: "Pending | Approved | Rejected" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
    ],
  },

  // ── PROCUREMENT: VENDOR REGISTRATION ADDITIONAL TABLES ────────────────────
  {
    modelName: "VendorRegistrationData",
    tableName: "vendor_registration_data",
    description: "Detailed form data submitted by vendors during registration. Linked 1:1 to vendor_registration_requests.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "registration_request_id", type: "UUID", notes: "FK → vendor_registration_requests.id (UNIQUE)" },
      { name: "form_data", type: "JSON", notes: "Complete vendor registration form payload as JSON" },
      { name: "created_at", type: "TIMESTAMPTZ" },
      { name: "updated_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "VendorDocumentType",
    tableName: "vendor_document_types",
    description: "Catalogue of document types required for vendor registration (e.g. GST certificate, PAN card, bank statement).",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "document_name", type: "TEXT" },
      { name: "is_mandatory", type: "BOOLEAN", notes: "Whether this document is mandatory for registration" },
      { name: "created_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "VendorDocument",
    tableName: "vendor_documents",
    description: "Documents uploaded by vendors during the registration process. Each row links a file to a registration request and a document type.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "registration_request_id", type: "UUID", notes: "FK → vendor_registration_requests.id" },
      { name: "document_type_id", type: "UUID", notes: "FK → vendor_document_types.id" },
      { name: "file_url", type: "TEXT", notes: "URL to the uploaded document file" },
      { name: "uploaded_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "VendorEscalationContact",
    tableName: "vendor_escalation_contacts",
    description: "Escalation contact persons provided by a vendor during registration. Multiple contacts per registration request.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "registration_request_id", type: "UUID", notes: "FK → vendor_registration_requests.id" },
      { name: "sr_no", type: "TEXT", notes: "NULLABLE - serial number" },
      { name: "department", type: "TEXT", notes: "Vendor's department for escalation" },
      { name: "name_of_person", type: "TEXT", notes: "NULLABLE" },
      { name: "designation", type: "TEXT", notes: "NULLABLE" },
      { name: "email_id", type: "TEXT", notes: "NULLABLE" },
      { name: "mobile_no", type: "TEXT", notes: "NULLABLE" },
      { name: "sort_order", type: "INT", notes: "Default 0 - display order" },
      { name: "created_at", type: "TIMESTAMPTZ" },
      { name: "updated_at", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "VendorAssetRecord",
    tableName: "VendorAssetRecord",
    description: "Asset records submitted by external/physical vendors (non-IT). Parent record linked to GeneralAssetDetail for individual assets.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "vendorName", type: "TEXT" },
      { name: "vendorPhone", type: "TEXT", notes: "NULLABLE" },
      { name: "vendorAddress", type: "TEXT", notes: "NULLABLE" },
      { name: "status", type: "TEXT", notes: "Active | Inactive" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
      { name: "updatedAt", type: "TIMESTAMPTZ" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "GeneralAssetDetail",
    tableName: "GeneralAssetDetail",
    description: "Individual general/physical assets linked to a VendorAssetRecord. Covers non-IT assets like machinery, vehicles, furniture.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "vendorAssetRecordId", type: "UUID", notes: "FK → VendorAssetRecord.id" },
      { name: "assetType", type: "TEXT", notes: "Category of asset (e.g. Machinery, Vehicle)" },
      { name: "assetName", type: "TEXT" },
      { name: "modelName", type: "TEXT" },
      { name: "serialNumber", type: "TEXT", notes: "NULLABLE" },
      { name: "assetId", type: "TEXT", notes: "Business asset ID" },
      { name: "dateAssigned", type: "TEXT", notes: "NULLABLE" },
      { name: "dateExpires", type: "TEXT", notes: "NULLABLE" },
      { name: "warrantyDate", type: "TEXT", notes: "NULLABLE" },
      { name: "maintenanceDate", type: "TEXT", notes: "NULLABLE - last/next maintenance" },
      { name: "description", type: "TEXT", notes: "NULLABLE" },
    ],
  },

  // ── EXPORT: INQUIRY WORKFLOW TABLES ───────────────────────────────────────
  {
    modelName: "InquiryVendorAssignment",
    tableName: "inquiry_vendor_assignments",
    description: "Tracks which vendors were assigned/invited for each export inquiry. One row per vendor per inquiry. Contains access tokens sent to vendors.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "inquiryId", type: "UUID", notes: "FK → export_inquiries.id" },
      { name: "vendorId", type: "TEXT", notes: "Vendor business ID" },
      { name: "vendorEmail", type: "TEXT" },
      { name: "accessToken", type: "TEXT", notes: "UNIQUE - token sent to vendor for secure form access" },
      { name: "sentAt", type: "TIMESTAMPTZ", notes: "When the invitation was sent" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "InquirySubmission",
    tableName: "inquiry_submissions",
    description: "Vendor-filled quotation/submission for an export inquiry. Contains rate quotes and vendor details split across JSON sections.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "inquiryId", type: "UUID", notes: "FK → export_inquiries.id" },
      { name: "assignmentId", type: "UUID", notes: "FK → inquiry_vendor_assignments.id (UNIQUE)" },
      { name: "vendorId", type: "TEXT" },
      { name: "vendorEmail", type: "TEXT" },
      { name: "status", type: "TEXT", notes: "Enum: DRAFT | SENT | SUBMITTED | APPROVED | REJECTED" },
      { name: "sectionD", type: "JSON", notes: "NULLABLE - Rate Quotation (Ocean Freight)" },
      { name: "sectionE", type: "JSON", notes: "NULLABLE - Transit & Schedule / Warehouse Facility Details" },
      { name: "sectionF", type: "JSON", notes: "NULLABLE - Terms & Conditions" },
      { name: "sectionG", type: "JSON", notes: "NULLABLE - Freight Forwarder / Vendor Details" },
      { name: "sectionH", type: "JSON", notes: "NULLABLE - Approval & Authorization" },
      { name: "sectionF1", type: "JSON", notes: "NULLABLE - Packing & Labelling Charges (RFQ only)" },
      { name: "sectionF2", type: "JSON", notes: "NULLABLE - Warehouse Charges (RFQ only)" },
      { name: "submittedAt", type: "TIMESTAMPTZ", notes: "NULLABLE" },
      { name: "approvedAt", type: "TIMESTAMPTZ", notes: "NULLABLE" },
      { name: "rejectedAt", type: "TIMESTAMPTZ", notes: "NULLABLE" },
      { name: "reviewedBy", type: "TEXT", notes: "NULLABLE - reviewer email" },
      { name: "remarks", type: "TEXT", notes: "NULLABLE - rejection remarks" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
      { name: "updatedAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "ApprovedInquiryArchive",
    tableName: "approved_inquiry_archives",
    description: "Immutable archive of approved export inquiry submissions. Stores full snapshots of both the inquiry and vendor submission at time of approval.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "inquiryId", type: "UUID", notes: "FK → export_inquiries.id" },
      { name: "submissionId", type: "UUID", notes: "FK → inquiry_submissions.id (UNIQUE)" },
      { name: "referenceNumber", type: "TEXT", notes: "Inquiry reference number" },
      { name: "formType", type: "TEXT", notes: "Enum: OCEAN_FREIGHT | AIR_FREIGHT | etc." },
      { name: "vendorId", type: "TEXT" },
      { name: "vendorEmail", type: "TEXT" },
      { name: "inquirySnapshot", type: "JSON", notes: "Full inquiry data captured at time of approval" },
      { name: "submissionSnapshot", type: "JSON", notes: "Full vendor submission data captured at time of approval" },
      { name: "approvalStatus", type: "TEXT", notes: "Enum: APPROVED | REJECTED" },
      { name: "revisionHistory", type: "JSON", notes: "NULLABLE - history of any revisions" },
      { name: "approvedAt", type: "TIMESTAMPTZ" },
      { name: "approvedBy", type: "TEXT", notes: "NULLABLE - admin email who approved" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
    ],
  },
  {
    modelName: "InquiryAuditLog",
    tableName: "inquiry_audit_logs",
    description: "Audit trail for all actions on export inquiries (created, sent, submitted, approved, rejected). Use to trace history of an inquiry.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "inquiryId", type: "UUID", notes: "FK → export_inquiries.id" },
      { name: "submissionId", type: "UUID", notes: "NULLABLE - linked submission if action is submission-related" },
      { name: "action", type: "TEXT", notes: "e.g. CREATED | SENT | SUBMITTED | APPROVED | REJECTED | DELETED" },
      { name: "actor", type: "TEXT", notes: "Email/user who performed the action" },
      { name: "remarks", type: "TEXT", notes: "NULLABLE" },
      { name: "metadata", type: "JSON", notes: "NULLABLE - additional action metadata" },
      { name: "createdAt", type: "TIMESTAMPTZ" },
    ],
  },

  // ── ADMIN/HR: OFFER LETTERS ────────────────────────────────────────────────
  {
    modelName: "OfferLetter",
    tableName: "OfferLetter",
    description: "Offer letters generated and sent to candidates by HR/Admin. Tracks generation status and PDF delivery. Admin/HR only.",
    authorizedDepartments: ["admin"],
    columns: [
      { name: "id", type: "INT", notes: "PRIMARY KEY (auto-increment)" },
      { name: "candidate_name", type: "TEXT" },
      { name: "candidate_email", type: "TEXT" },
      { name: "department", type: "TEXT", notes: "Department the candidate is joining" },
      { name: "designation", type: "TEXT", notes: "Job title/designation" },
      { name: "annual_ctc", type: "TEXT", notes: "Annual CTC package offered" },
      { name: "joining_date", type: "TEXT", notes: "Expected date of joining" },
      { name: "offer_letter_number", type: "TEXT", notes: "NULLABLE - unique offer letter reference number" },
      { name: "generated_pdf_url", type: "TEXT", notes: "NULLABLE - URL to the generated PDF offer letter" },
      { name: "sent_status", type: "BOOLEAN", notes: "Whether the offer letter was emailed to the candidate" },
      { name: "sent_at", type: "TIMESTAMPTZ", notes: "NULLABLE - when the email was sent" },
      { name: "created_by", type: "TEXT", notes: "NULLABLE - admin/HR user who generated the letter" },
      { name: "created_at", type: "TIMESTAMPTZ" },
      { name: "updated_at", type: "TIMESTAMPTZ" },
    ],
  },

  {
    modelName: "PmgProject",
    tableName: "pmg_projects",
    description: "PMG Projects. Tracks high-level project information like name, client, status, region, sector.",
    columns: [
      { name: "projectId", type: "TEXT", notes: "PRIMARY KEY (e.g., '1007')" },
      { name: "projectName", type: "TEXT" },
      { name: "department_id", type: "TEXT" },
      { name: "client", type: "TEXT" },
      { name: "contractType", type: "TEXT" },
      { name: "totalProjectCost", type: "FLOAT" },
      { name: "status", type: "TEXT" }
    ],
  },
  {
    modelName: "PmgBillingCollectionEntry",
    tableName: "pmg_billing_collection_entries",
    description: "Billing and collection financial tracking for PMG projects. Tracks opening order, current open order, and balance.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "project_id", type: "TEXT", notes: "FK to pmg_projects.projectId" },
      { name: "project_name", type: "TEXT" },
      { name: "location", type: "TEXT" },
      { name: "portfolio", type: "TEXT" },
      { name: "opening_order", type: "FLOAT" },
      { name: "current_open_order", type: "FLOAT" },
      { name: "status", type: "TEXT" }
    ],
  },
  {
    modelName: "TravelClaim",
    tableName: "TravelClaim",
    description: "Employee travel and expense reimbursement claims. Tracks total reimbursable amount.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "empNo", type: "TEXT", notes: "Employee ID" },
      { name: "employeeName", type: "TEXT" },
      { name: "department", type: "TEXT" },
      { name: "claimDate", type: "TIMESTAMPTZ" },
      { name: "status", type: "TEXT", notes: "e.g. APPROVED, PENDING" },
      { name: "totalReimbursable", type: "FLOAT" },
      { name: "advancedTaken", type: "FLOAT" },
      { name: "amountDue", type: "FLOAT" },
      { name: "remarks", type: "TEXT" }
    ],
  },
  {
    modelName: "Payslip",
    tableName: "payslips",
    description: "Employee payslips containing salary, allowances, and deductions.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "empNo", type: "TEXT" },
      { name: "employeeName", type: "TEXT" },
      { name: "payMonth", type: "INT" },
      { name: "payYear", type: "INT" },
      { name: "grossEarnings", type: "FLOAT" },
      { name: "totalDeductions", type: "FLOAT" },
      { name: "netPayable", type: "FLOAT" }
    ],
  },
];

/**
 * Converts the schema table array into a compact markdown string
 * suitable for inclusion in an LLM prompt.
 */
export function getSchemaAsPromptContext(departmentId?: string): string {
  // Let the LLM access the full schema so it can answer cross-department queries.
  // The downstream Postgres user executing the query will be constrained by Row-Level Security (RLS) if applicable.
  const filteredSchema = QUERYABLE_SCHEMA;

  return filteredSchema.map((table) => {
    const columnLines = table.columns.map((col) => {
      const notes = col.notes ? ` - ${col.notes}` : "";
      return `    - ${col.name} (${col.type})${notes}`;
    });
    return `## Table: "${table.tableName}"  (Model: ${table.modelName})\n_${table.description}_\n${columnLines.join("\n")}`;
  }).join("\n\n");
}

/**
 * Returns just the table names and their model mappings.
 * Useful for quick reference without full column detail.
 */
export function getTableSummary(): string {
  return QUERYABLE_SCHEMA.map(
    (t) => `- "${t.tableName}" (${t.modelName}): ${t.description}`
  ).join("\n");
}
