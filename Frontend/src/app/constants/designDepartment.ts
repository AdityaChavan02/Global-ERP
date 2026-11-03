// ─── Design Department - sub-departments & Mechanical sub-disciplines ───────
//
// The Design Department groups the 5 engineering drawing-register
// sub-departments. Each has its own dashboard + drawing register, RBAC-scoped
// so a user assigned to a sub-department sees only that sub-department's data
// (spec: docs/reference/design-department-module-spec.md).
//
// The register `department` column keeps the values the existing PMG code
// already uses ("Architecture" | "Structural" | "Mechanical" | "Electrical" |
// "PHE&FF") - this file is the single source for labels / routes / config.

export type DesignDepartmentKey =
  | "Architecture"
  | "Structural"
  | "Mechanical"
  | "Electrical"
  | "PHE&FF";

export interface DesignDepartmentConfig {
  /** value stored in pmg_deliverables.department + passed to /api/pmg/* */
  key: DesignDepartmentKey;
  /** human label for headings / cards / nav */
  label: string;
  /** dashboard route (existing routes reused where present) */
  route: string;
  /** User.department_id that maps to this sub-department */
  departmentId: string;
  /** register layout: only Architecture carries Tender + Schematic families */
  layout: "ARCH" | "GFC";
}

export const DESIGN_DEPARTMENTS: DesignDepartmentConfig[] = [
  { key: "Architecture", label: "Architecture", route: "/architecture-dashboard", departmentId: "dept-architecture", layout: "ARCH" },
  { key: "Structural",   label: "Structural",   route: "/structural-dashboard",   departmentId: "dept-structural",   layout: "GFC"  },
  { key: "Mechanical",   label: "Mechanical",   route: "/mechanical-dashboard",   departmentId: "dept-mechanical",   layout: "GFC"  },
  { key: "Electrical",   label: "Electrical",   route: "/electrical-dashboard",   departmentId: "dept-electrical",   layout: "GFC"  },
  { key: "PHE&FF",       label: "Plumbing (PHE & FF)", route: "/plumbing-dashboard", departmentId: "dept-plumbing",  layout: "GFC"  },
];

export const DESIGN_DEPARTMENT_BY_KEY: Record<DesignDepartmentKey, DesignDepartmentConfig> =
  DESIGN_DEPARTMENTS.reduce((acc, d) => {
    acc[d.key] = d;
    return acc;
  }, {} as Record<DesignDepartmentKey, DesignDepartmentConfig>);

export const DESIGN_DEPARTMENT_BY_DEPARTMENT_ID: Record<string, DesignDepartmentConfig> =
  DESIGN_DEPARTMENTS.reduce((acc, d) => {
    acc[d.departmentId] = d;
    return acc;
  }, {} as Record<string, DesignDepartmentConfig>);

// ── Mechanical sub-disciplines ────────────────────────────────────────────
//
// Mechanical's register is banded into horizontal row-groups by
// sub-discipline. An employee registered to a single sub-discipline (e.g.
// Utility) sees only that band; the Mechanical HOD + PMG see all bands.
// "Fire Fighting" is one of these - it is NOT a separate top-level
// sub-department.

export type MechanicalSubDiscipline =
  | "General"
  | "ELV"
  | "FireFighting"
  | "Instrumentation"
  | "Utility";

export const MECHANICAL_SUB_DISCIPLINES: { key: MechanicalSubDiscipline; label: string }[] = [
  { key: "General",         label: "General" },
  { key: "ELV",             label: "ELV" },
  { key: "FireFighting",    label: "Fire Fighting" },
  { key: "Instrumentation", label: "Instrumentation" },
  { key: "Utility",         label: "Utility" },
];

export const MECHANICAL_SUB_DISCIPLINE_KEYS = MECHANICAL_SUB_DISCIPLINES.map((s) => s.key);

// ── Revision families for the drawing register ────────────────────────────
// GFC-only layout uses just GFC (R0, R1, ...). Architecture also uses TENDER
// (T1, T2, ...) and SCHEMATIC (S1, S2, ...). Codes are dynamic - a new column is
// added by inserting another revision row.

export type RevisionFamily = "TENDER" | "SCHEMATIC" | "GFC";

export const REVISION_FAMILIES_BY_LAYOUT: Record<"ARCH" | "GFC", RevisionFamily[]> = {
  ARCH: ["TENDER", "SCHEMATIC", "GFC"],
  GFC: ["GFC"],
};

export const REVISION_FAMILY_META: Record<RevisionFamily, { label: string; prefix: string }> = {
  TENDER:    { label: "Tender Drawings",       prefix: "T" },
  SCHEMATIC: { label: "Schematic",             prefix: "S" },
  GFC:       { label: "Good for Construction", prefix: "R" },
};
