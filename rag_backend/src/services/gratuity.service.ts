import crypto from "crypto";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";

/**
 * Gratuity list. A person joins the list automatically once their service passes the threshold:
 * company employees after 5 years, contractor employees after 1 year (both in Policy Configuration).
 * Years are rounded to the nearest whole year, a half year or less rounding down (5.4 -> 5, 5.5 -> 5, 5.7 -> 6).
 * Amount = last drawn gross salary x rounded years x days per year / (30 - weekly offs); the days per year is 15 (the statutory figure).
 */
export const roundYears = (y: number): number => { const w = Math.floor(y); return y - w > 0.5 ? w + 1 : w; };
const YEAR_MS = 365.25 * 24 * 3600_000;

export interface GratuityRow {
    empNo: string; name: string; department: string | null; group: "COMPANY" | "CONTRACTOR"; contractorName: string | null;
    joinedOn: string; years: number; currentBasic: number; ctcAnnual: number; amount: number;
    /** CURRENT: on gratuity now. UPCOMING: reaches the threshold within 2 years. LATER: more than 2 years away. */
    stage: "CURRENT" | "UPCOMING" | "LATER";
}

export async function gratuityRules() {
    const [c, k, d, off] = await Promise.all(["gratuity.company_min_years", "gratuity.contractor_min_years", "gratuity.days_per_year", "gratuity.weekly_offs_per_month"].map((x) => PolicyConfigService.get<number>(x)));
    const n = (v: unknown, dflt: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : dflt);
    return { companyMin: n(c, 5), contractorMin: n(k, 1), daysPerYear: n(d, 15), weeklyOffs: Number.isFinite(Number(off)) ? Number(off) : 4 };
}

export const amount = (monthlyGross: number, years: number, r: { daysPerYear: number; weeklyOffs: number }) =>
    Math.round((monthlyGross * roundYears(years) * r.daysPerYear) / Math.max(1, 30 - r.weeklyOffs));

/** People shown as on gratuity for trying the screen and forms: counted as having served at least the minimum. */
export async function testEmpnos(): Promise<Set<string>> {
    const raw = await PolicyConfigService.get<string>("gratuity.test_empnos");
    return new Set(String(raw ?? "").split(",").map((x) => x.trim()).filter(Boolean));
}

export async function listGratuity(now = new Date()): Promise<{ rows: GratuityRow[]; rules: Awaited<ReturnType<typeof gratuityRules>> }> {
    const [rules, tests] = await Promise.all([gratuityRules(), testEmpnos()]);
    const emps = await prisma.employee.findMany({
        // Directors are not shown (their numbers start with DIR).
        where: { status: "ACTIVE", deletedAt: null, NOT: { EMPNO: { startsWith: "DIR" } }, OR: [{ dateOfJoining: { not: null } }, { EMPNO: { in: [...tests] } }] },
        select: { EMPNO: true, name: true, department: true, dateOfJoining: true, employmentType: true, contractorId: true },
    });
    const ids = emps.map((e) => e.EMPNO);
    const [structs, paid, contractors] = await Promise.all([
        prisma.salaryStructure.findMany({ where: { employeeId: { in: ids } }, select: { employeeId: true, grossAnnual: true, basicAnnual: true, ctcAnnual: true, effectiveFrom: true, effectiveTo: true }, orderBy: { effectiveFrom: "desc" } }),
        prisma.$queryRaw<{ employee_id: string; total: number }[]>`select employee_id, sum(amount)::float as total from hr_gratuity_payments group by employee_id`,
        prisma.contractor.findMany({ select: { id: true, name: true } }).catch(() => [] as { id: string; name: string }[]),
    ]);
    const cname = new Map(contractors.map((c) => [c.id, c.name]));
    const paidBy = new Map(paid.map((p) => [p.employee_id, p.total]));
    const current = (id: string) => structs.find((s) => s.employeeId === id && !s.effectiveTo) ?? structs.find((s) => s.employeeId === id);
    const rows: GratuityRow[] = [];
    for (const e of emps) {
        const contractor = !!e.contractorId || e.employmentType === "CONTRACTOR_LABOR";
        const min = contractor ? rules.contractorMin : rules.companyMin;
        const test = tests.has(e.EMPNO);
        const served = e.dateOfJoining ? (now.getTime() - e.dateOfJoining.getTime()) / YEAR_MS : 0;
        const years = test ? Math.max(served, min) : served;
        const stage: GratuityRow["stage"] = years >= min ? "CURRENT" : min - years <= 2 ? "UPCOMING" : "LATER";
        const st = current(e.EMPNO);
        // Whole rupees first, as on the claim form, so the table and the form agree.
        const gross = st ? Math.round(st.grossAnnual / 12) : 0;
        const p = paidBy.get(e.EMPNO) ?? 0;
        rows.push({
            empNo: e.EMPNO, name: test ? `${e.name} (test)` : e.name, department: e.department ?? null, group: contractor ? "CONTRACTOR" : "COMPANY",
            contractorName: e.contractorId ? cname.get(e.contractorId) ?? null : null,
            joinedOn: e.dateOfJoining?.toISOString().slice(0, 10) ?? "", stage,
            // Only people on gratuity are counted in whole years; the others show their actual service.
            years: stage === "CURRENT" ? roundYears(years) : Math.round(years * 10) / 10,
            currentBasic: st ? Math.round(st.basicAnnual / 12) : 0, ctcAnnual: st ? Math.round(st.ctcAnnual) : 0, amount: stage === "CURRENT" ? Math.max(0, amount(gross, years, rules) - p) : 0,
        });
    }
    rows.sort((a, b) => b.years - a.years);
    return { rows, rules };
}

export async function recordPayment(empNo: string, amountPaid: number, note: string | undefined, by: string | undefined) {
    await prisma.$executeRaw`insert into hr_gratuity_payments (id, employee_id, amount, note, created_by) values (${crypto.randomUUID()}, ${empNo}, ${amountPaid}, ${note ?? null}, ${by ?? null})`;
}
