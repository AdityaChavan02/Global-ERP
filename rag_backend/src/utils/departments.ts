// Canonical department_id <-> human label mapping. Mirrors
// Frontend/src/app/config/departments.ts so the approve flow can turn the
// onboarding form's free-text department into a User.department_id.

export const DEPARTMENT_ID_TO_LABEL: Record<string, string> = {
  "dept-hr": "HR",
  "dept-training-hr": "Training & HR",
  "dept-admin": "Admin",
  "dept-fin": "Finance",
  "dept-finance": "Finance",
  "dept-finance-compliance": "Finance & Compliance",
  "dept-accounts": "Accounts",
  "dept-procurement": "Procurement",
  "dept-pmg": "PMG",
  "dept-marketing": "Marketing",
  "dept-laser": "Laser",
  "dept-machine-shop": "Machine Shop",
  "dept-lab": "Lab",
  "dept-cleaning": "Cleaning",
};

/** Best-effort reverse lookup: a department name (or an id already) -> dept-id. */
export function resolveDepartmentId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;
  if (raw.startsWith("dept-")) return raw;

  const lower = raw.toLowerCase();
  for (const [id, label] of Object.entries(DEPARTMENT_ID_TO_LABEL)) {
    if (label.toLowerCase() === lower) return id;
  }
  if (lower.includes("training")) return "dept-training-hr";
  if (lower.includes("hr") || lower.includes("human resource")) return "dept-hr";
  if (lower.includes("admin")) return "dept-admin";
  if (lower.includes("compliance")) return "dept-finance-compliance";
  if (lower.includes("finance") || lower.includes("account")) return "dept-fin";
  if (lower.includes("procure")) return "dept-procurement";
  if (lower.includes("pmg") || lower.includes("project management")) return "dept-pmg";
  if (lower.includes("market")) return "dept-marketing";
  if (lower.includes("laser")) return "dept-laser";
  if (lower.includes("machine")) return "dept-machine-shop";
  if (lower.includes("lab")) return "dept-lab";
  if (lower.includes("clean") || lower.includes("housekeep")) return "dept-cleaning";
  return null;
}
