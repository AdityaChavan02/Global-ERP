import { Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { HrmsRequest } from "../middleware/rbac";
import { hrWho } from "./hrAccess";
import { MODULES, MODULE_KEYS, DEFAULT_ROLE_TEMPLATES, PACK_KEYS, Grant, Grants, Level, cleanGrantMap } from "./modules";
import { PolicyConfigService } from "../services/policyConfig.service";
import { preview } from "./preview";

/**
 * "Who sees what", in one place. Every feature is a module (utils/modules.ts). A person's access to a module is a level
 * (view, edit) and, for edit, a scope (ALL people, or only the people BELOW them in the reporting line).
 *
 *   role template  +  department template  (the higher level wins)  ->  the person's own grants replace it per module.
 *
 * A route is guarded by naming its module: requireArea("training"). GET needs "view", anything else needs "edit".
 * With scope BELOW, a change aimed at a person who is not below the caller is refused.
 */
export const AREAS = MODULE_KEYS;
export type Area = string;
export type AreaLevel = Level;
export type AreaGrants = Record<string, Level>;
export const AREA_LABEL: Record<string, string> = Object.fromEntries(MODULES.map((m) => [m.key, m.label]));

/** Ready-made starting points when HR sets someone up (kept from before; the full control is per module). */
export interface AccessPreset {
  key: string;
  label: string;
  description: string;
  role: Role | null;
  hrDepartment?: boolean;
  grants: Record<string, unknown>;
}
export const ACCESS_PRESETS: AccessPreset[] = [
  { key: "EMPLOYEE", label: "Employee", description: "Their own attendance, leave, payslips and documents only.", role: Role.JUNIOR, grants: {} },
  { key: "DEPARTMENT_HEAD", label: "Department head", description: "Their own department's attendance and leave, induction, reviews and requisitions for the people below them.", role: Role.TEAM_LEADER, grants: {} },
  { key: "RECRUITMENT_ONBOARDING_SEPARATION", label: "Recruitment, onboarding and separation", description: "Works on Recruitment, Onboarding and Separation.", role: Role.JUNIOR, grants: { recruitment: "edit", onboarding: "edit", separation: "edit" } },
  { key: "HR_FULL", label: "HR (everything except payroll and access)", description: "The full HR workspace. Salary and payroll stay with finance.", role: Role.HR, hrDepartment: true, grants: {} },
];

export const cleanGrants = (raw: unknown) => cleanGrantMap(raw);

// ── templates and per-person grants, cached briefly ─────────────────────────────
const TTL = 10_000;
let tplCache: { at: number; map: Map<string, Grants> } | null = null;
const userCache = new Map<number, { at: number; grants: Record<string, Grant | "none">; packs: string[] }>();
const subCache = new Map<string, { at: number; set: Set<string> }>();
export function clearAccessCache() { tplCache = null; userCache.clear(); subCache.clear(); holders.clear(); }

const NEWER_MODULES = ["mgmt_tasks"];
async function templates(): Promise<Map<string, Grants>> {
  if (tplCache && Date.now() - tplCache.at < TTL) return tplCache.map;
  const rows = await prisma.accessTemplate.findMany({ where: { organizationId: DEFAULT_ORG_ID } });
  const map = new Map<string, Grants>();
  for (const [role, g] of Object.entries(DEFAULT_ROLE_TEMPLATES)) map.set(`ROLE|${role}`, g);
  for (const r of rows) {
    const clean = cleanGrantMap(r.grants);
    const g: Grants = {};
    for (const [k, v] of Object.entries(clean)) if (v !== "none") g[k] = v;
    // A saved template replaces the default for that role, except that a module added after it was saved (never mentioned in it) keeps the default.
    if (r.kind === "ROLE") for (const k of NEWER_MODULES) if (!(k in clean) && DEFAULT_ROLE_TEMPLATES[r.key]?.[k]) g[k] = DEFAULT_ROLE_TEMPLATES[r.key][k];
    map.set(`${r.kind}|${r.key}`, g);
  }
  tplCache = { at: Date.now(), map };
  return map;
}

export async function loadUserAccess(userId: number | undefined): Promise<{ grants: Record<string, Grant | "none">; packs: string[] }> {
  if (!userId) return { grants: {}, packs: [] };
  const hit = userCache.get(userId);
  if (hit && Date.now() - hit.at < TTL) return hit;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { areaAccess: true, accessPacks: true } });
  const entry = { at: Date.now(), grants: cleanGrantMap(u?.areaAccess), packs: (u?.accessPacks ?? []).filter((k) => PACK_KEYS.includes(k)) };
  userCache.set(userId, entry);
  return entry;
}

