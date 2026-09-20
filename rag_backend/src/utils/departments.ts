// Canonical department_id <-> human label mapping. Mirrors
// Frontend/src/app/config/departments.ts so the approve flow can turn the
// onboarding form's free-text department into a User.department_id.

export const DEPARTMENT_ID_TO_LABEL: Record<string, string> = {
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
  if (lower.includes("architect")) return "dept-architecture";
  if (lower.includes("structural")) return "dept-structural";
  if (lower.includes("mechanical")) return "dept-mechanical";
  if (lower.includes("electrical")) return "dept-electrical";
  if (lower.includes("plumb")) return "dept-plumbing";
  if (lower.includes("hr") || lower.includes("human resource")) return "dept-hr";
  if (lower.includes("admin")) return "dept-admin";
  if (lower.includes("finance") || lower.includes("account")) return "dept-fin";
  if (lower.includes("procure")) return "dept-procurement";
  if (lower.includes("export")) return "dept-export";
  if (lower.includes("pmg") || lower.includes("project management")) return "dept-pmg";
  if (lower.includes("delivery")) return "dept-delivery";
  return null;
}
