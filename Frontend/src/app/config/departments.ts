/* Canonical department_id -> human label mapping, shared across the app shell. */

export const departmentIdMap: Record<string, string> = {
  "dept-architecture": "Architecture",
  "dept-structural": "Structural",
  "dept-mechanical": "Mechanical",
  "dept-electrical": "Electrical",
  "dept-plumbing": "Plumbing",
  "dept-hr": "HR",
  "dept-admin": "Admin",
  "dept-fin": "Finance",
  "dept-finance": "Finance",
  "dept-accounting": "Accounting",
  "dept-procurement": "Procurement",
  "dept-export": "Export",
  "dept-pmg": "PMG",
  "dept-delivery": "Delivery",
  "dept-construction": "Construction",
  "dept-ai": "Artificial Intelligence",
};

/** Distinct human department names, for pickers. */
export const DEPARTMENT_NAMES: string[] = Array.from(new Set(Object.values(departmentIdMap))).sort();

export function departmentLabel(departmentId: string | null | undefined): string {
  if (!departmentId) return "Department";
  if (departmentIdMap[departmentId]) return departmentIdMap[departmentId];
  const normalized = departmentId.toLowerCase();
  if (normalized.includes("admin")) return "Admin";
  if (normalized.includes("export")) return "Export";
  if (normalized.includes("hr")) return "HR";
  if (normalized.includes("procurement")) return "Procurement";
  if (normalized.includes("pmg")) return "PMG";
  if (normalized.includes("structural")) return "Structural";
  return departmentId;
}