export async function loadGrants(userId: number | undefined): Promise<Record<string, Grant | "none">> {
  return (await loadUserAccess(userId)).grants;
}

const rank = (l: Level) => (l === "edit" ? 2 : 1);
function mergeInto(base: Grants, add: Grants | undefined) {
  if (!add) return;
  for (const [k, g] of Object.entries(add)) {
    const cur = base[k];
    if (!cur) { base[k] = { ...g }; continue; }
    base[k] = { level: rank(g.level) > rank(cur.level) ? g.level : cur.level, scope: cur.scope === "ALL" || g.scope === "ALL" ? "ALL" : "BELOW" };
  }
}

export interface Person { id?: number; role?: string; department_id?: string | null; employee_id?: string | null; is_ceo?: boolean }

const roleTemplateKey = (role: string | undefined): string => {
  if (role === "EMPLOYEE" || role === "JUNIOR") return "JUNIOR";
  if (role === "DIRECTOR") return "MANAGEMENT";
  return role ?? "JUNIOR";
};

export interface Resolved { grants: Grants; sources: Record<string, string> }

/** Everything this person may do, per module, with where each piece came from. */
export async function resolvePerson(p: Person): Promise<Resolved> {
  const tpl = await templates();
  const base: Grants = {};
  const sources: Record<string, string> = {};
  const note = (add: Grants | undefined, label: string) => { for (const k of Object.keys(add ?? {})) sources[k] = sources[k] ? `${sources[k]}, ${label}` : label; };

  const roleKey = roleTemplateKey(p.role);
  mergeInto(base, tpl.get(`ROLE|${roleKey}`)); note(tpl.get(`ROLE|${roleKey}`), `role ${roleKey}`);
  if (p.is_ceo) { mergeInto(base, tpl.get("ROLE|MANAGEMENT")); note(tpl.get("ROLE|MANAGEMENT"), "role MANAGEMENT"); }
  // Packs the person holds on top of their role (HR, Finance, Admin). A Director also holds the Admin pack.
  const own = await loadUserAccess(p.id);
  const packs = [...new Set([...own.packs, ...(p.role === "DIRECTOR" ? ["ADMIN"] : [])])];
  for (const pk of packs) { if (pk === roleKey) continue; mergeInto(base, tpl.get(`ROLE|${pk}`)); note(tpl.get(`ROLE|${pk}`), `${pk} pack`); }
  if (p.employee_id) {
    const emp = await prisma.employee.findUnique({ where: { EMPNO: p.employee_id }, select: { department: true } });
    const dt = emp?.department ? tpl.get(`DEPARTMENT|${emp.department}`) : undefined;
    mergeInto(base, dt); note(dt, `department ${emp?.department}`);
  }

  // Whoever works in the training department runs Training; their own settings below can still take it away.
  if (p.employee_id) {
    const e = await prisma.employee.findUnique({ where: { EMPNO: p.employee_id }, select: { department: true, departments: true } });
    if (e && [e.department, ...e.departments].some((d) => /training/i.test(d ?? ""))) { base.training = { level: "edit", scope: "ALL" }; sources.training = "training department"; }
  }

  const mine = own.grants;
  for (const [k, v] of Object.entries(mine)) {
    if (v === "none") { delete base[k]; sources[k] = "taken away for this person"; }
    else { base[k] = v; sources[k] = "given to this person"; }
  }

  // Identities that always hold something: finance holds payroll and the final settlement; the person who configures
  // access holds Access & Roles (so access can never be locked away from them).
  const empno = p.employee_id ?? "";
  if (empno) {
    const finance = (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006";
    if (empno === finance) for (const k of ["payroll", "exit_settlement", "salary_decisions"]) { base[k] = { level: "edit", scope: "ALL" }; sources[k] = "finance"; }
    const configurer = (await PolicyConfigService.get<string>("access.configurer_empno")) || "EMP006";
    if (empno === configurer) { base.access_roles = { level: "edit", scope: "ALL" }; sources.access_roles = "access administrator"; }
  }
  // The super admin and normal admins (Admin pack) change access and company setup; anyone else who holds these pages may look.
  const rulesOwner = (await PolicyConfigService.get<string>("access.configurer_empno")) || "EMP006";
  if (empno !== rulesOwner && !packs.includes("ADMIN") && p.role !== "ADMIN") {
    for (const k of ["access_roles", "company_settings"]) {
      if (base[k]?.level === "edit") { base[k] = { ...base[k], level: "view" }; sources[k] = "view only: one person changes the setup"; }
    }
  } else if (base.company_settings) base.company_settings = { level: "edit", scope: "ALL" };

  // Who may open the screens that are not yet released to employees (utils/preview.ts).
  const dept = empno ? await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { department: true, departments: true } }) : null;
  if (!preview.hrOnly || empno === rulesOwner || ["HR", "ADMIN"].includes(String(p.role)) || packs.includes("HR") || packs.includes("ADMIN")
    || [dept?.department, ...(dept?.departments ?? [])].some((d) => /\bhr\b/i.test(d ?? ""))) base.hr_preview = { level: "edit", scope: "ALL" };
  // A department head (someone with people reporting to them) rates those people's skills.
  if (empno && (await prisma.employee.count({ where: { reportingManagerId: empno, deletedAt: null } }))) base.team_skills = { level: "edit", scope: "BELOW" };
  return { grants: base, sources };
}

