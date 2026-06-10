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
      { name: "EMPNO", type: "TEXT", notes: "PRIMARY KEY — use double quotes in SQL: \"EMPNO\". Values are prefixed with 'EMP', e.g., 'EMP002'. Use LIKE '%002%' if user provides only numbers." },
      { name: "candidateId", type: "TEXT", notes: "NULLABLE" },
      { name: "name", type: "TEXT" },
      { name: "nationality", type: "TEXT", notes: "NULLABLE" },
      { name: "reportingManager", type: "TEXT", notes: "NULLABLE" },
      { name: "department", type: "TEXT", notes: "NULLABLE — free-text department name on the employee record" },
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
      { name: "photoDataUrl", type: "TEXT", notes: "NULLABLE — base64-encoded photo of the employee. Always include this in SELECT when querying employee details." },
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
    modelName: "ExportInquirySubmission",
    tableName: "export_inquiries",
    description: "Export inquiry forms submitted by vendors.",
    columns: [
      { name: "id", type: "UUID", notes: "PRIMARY KEY" },
      { name: "inquiryId", type: "TEXT", notes: "UNIQUE" },
      { name: "vendorName", type: "TEXT" },
      { name: "companyName", type: "TEXT", notes: "NULLABLE" },
      { name: "email", type: "TEXT" },
      { name: "phone", type: "TEXT", notes: "NULLABLE" },
      { name: "department", type: "TEXT", notes: "default: Export" },
      { name: "submittedAt", type: "TIMESTAMPTZ" },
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
];

/**
 * Converts the schema table array into a compact markdown string
 * suitable for inclusion in an LLM prompt.
 */
export function getSchemaAsPromptContext(departmentId?: string): string {
  const isAdminOrHr = departmentId && (departmentId.toLowerCase().includes("admin") || departmentId.toLowerCase().includes("hr"));
  const isProcurement = departmentId && departmentId.toLowerCase().includes("procurement");
  const isExport = departmentId && departmentId.toLowerCase().includes("export");

  const filteredSchema = QUERYABLE_SCHEMA.filter(table => {
    // Enforce admin-only tables
    if (table.authorizedDepartments && table.authorizedDepartments.includes("admin") && !isAdminOrHr) {
      return false;
    }
    
    // Define table types
    const isExportTable = table.tableName.toLowerCase().includes("export");
    const isProcurementVendorTable = table.tableName.toLowerCase().includes("vendor") && !isExportTable || table.modelName === "GeneralAssetDetail";
    const isEmployeeTable = table.tableName === "Employee" || table.tableName === "AssetAssignment" || table.tableName === "ITAssetDetail" || table.tableName.toLowerCase().includes("submission") && !isExportTable;
    
    // Apply access control based on department
    if (isExport && !isExportTable) {
      return false; // Export users can ONLY see export tables
    }
    if (isProcurement && !isProcurementVendorTable) {
      return false; // Procurement users can ONLY see procurement vendor tables
    }
    if (isAdminOrHr && !isEmployeeTable) {
      return false; // Admin/HR users can ONLY see employee tables
    }

    return true;
  });

  return filteredSchema.map((table) => {
    const columnLines = table.columns.map((col) => {
      const notes = col.notes ? ` — ${col.notes}` : "";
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
