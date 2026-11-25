import { Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { getAccessTier } from "../middleware/accessScope";
import { hrWho } from "./hrAccess";

/**
 * "Who sees what" in one place.
 *
 * Two layers decide it:
 *   1. The login LEVEL (Role): Junior / Manager (department head) / Senior management / HR.
 *      This decides how far attendance and leave data reaches (accessScope.ts).
 *   2. AREA grants on a person: a short list of working areas with "view" or "edit". These give one
 *      person more than their level would, e.g. a Junior who runs recruitment, onboarding and
 *      separation. HR-department logins hold every area at "edit"; Senior management holds every
 *      area at "view" (they read, they do not change).
 *
 * A route is guarded by naming its area: requireArea("recruitment"). GET needs "view", anything
 * else needs "edit".
 */
export const AREAS = [
  "dashboard",
  "employees",
  "recruitment",
  "onboarding",
  "attendance",
  "payroll",
  "leave",
  "documents",
  "grievance",
  "policies",
  "separation",
  "contractors",
] as const;
export type Area = (typeof AREAS)[number];
export type AreaLevel = "view" | "edit";
export type AreaGrants = Partial<Record<Area, AreaLevel>>;

export const AREA_LABEL: Record<Area, string> = {
  dashboard: "HR dashboard",
  employees: "Employee Master",
  recruitment: "Recruitment",
  onboarding: "Onboarding",
  attendance: "Attendance (everyone)",
  payroll: "Salary & Payroll",
  leave: "Leave Management",
  documents: "Documents",
  grievance: "Issue Management",
  policies: "Policies & Policy Configuration",
  separation: "Separation (exit)",
  contractors: "Contractors",
};

/** Ready-made access sets HR picks from instead of ticking boxes one by one. */
export interface AccessPreset {
  key: string;
  label: string;
  description: string;
  /** Login level this preset puts the person on; null = leave the login level as it is. */
  role: Role | null;
  /** True for the HR-department login (sees and edits everything). */
  hrDepartment?: boolean;
  grants: AreaGrants;
}

export const ACCESS_PRESETS: AccessPreset[] = [
  {
    key: "EMPLOYEE",
    label: "Employee",
    description: "Their own attendance, leave, payslips and documents only.",
    role: Role.JUNIOR,
    grants: {},
  },
  {
    key: "DEPARTMENT_HEAD",
    label: "Department head",
    description:
      "Sees attendance and leave of the people in their own department only, can ask for a correction with a reason (HR decides), plus their own My HR.",
    role: Role.TEAM_LEADER,
    grants: {},
  },
  {
    key: "RECRUITMENT_ONBOARDING_SEPARATION",
    label: "Recruitment, onboarding and separation",
    description: "Works on Recruitment, Onboarding and Separation (view and edit), plus their own My HR. Nothing else in HR.",
    role: Role.JUNIOR,
    grants: { recruitment: "edit", onboarding: "edit", separation: "edit" },
  },
  {
    key: "HR_FULL",
    label: "HR (view and edit everything)",
    description: "The full HR workspace: every HR screen, view and edit.",
    role: Role.HR,
    hrDepartment: true,
    grants: {},
  },
];

const GRANT_KEYS = new Set<string>(AREAS);

export function cleanGrants(raw: unknown): AreaGrants {
  const out: AreaGrants = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (GRANT_KEYS.has(k) && (v === "view" || v === "edit")) out[k as Area] = v;
    }
  }
  return out;
}

export async function loadGrants(userId: number | undefined): Promise<AreaGrants> {
  if (!userId) return {};
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { areaAccess: true } });
  return cleanGrants(u?.areaAccess);
}

/**
 * Salary and payroll (every rupee amount: CTC, salary structures, payslips, advances, bonus) belong to the finance
 * department. Being in the HR department does NOT open it. Finance holds it in full, senior management can view it,
 * and anyone else only if the area is granted to them on their access record.
 */
export async function payrollLevelFor(req: HrmsRequest): Promise<AreaLevel | null> {
  const who = await hrWho(req);
  if (who.isFinance) return "edit";
  const granted = (await loadGrants(req.user?.id)).payroll;
  if (granted === "edit") return "edit";
  if (who.isDirector) return "view";
  return granted === "view" ? "view" : null;
}

/** What this request's user may do in an area. Null = nothing. */
export async function areaLevelFor(req: HrmsRequest, area: Area): Promise<AreaLevel | null> {
  if (area === "payroll") return payrollLevelFor(req);
  if (isHrDepartmentUser(req)) return "edit";
  const granted = (await loadGrants(req.user?.id))[area];
  if (granted === "edit") return "edit";
  if (getAccessTier(req) === "SENIOR") return "view";
  return granted === "view" ? "view" : null;
}

/** Route guard: GET needs view, any change needs edit. Replaces requireHrDepartment on routes that
 *  belong to one area so a person can be given just that area. */
export const requireArea = (area: Area) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
  if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const level = await areaLevelFor(req, area);
    const needed: AreaLevel = req.method === "GET" || req.method === "HEAD" ? "view" : "edit";
    if (!level || (needed === "edit" && level !== "edit")) {
      return res.status(403).json({
        success: false,
        message: level ? "You can view this area but not change it." : "You do not have access to this area.",
      });
    }
    next();
  } catch (e) {
    next(e);
  }
};

/** A person's own record, or someone who holds the payroll area (finance, senior management). HR alone does not. */
export const ownerOrPayroll = (param: string) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
  if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const own = req.user.employee_id ?? req.user.empno ?? "";
    if (own && String(req.params[param]) === own) return next();
    if (await payrollLevelFor(req)) return next();
    return res.status(403).json({ success: false, message: "Salary and payslips are visible to the person themselves and to finance only." });
  } catch (e) { next(e); }
};

/** The areas a user holds with their level, as shown in the app (nav and screens). */
export async function effectiveAreas(req: HrmsRequest): Promise<AreaGrants> {
  const out: AreaGrants = {};
  const tier = getAccessTier(req);
  const grants = await loadGrants(req.user?.id);
  const hr = isHrDepartmentUser(req);
  const payroll = await payrollLevelFor(req);
  for (const a of AREAS) {
    if (a === "payroll") { if (payroll) out.payroll = payroll; continue; }
    const lvl: AreaLevel | null = hr ? "edit" : grants[a] === "edit" ? "edit" : tier === "SENIOR" ? "view" : grants[a] ?? null;
    if (lvl) out[a] = lvl;
  }
  return out;
}