const reqPerson = (req: HrmsRequest): Person => ({
  id: req.user?.id, role: req.user?.role as string, department_id: req.user?.department_id ?? null,
  employee_id: req.user?.employee_id ?? req.user?.empno ?? null, is_ceo: (req.user as { is_ceo?: boolean } | undefined)?.is_ceo,
});

/** Resolved once per request. */
export async function grantsFor(req: HrmsRequest): Promise<Grants> {
  const r = req as HrmsRequest & { _grants?: Grants };
  if (!r._grants) r._grants = (await resolvePerson(reqPerson(req))).grants;
  return r._grants;
}

/** What this request's user may do in a module. Null = nothing. */
export async function areaLevelFor(req: HrmsRequest, area: string): Promise<Level | null> {
  return (await grantsFor(req))[area]?.level ?? null;
}

/** Salary and payroll belong to finance (and whoever has been given the module). */
export async function payrollLevelFor(req: HrmsRequest): Promise<Level | null> {
  return areaLevelFor(req, "payroll");
}

/**
 * The people who hold a module (view, or edit), as the users and employee numbers that notifications need. Only people with an
 * employee record who have not left are returned: a shared login with no employee record cannot receive a notification.
 * "edit" means edit for everyone; a head who edits only for the people below them is not included.
 * Use this instead of "everyone in the HR department" so a notification goes to whoever the access settings say handles it.
 */
