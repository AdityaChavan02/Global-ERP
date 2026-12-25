/**
 * Every feature is a module. Access is a level on a module: "view" (see it) or "edit" (see it and act in it), and, for
 * edit, a scope: ALL people, or only the people BELOW the person in the reporting line.
 *
 * Access comes from three places, most specific last:
 *   1. the role template (Junior, Manager, HR, Senior management...), set by whoever configures access
 *   2. the department template (everyone in a department)
 *   3. the person's own grants (including "none" to take a module away)
 */
export const MODULE_GROUPS = ["HR", "Hiring", "Pay & Leave", "People Services", "Separation", "Setup", "Other modules"] as const;
export type ModuleGroup = (typeof MODULE_GROUPS)[number];

export interface ModuleDef {
    key: string;
    label: string;
    group: ModuleGroup;
    description: string;
    /** Money or access control: no template grants it by default, only finance, the director or a grant to a person. */
    restricted?: boolean;
}

export const MODULES: ModuleDef[] = [
    { key: "dashboard", label: "HR Dashboard", group: "HR", description: "The HR overview: people, hiring, leave, training, attendance, with detail panels." },
    { key: "insights", label: "Management Insights", group: "HR", description: "Company-wide numbers for senior management." },
    { key: "hr_reports", label: "HR Reports", group: "HR", description: "Vacancy, training effectiveness, letter register." },
    { key: "employees", label: "Employee Master", group: "HR", description: "Employee records. View and change for everyone gives the full Employee Master, with private details. Salary figures are never part of this module." },
    { key: "attendance", label: "Attendance", group: "HR", description: "Attendance of people, regularisation, compliance." },
    { key: "mgmt_tasks", label: "Tasks", group: "HR", description: "Decisions and reviews for management: tasks, who they are pending with, notes and reminders. Managers, senior management and admins only for now; give it to others person by person." },
    { key: "late_stay", label: "Late-Stay Approvals", group: "HR", description: "Decide late-stay grace requests." },
    { key: "performance", label: "Performance Reviews", group: "HR", description: "Rate and decide annual reviews." },
    { key: "training", label: "Training", group: "Hiring", description: "Plan trainings, assign people, certificates, gaps." },
    { key: "induction", label: "Induction", group: "Hiring", description: "New-joiner checklists." },
    { key: "records", label: "Uniform, Shoes, ID Cards", group: "Hiring", description: "Issue and track uniforms, shoes, ID cards, daily compliance." },
    { key: "manpower", label: "Manpower Requisition", group: "Hiring", description: "Raise and approve requests for new people." },
    { key: "recruitment", label: "Recruitment", group: "Hiring", description: "Roles, candidates, interviews, offers." },
    { key: "onboarding", label: "Onboarding", group: "Hiring", description: "Joining forms and documents." },
    { key: "salary_decisions", label: "Salary Decisions", group: "Hiring", description: "Quotes, approvals and confirmation of salaries.", restricted: true },
    { key: "payroll", label: "Salary & Payroll", group: "Pay & Leave", description: "Payslips, advances, bonus, CTC and salary structures.", restricted: true },
    { key: "leave", label: "Leave Management", group: "Pay & Leave", description: "Everyone's leave, balances, applying on behalf." },
    { key: "documents", label: "Document Center", group: "People Services", description: "Employee documents and letters." },
    { key: "assets", label: "Assets", group: "People Services", description: "Company assets: see the register and its costs; with edit, add, give out, change and maintain them." },
    { key: "grievance", label: "Issue Management", group: "People Services", description: "Issues raised by employees." },
    { key: "policies", label: "Company Policies & Configuration", group: "People Services", description: "Company policies and Policy Configuration." },
    { key: "separation", label: "Exit: overview, checklist, interview, handover", group: "Separation", description: "The exit case and its forms." },
    { key: "exit_nodues", label: "Exit: No Dues Clearance", group: "Separation", description: "Clearance by department and finance." },
    { key: "exit_settlement", label: "Exit: Full & Final Settlement", group: "Separation", description: "Final settlement amounts.", restricted: true },
    { key: "contractors", label: "Contractors", group: "Setup", description: "Contractors and their workers." },
    { key: "company_settings", label: "Company Settings", group: "Setup", description: "Company details, shift, week off." },
    { key: "access_roles", label: "Access & Roles", group: "Setup", description: "Who sees and does what.", restricted: true },
    { key: "work_modules", label: "Work modules (PMG, procurement, export, design, mechanical)", group: "Other modules", description: "The business modules outside HR: PMG projects and deliverables, procurement and vendors, export, design, mechanical, delivery head. Given person by person.", restricted: true },
    { key: "finance_modules", label: "Finance modules (billing, collections, travel claims)", group: "Other modules", description: "Project billing, collections, travel claims and analytics. Given person by person.", restricted: true },
    { key: "erp_modules", label: "ERP (Tally connection)", group: "Other modules", description: "The ERP space: the Tally connection, its mirror and write-backs. Given person by person.", restricted: true },
    { key: "erp_master", label: "ERP master data (items, parties, units, numbering)", group: "Other modules", description: "The ERP space: items, customers and suppliers, units and document numbering. Given person by person.", restricted: true },
    { key: "audit_log", label: "Audit Log (everyone)", group: "Setup", description: "Read the company audit log. Without it a person sees only what they did and what concerns them or their team.", restricted: true },
];

