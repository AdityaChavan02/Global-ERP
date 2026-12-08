import prisma from "../prisma/client";

/**
 * A person can work in several departments. `Employee.department` is the main one (always the first of
 * `Employee.departments`); older rows may still have an empty list, so every read treats the two together.
 */

/** Prisma clause: the person is in this department, as the main one or as one of several. */
export function inDepartment(name: string) {
    return { OR: [{ department: { equals: name, mode: "insensitive" as const } }, { departments: { has: name } }] };
}

/** Prisma clause: the person is in any of these departments. */
export function inAnyDepartment(names: string[]) {
    return { OR: names.flatMap((n) => inDepartment(n).OR) };
}

/** All departments of a record, main one first, no duplicates. */
export function departmentsOf(e: { department?: string | null; departments?: string[] | null }): string[] {
    const out: string[] = [];
    for (const d of [e.department, ...(e.departments ?? [])]) {
        const t = String(d ?? "").trim();
        if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    }
    return out;
}

/** Clean a list sent by the form. */
export function cleanDepartments(v: unknown): string[] {
    return departmentsOf({ departments: Array.isArray(v) ? v.map(String) : [] });
}

type Level = "JUNIOR" | "MANAGER" | "SENIOR";
const plain = (s?: string | null) => String(s ?? "").toLowerCase().replace(/[^a-z]/g, "");
function levelFrom(grade?: string | null, role?: string | null): Level {
    const g = String(grade ?? "").trim().toUpperCase();
    if (g === "SENIOR" || g === "SENIOR MANAGEMENT" || role === "SENIOR_MANAGER" || role === "MANAGEMENT" || role === "DIRECTOR") return "SENIOR";
    if (g === "MANAGER" || role === "TEAM_LEADER") return "MANAGER";
    return "JUNIOR";
}

/**
 * Who this person should report to by default: the head of their department (a manager), or for a manager the senior
 * management of that department. Null when nobody clearly fits (HR then chooses). Never a person who reports up to them.
 */
export async function suggestManagerFor(empNo: string | null, departments: string[], grade: string | null | undefined): Promise<{ empNo: string; name: string } | null> {
    const depts = departmentsOf({ departments });
    if (!depts.length) return null;
    const myRole = empNo ? (await prisma.user.findFirst({ where: { employee_id: empNo }, select: { role: true } }))?.role : null;
    const mine = levelFrom(grade, myRole ? String(myRole) : null);
    if (mine === "SENIOR") return null;
    const people = await prisma.employee.findMany({
        where: { deletedAt: null, status: "ACTIVE", ...(empNo ? { NOT: { EMPNO: empNo } } : {}), ...inAnyDepartment(depts) },
        select: { EMPNO: true, name: true, grade: true, designation: true, reportingManagerId: true, department: true, departments: true },
    });
    if (!people.length) return null;
    const users = await prisma.user.findMany({ where: { employee_id: { in: people.map((p) => p.EMPNO) } }, select: { employee_id: true, role: true } });
    const roleOf = new Map(users.map((u) => [u.employee_id, String(u.role)]));
    const withLevel = people.map((p) => ({ ...p, level: levelFrom(p.grade, roleOf.get(p.EMPNO)) }));
    // Someone who already reports (however far down) to this person cannot become their manager.
    const byId = new Map(people.map((p) => [p.EMPNO, p.reportingManagerId]));
    const reportsUpTo = (id: string) => { const seen = new Set<string>(); for (let at = byId.get(id); at && !seen.has(at); at = byId.get(at)) { if (at === empNo) return true; seen.add(at); } return false; };
    const pool = withLevel.filter((p) => (mine === "JUNIOR" ? p.level !== "JUNIOR" : p.level === "SENIOR") && !reportsUpTo(p.EMPNO));
    const only = <T,>(l: T[]) => (l.length === 1 ? l[0] : null);
    const headish = (p: { designation: string | null }) => /^(head|manager)/.test(plain(p.designation)) || plain(p.designation).includes("head");
    // The person's main department decides first, then any other they belong to.
    for (const d of depts) {
        const list = pool.filter((p) => departmentsOf(p).some((x) => x.toLowerCase() === d.toLowerCase()));
        const pick = only(list) ?? only(list.filter(headish)) ?? only(list.filter((p) => p.level === "MANAGER"));
        if (pick) return { empNo: pick.EMPNO, name: pick.name };
    }
    return null;
}

const TITLE_SMALL = new Set(["and", "of", "the", "for", "in", "at", "to", "de", "da", "van", "von"]);
/**
 * Text typed in capitals ("RAJESH KUMAR", "MACHINE SHOP") is turned into capitalised words ("Rajesh Kumar").
 * Anything not wholly in capitals is left exactly as typed, so "McDonald" and "Ravi S. Patil" are never touched.
 * Short all-capital words that are initials ("A.", "PVT") stay as they are only when they have dots.
 */
export function fromCaps(v: string): string {
    const s = v.trim();
    if (!s || s !== s.toUpperCase() || s === s.toLowerCase()) return v;
    if (s.replace(/[^A-Za-z]/g, "").length < 3) return v;
    return s.toLowerCase().replace(/(^|[\s\-/(.'])([a-z])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
        .replace(/\b(And|Of|The|For|In|At|To)\b/g, (w, _x, off) => (off > 0 && TITLE_SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w));
}

/** Roles whose holders are junior staff: they see nothing about senior management. */
export const JUNIOR_ROLES = ["JUNIOR", "EMPLOYEE"];

/**
 * A filter that leaves out senior management (Level "Senior Management", the Management department, or a senior login).
 * Used wherever a junior is shown a list of people.
 */
export async function withoutSeniorManagement(): Promise<{ AND: object[] }> {
    const seniors = await prisma.user.findMany({ where: { role: { in: ["MANAGEMENT", "SENIOR_MANAGER", "DIRECTOR"] as never } }, select: { employee_id: true } });
    return {
        AND: [
            { OR: [{ grade: null }, { NOT: { grade: { contains: "senior", mode: "insensitive" } } }] },
            { OR: [{ department: null }, { NOT: { department: { equals: "Management", mode: "insensitive" } } }] },
            { NOT: { EMPNO: { in: seniors.map((s) => s.employee_id).filter(Boolean) as string[] } } },
        ],
    };
}