// One page can ask this several times over, and it reads every login: keep the answer as long as the other access caches.
const holders = new Map<string, { at: number; list: Promise<{ employee_id: string }[]> }>();
export function usersHolding(area: string, level: Level = "edit"): Promise<{ employee_id: string }[]> {
  const key = `${area}|${level}`;
  const hit = holders.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.list;
  const list = findHolders(area, level);
  holders.set(key, { at: Date.now(), list });
  list.catch(() => holders.delete(key));
  return list;
}
async function findHolders(area: string, level: Level): Promise<{ employee_id: string }[]> {
  const users = await prisma.user.findMany({ where: { employee_id: { not: "" } }, select: { id: true, role: true, department_id: true, employee_id: true, is_ceo: true } });
  const records = await prisma.employee.findMany({ where: { EMPNO: { in: users.map((u) => u.employee_id) } }, select: { EMPNO: true, deletedAt: true, status: true } });
  const live = new Set(records.filter((e) => !e.deletedAt && e.status !== "EXITED").map((e) => e.EMPNO));
  // Management logins often have no employee record at all; they are still people who receive notifications.
  const known = new Set(records.map((e) => e.EMPNO));
  for (const u of users) if (!known.has(u.employee_id) && ["DIRECTOR", "MANAGEMENT", "SENIOR_MANAGER"].includes(String(u.role))) live.add(u.employee_id);
  const out = new Map<string, { employee_id: string }>();
  for (const u of users) {
    if (!live.has(u.employee_id) || out.has(u.employee_id)) continue;
    const g = (await resolvePerson({ id: u.id, role: u.role, department_id: u.department_id, employee_id: u.employee_id, is_ceo: u.is_ceo })).grants[area];
    // "edit" here means the people who act for everyone (HR), not a department head who may only act for the people below them.
    if (g && (level === "view" || (g.level === "edit" && g.scope === "ALL"))) out.set(u.employee_id, { employee_id: u.employee_id });
  }
  return [...out.values()];
}

// ── "below me" ───────────────────────────────────────────────────────────────
/** Everyone below this person: their reporting line (all levels) and, for a head, their department. */
export async function subordinatesOf(empno: string): Promise<Set<string>> {
  const hit = subCache.get(empno);
  if (hit && Date.now() - hit.at < 30_000) return hit.set;
  const emps = await prisma.employee.findMany({ where: { deletedAt: null }, select: { EMPNO: true, reportingManagerId: true, department: true } });
  const kids = new Map<string, string[]>();
  for (const e of emps) if (e.reportingManagerId) kids.set(e.reportingManagerId, [...(kids.get(e.reportingManagerId) ?? []), e.EMPNO]);
  const out = new Set<string>();
  const stack = [...(kids.get(empno) ?? [])];
  while (stack.length) { const x = stack.pop()!; if (out.has(x) || x === empno) continue; out.add(x); stack.push(...(kids.get(x) ?? [])); }
  const me = emps.find((e) => e.EMPNO === empno);
  const user = await prisma.user.findFirst({ where: { employee_id: empno }, select: { role: true } });
  if (me?.department && user && ["TEAM_LEADER", "SENIOR_MANAGER"].includes(String(user.role))) {
    for (const e of emps) if (e.department && e.department.toLowerCase() === me.department.toLowerCase() && e.EMPNO !== empno) out.add(e.EMPNO);
  }
  subCache.set(empno, { at: Date.now(), set: out });
  return out;
}

/** The employee numbers a request is aimed at, wherever they appear. */
export function targetsOf(req: HrmsRequest): string[] {
  const out = new Set<string>();
  const add = (v: unknown) => { if (typeof v === "string" && v.trim()) out.add(v.trim()); };
  const p = req.params as Record<string, string> | undefined;
  add(p?.empNo); add(p?.employeeId);
  const b = (req.body ?? {}) as Record<string, unknown>;
  add(b.employeeId); add(b.empNo); add(b.empno);
  for (const k of ["employeeIds", "empNos"]) if (Array.isArray(b[k])) for (const v of b[k] as unknown[]) add(v);
  return [...out];
}

