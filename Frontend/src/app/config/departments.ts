/* Canonical department_id -> human label mapping, shared across the app shell.
 *
 * This mirrors whatever a tenant currently has seeded/configured in
 * Company Settings (rag_backend/prisma/seed.ts department list for the
 * default tenant). It is NOT the source of truth - the Department table is -
 * but until every screen fetches departments from `/api/company-settings/departments`
 * instead of hardcoding labels, this map has to be kept in sync by hand.
 */

export const departmentIdMap: Record<string, string> = {
  "dept-admin": "Admin",
  "dept-hr": "HR",
  "dept-finance": "Finance",
  "dept-accounts": "Accounts",
  "dept-procurement": "Procurement",
  "dept-pmg": "PMG",
  "dept-marketing": "Marketing",
  "dept-laser": "Laser",
  "dept-machine-shop": "Machine Shop",
  "dept-lab": "Lab",
  "dept-cleaning": "Cleaning",
  "dept-training-hr": "Training & HR",
  "dept-finance-compliance": "Finance & Compliance",
};

/** Distinct human department names, for pickers. */
export const DEPARTMENT_NAMES: string[] = Array.from(new Set(Object.values(departmentIdMap))).sort();

export function departmentLabel(departmentId: string | null | undefined): string {
  if (!departmentId) return "Department";
    if (departmentIdMap[departmentId]) return departmentIdMap[departmentId];
    // Fallback for an id this map doesn't know about yet (e.g. a
    // newly-created custom department): turn "dept-some-name" into
    // "Some Name" instead of leaking the raw id string into the UI.
    return departmentId
        .replace(/^dept-/, "")
        .split("-")
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ") || departmentId;
}
