import { disablePush } from "./push";
/* Shared auth/session helpers used across the app shell. */

export type UserRole =
  | "EMPLOYEE" // legacy, == JUNIOR
  | "JUNIOR"
  | "TEAM_LEADER"
  | "SENIOR_MANAGER"
  | "MANAGEMENT"
  | "HR"
  | "ADMIN"
  // Company-wide tenant configuration (Company Settings) alongside ADMIN.
  // Not tied to a department_id on the backend.
  | "DIRECTOR"
  // Account-credential operations only (force a reset, read the access
  // log) - never product data. Not offered on the onboarding role picker;
  // granted deliberately, not as part of hiring someone in.
  | "SYSTEM_ADMIN";

/**
 * The three working levels offered when giving someone a login:
 *   Junior  - their own data only
 *   Manager - heads of department (HR is a manager too): their department's attendance and
 *             leave approvals, never salary or other financial data
 *   Senior  - directors and senior management: everything, including the audit log
 * Existing HR / Admin / Management logins keep working; they are just not offered for new people.
 */
export const ONBOARDING_ROLES: { value: Exclude<UserRole, "EMPLOYEE">; label: string }[] = [
  { value: "JUNIOR", label: "Junior" },
  { value: "TEAM_LEADER", label: "Manager" },
  { value: "SENIOR_MANAGER", label: "Senior" },
];

export const ROLE_LABEL: Record<UserRole, string> = {
  EMPLOYEE: "Junior",
  JUNIOR: "Junior",
  TEAM_LEADER: "Manager",
  SENIOR_MANAGER: "Senior",
  MANAGEMENT: "Senior (Management)",
  HR: "Manager (HR)",
  ADMIN: "Admin",
  DIRECTOR: "Senior (Director)",
  SYSTEM_ADMIN: "System Admin",
};

export interface CurrentUser {
  contract_worker?: boolean;
  id?: number;
  employee_id?: string;
  department_id?: string | null;
  role?: UserRole;
  is_ceo?: boolean;
  email?: string;
  name?: string;
  /** Employee photo (data URL) when one is on file; the shell avatar falls
   *  back to initials when this is absent. */
  photo?: string | null;
  /** Working areas this person holds on top of their level (from the server). */
  areas?: Partial<Record<AreaKey, "view" | "edit">>;
  /** The same grants with their scope: "ALL" people or only the people "BELOW" this person. */
  modules?: Partial<Record<AreaKey, { level: "view" | "edit"; scope: "ALL" | "BELOW" }>>;
  /** "SENIOR" | "HR" | "MANAGER" | "JUNIOR" as decided by the server. */
  tier?: string;
  /** True only for people switched on for face punch from their phone. */
  phonePunch?: boolean;
  /** What this person signs in with: a mobile number, or an email when they have no mobile. */
  loginId?: string | null;
}

/** The CEO: a MANAGEMENT user flagged is_ceo. Signs employment agreements. */
export function isCeo(user: CurrentUser | null): boolean {
  return !!user?.is_ceo;
}

/** A "head" (department/team lead and up) sees every project. HR never does. */
export function isHead(user: CurrentUser | null): boolean {
  return (
    (user?.role === "TEAM_LEADER" || user?.role === "SENIOR_MANAGER" || user?.role === "MANAGEMENT") &&
    user.department_id !== "dept-hr"
  );
}

export function getCurrentUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * HR staff: anyone at manager level or above in the HR department (HR is a manager too,
 * so a "Manager" login in HR counts the same as the legacy HR role).
 */
export function isHr(user: CurrentUser | null): boolean {
  if (user?.department_id !== "dept-hr") return false;
  return user.role === "HR" || user.role === "TEAM_LEADER" || user.role === "SENIOR_MANAGER" || user.role === "MANAGEMENT";
}

/** Senior management: directors and senior managers see everything, including the audit log. */
export function isSenior(user: CurrentUser | null): boolean {
  return user?.role === "SENIOR_MANAGER" || user?.role === "MANAGEMENT" || user?.role === "DIRECTOR";
}

/** Manager level and above: team attendance and leave (a manager only ever receives their own department). */
export function isManagerOrAbove(user: CurrentUser | null): boolean {
  return user?.role === "TEAM_LEADER" || user?.role === "HR" || user?.role === "ADMIN" || isSenior(user);
}

export function isAdmin(user: CurrentUser | null): boolean {
  return user?.role === "ADMIN" && user.department_id === "dept-admin";
}

/** Credential operations only (force a password reset, read the access
 *  event log) - not gated on department, since the role itself is the
 *  whole grant. */