/** Route guard: GET needs view, any change needs edit. With scope BELOW a change aimed at someone not below the caller is refused. */
export const requireArea = (area: string, opts: { needAll?: boolean } = {}) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
  if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const g = (await grantsFor(req))[area];
    const read = req.method === "GET" || req.method === "HEAD";
    if (g && opts.needAll && g.scope !== "ALL") return res.status(403).json({ success: false, message: "This needs access for everyone, not only the people below you." });
    if (!g || (!read && g.level !== "edit")) {
      return res.status(403).json({ success: false, message: g ? "You can view this area but not change it." : "You do not have access to this area." });
    }
    if (!read && g.scope === "BELOW") {
      const targets = targetsOf(req);
      if (targets.length) {
        const me = req.user.employee_id ?? req.user.empno ?? "";
        const below = await subordinatesOf(me);
        const outside = targets.filter((t) => t !== me && !below.has(t));
        if (outside.length) return res.status(403).json({ success: false, message: "You can only make changes for the people who report to you." });
      }
    }
    // Inside this route's handlers the person is treated as the HR of this one area.
    (req as { moduleElevated?: boolean }).moduleElevated = true;
    next();
  } catch (e) { next(e); }
};

/** True when the person's own settings take this module away, whatever their role would give. */
export async function takenAway(req: HrmsRequest, area: string): Promise<boolean> {
  return (await loadGrants(req.user?.id))[area] === "none";
}

/**
 * A page about one person (their attendance, their leave). Open to that person; to whoever holds the module, for everyone
 * or for the people below them (a change needs edit); and, with `manager`, to their reporting manager. Access & Roles
 * decides this, not the role's name, and a module taken away from someone stays taken away.
 */
export const selfOrArea = (area: string, param: string, opts: { manager?: boolean; elseIf?: (req: HrmsRequest, target: string) => boolean } = {}) =>
  async (req: HrmsRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
    try {
      const target = String(req.params[param] ?? "");
      const me = req.user.employee_id ?? req.user.empno ?? "";
      if (me && target === me) return next();
      const g = (await grantsFor(req))[area];
      const read = req.method === "GET" || req.method === "HEAD";
      if (g && (read || g.level === "edit") && (g.scope === "ALL" || (await subordinatesOf(me)).has(target))) {
        (req as { moduleElevated?: boolean }).moduleElevated = true;
        return next();
      }
      if (!(await takenAway(req, area))) {
        if (opts.manager && req.directReportEmpnos?.has(target)) return next();
        if (opts.elseIf?.(req, target)) return next();
      }
      return res.status(403).json({ success: false, message: "You do not have access to this person's records." });
    } catch (e) { next(e); }
  };

/** For a screen two modules share: whichever of them the person holds decides. */
export const requireAnyArea = (...areas: string[]) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
  if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const grants = await grantsFor(req);
    const read = req.method === "GET" || req.method === "HEAD";
    const area = areas.find((a) => grants[a] && (read || grants[a].level === "edit")) ?? areas.find((a) => grants[a]) ?? areas[0];
    return requireArea(area)(req, res, next);
  } catch (e) { next(e); }
};

/** A person's own record, or someone who holds the payroll module (finance, senior management). HR alone does not. */
export const ownerOrPayroll = (param: string) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
  if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const own = req.user.employee_id ?? req.user.empno ?? "";
    if (own && String(req.params[param]) === own) return next();
    if (await payrollLevelFor(req)) return next();
    return res.status(403).json({ success: false, message: "Salary and payslips are visible to the person themselves and to finance only." });
  } catch (e) { next(e); }
};

/** The modules a user holds with their level and scope, as shown in the app (menu and screens). */
export async function effectiveAreas(req: HrmsRequest): Promise<AreaGrants> {
  const g = await grantsFor(req);
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.level]));
}
export async function effectiveModules(req: HrmsRequest): Promise<Grants> { return grantsFor(req); }

void hrWho;
