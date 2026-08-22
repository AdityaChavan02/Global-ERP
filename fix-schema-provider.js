const fs = require('fs');
const path = require('path');

const schemaPath = path.join(process.cwd(), 'rag_backend', 'src', 'services', 'rag', 'databaseService', 'databaseSchemaProvider.ts');
let content = fs.readFileSync(schemaPath, 'utf8');

// The new tables to add
const newTables = `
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
`;

content = content.replace(/\];\s*\/\*\*\s*\n\s*\*\s*Converts the schema table array/m, newTables + '];\n\n/**\n * Converts the schema table array');

const getContextRegex = /(export function getSchemaAsPromptContext\(departmentId\?: string\): string \{\n)[\s\S]*?(  return filteredSchema\.map)/m;
content = content.replace(getContextRegex, '$1  const filteredSchema = QUERYABLE_SCHEMA;\n$2');

fs.writeFileSync(schemaPath, content);
console.log("Updated schema provider");