export const MODULE_KEYS = MODULES.map((m) => m.key);
export const moduleDef = (key: string) => MODULES.find((m) => m.key === key);

export type Level = "view" | "edit";
export type Scope = "ALL" | "BELOW";
export interface Grant { level: Level; scope: Scope }
export type Grants = Record<string, Grant>;

/** Roles a template can be set for. */
export const TEMPLATE_ROLES = [
    { key: "JUNIOR", label: "Junior / Intern" },
    { key: "TEAM_LEADER", label: "Manager (department head)" },
    { key: "SENIOR_MANAGER", label: "Senior manager" },
    { key: "MANAGEMENT", label: "Senior management / Director" },
    { key: "HR", label: "HR pack" },
    { key: "FINANCE", label: "Finance & compliance pack" },
    { key: "ADMIN", label: "Admin pack" },
] as const;

const all = (level: Level, scope: Scope = "ALL", except: string[] = []): Grants =>
    Object.fromEntries(MODULE_KEYS.filter((k) => !except.includes(k)).map((k) => [k, { level, scope }]));

/** What each role gets when nothing has been configured. Mirrors how the product behaved before access became configurable. */
export const DEFAULT_ROLE_TEMPLATES: Record<string, Grants> = {
    // Everyone can open Tasks to see what has been tagged to them; they cannot add or assign tasks.
    JUNIOR: { mgmt_tasks: { level: "view", scope: "BELOW" } },
    TEAM_LEADER: {
        employees: { level: "view", scope: "ALL" },
        attendance: { level: "view", scope: "BELOW" },
        // A head sees their own people's leave; approving is their stage in the approval chain.
        leave: { level: "view", scope: "BELOW" },
        induction: { level: "edit", scope: "BELOW" },
        records: { level: "edit", scope: "BELOW" },
        performance: { level: "edit", scope: "BELOW" },
        mgmt_tasks: { level: "edit", scope: "BELOW" },
        manpower: { level: "edit", scope: "BELOW" },
        // Assets is given person by person (Access & Roles), not to every head.
    },
    // Senior management reads everything; Management Insights is theirs to act in (remind people, deal with open issues).
    SENIOR_MANAGER: { ...all("view", "ALL", ["access_roles", "work_modules", "finance_modules", "erp_modules", "erp_master"]), insights: { level: "edit", scope: "ALL" }, mgmt_tasks: { level: "edit", scope: "ALL" } },
    MANAGEMENT: { ...all("view", "ALL", ["work_modules", "finance_modules", "erp_modules", "erp_master"]), insights: { level: "edit", scope: "ALL" }, mgmt_tasks: { level: "edit", scope: "ALL" } },
    // ── Packs: a person holds one or several on top of their role ──
    // HR: running the people side. No money (payroll, final settlement), no access control, no company settings, and
    // never Management Insights, which belongs to senior management.
    HR: { ...all("edit", "ALL", ["payroll", "exit_settlement", "access_roles", "insights", "company_settings", "audit_log", "assets", "work_modules", "finance_modules", "erp_modules", "erp_master"]), mgmt_tasks: { level: "edit", scope: "BELOW" } },
    // Finance and compliance: the money, and the signing-off of dues.
    FINANCE: {
        payroll: { level: "edit", scope: "ALL" },
        exit_settlement: { level: "edit", scope: "ALL" },
        salary_decisions: { level: "edit", scope: "ALL" },
        exit_nodues: { level: "edit", scope: "ALL" },
        assets: { level: "edit", scope: "ALL" },
    },
    // Admin: the company's setup and who may do what.
    ADMIN: {
        company_settings: { level: "edit", scope: "ALL" },
        access_roles: { level: "edit", scope: "ALL" },
        audit_log: { level: "view", scope: "ALL" },
        policies: { level: "edit", scope: "ALL" },
        contractors: { level: "edit", scope: "ALL" },
        mgmt_tasks: { level: "edit", scope: "ALL" },
    },
};

/** The packs a person can hold in addition to their role (each is a template above that can be edited by the administrator). */
export const PACKS = [
    { key: "HR", label: "HR", description: "People operations: employees, attendance, leave, recruitment, training, documents, exit. No money." },
    { key: "FINANCE", label: "Finance & compliance", description: "Salary and payroll, final settlement, salary decisions, no-dues sign-off." },
    { key: "ADMIN", label: "Admin", description: "Company settings, policies, contractors, and Access & Roles." },
] as const;
export const PACK_KEYS: string[] = PACKS.map((p) => p.key);

export function cleanGrantValue(v: unknown): Grant | "none" | null {
    if (v === "none") return "none";
    if (v === "view" || v === "edit") return { level: v, scope: "ALL" }; // the older format: a level, everyone
    if (v && typeof v === "object") {
        const o = v as { level?: unknown; scope?: unknown };
        if (o.level === "none") return "none";
        if (o.level === "view" || o.level === "edit") return { level: o.level, scope: o.scope === "BELOW" ? "BELOW" : "ALL" };
    }
    return null;
}

/** Keeps only known modules and well-formed values. "none" survives, because it means "take this away". */
export function cleanGrantMap(raw: unknown): Record<string, Grant | "none"> {
    const out: Record<string, Grant | "none"> = {};
    if (raw && typeof raw === "object") {
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
            if (!MODULE_KEYS.includes(k)) continue;
            const g = cleanGrantValue(v);
            if (g) out[k] = g;
        }
    }
    return out;
}