export function isSystemAdmin(user: CurrentUser | null): boolean {
  return user?.role === "SYSTEM_ADMIN";
}

/** Employee Master is the only HRMS view shared with the Admin department. */
export function canReadEmployeeMaster(user: CurrentUser | null): boolean {
  return isHr(user) || isAdmin(user) || isManagerOrAbove(user);
}

/** Company Settings (tenant-onboarding configuration) - Admin or Director.
 *  No department_id check for the DIRECTOR branch: DIRECTOR isn't tied to a
 *  department on the backend. */
export function canManageCompanySettings(user: CurrentUser | null): boolean {
  return isAdmin(user) || user?.role === "DIRECTOR";
}

export function getUserInitials(name?: string): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function logout(navigate: (path: string) => void, opts: { keepPush?: boolean } = {}) {
  // Signing out on purpose stops this device getting the person's notifications; a timeout does not. Then end the
  // session on the server (not only on screen).
  void (opts.keepPush ? Promise.resolve() : disablePush()).finally(() => fetch("/api/logout", { method: "POST", credentials: "same-origin", keepalive: true }).catch(() => undefined));
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  navigate("/");
}

export type AreaKey =
  | "hr_preview" | "team_skills"
  | "dashboard" | "insights" | "hr_reports" | "employees" | "attendance" | "late_stay" | "mgmt_tasks" | "performance"
  | "training" | "induction" | "records" | "manpower" | "recruitment" | "onboarding" | "salary_decisions"
  | "payroll" | "leave" | "documents" | "grievance" | "policies"
  | "separation" | "exit_nodues" | "exit_settlement"
  | "contractors" | "company_settings" | "access_roles" | "assets" | "work_modules" | "finance_modules" | "erp_modules";

/** True when the person holds a module (view or edit). The server decides; this only follows its answer. */
export function hasArea(user: CurrentUser | null, area: AreaKey): boolean {
  return !!user?.areas?.[area];
}

/** True when the person can change things in a module, not just look. */
export function canEditArea(user: CurrentUser | null, area: AreaKey): boolean {
  return user?.areas?.[area] === "edit";
}

/** "BELOW" when edit is limited to the people who report to this person. */
export function areaScope(user: CurrentUser | null, area: AreaKey): "ALL" | "BELOW" | null {
  return user?.modules?.[area]?.scope ?? null;
}

/** Chat is one room for managers and senior management; the server refuses everyone else. */
export function canChat(user: CurrentUser | null): boolean {
  return ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "DIRECTOR", "HR", "ADMIN"].includes(String(user?.role));
}

/** Sent on `window` when the stored permissions change, so the menus can redraw. */
export const ACCESS_CHANGED = "clusterhr:access-changed";

/** Holds a module for the whole company (to see it; view-only pages hide the buttons themselves). What Access & Roles
 *  says, not the role's name, decides which version of a screen a person gets. */
export function worksFor(user: CurrentUser | null, area: AreaKey): boolean {
  return hasArea(user, area) && areaScope(user, area) !== "BELOW";
}

/** May change that module for anyone, not only the people below them. */
export function managesArea(user: CurrentUser | null, area: AreaKey): boolean {
  return canEditArea(user, area) && areaScope(user, area) !== "BELOW";
}

/** Ask the server what this person may see and keep it with the stored user. True when it changed. */
export async function refreshAccess(): Promise<boolean> {
  try {
    const res = await fetch("/api/access/me", { credentials: "same-origin" });
    if (!res.ok) return false;
    const j = await res.json();
    const raw = localStorage.getItem("user");
    if (!raw) return false;
    const u = JSON.parse(raw);
    const before = JSON.stringify([u.areas, u.modules, u.tier, u.phonePunch, u.rulesOwner, u.loginId, u.features]);
    u.loginId = j.loginId ?? null;
    u.rulesOwner = !!j.rulesOwner;
    u.superAdmin = !!j.superAdmin;
    u.features = j.features ?? {};
    u.areas = j.areas ?? {};
    u.modules = j.modules ?? {};
    u.tier = j.tier;
    u.phonePunch = !!j.phonePunch;
    if (JSON.stringify([u.areas, u.modules, u.tier, u.phonePunch, u.rulesOwner, u.loginId, u.features]) === before) return false;
    localStorage.setItem("user", JSON.stringify(u));
    // Several parts of the screen ask; whichever answer arrives first must reach the menu, not only its asker.
    window.dispatchEvent(new Event(ACCESS_CHANGED));
    return true;
  } catch {
    return false;
  }
}
