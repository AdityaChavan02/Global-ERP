import { grantsFor } from "../utils/areaAccess";
import { Response, NextFunction } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";

/** The department skill matrix: who has which skill, at what level, against what the job needs. */

// The department skill lists from the company's HR workbook.
const STANDARD: Record<string, string[]> = {
    "Metal Testing Lab": ["Chemical Testing", "Mechanical Testing", "Metallography", "Hardness Testing", "Corrosion Testing", "Salt Spray Testing", "Equipment Handling", "Calibration", "Testing Report Preparation", "NABL Documentation"],
    "Laser Department": ["Laser Machine Operation", "TRUMPF Machine Handling", "CNC Programming", "2D / 3D Cutting", "Engineering Drawing Reading", "Material Knowledge", "Machine Setting", "Quality Inspection", "Preventive Maintenance", "Machine Safety"],
    "Machine Shop": ["VMC / HMC Operation", "CNC Turning", "CNC Programming", "4-Axis / 5-Axis Machining", "Tool Setting", "Drawing Reading", "Measurement Instruments", "Quality Inspection", "Machine Maintenance", "Safety Practices"],
    "Training Center": ["Technical Training Delivery", "CNC Practical Training", "Student Assessment", "Training Planning", "Batch Management", "Attendance Management", "Training Documentation", "Industry Coordination", "Placement Coordination", "Communication Skills"],
};
const SIX_MONTHS = 182 * 24 * 60 * 60 * 1000;

/** POST /api/training/skills/standard - adds whichever of the standard skills are not on the list yet. */
export const loadStandardSkills = async (req: HrmsRequest, res: Response) => {
    // A skill name can exist only once, so a second department's copy of it carries the department in brackets.
    const list = await prisma.hrSkill.findMany();
    const taken = new Set(list.map((s) => s.name.toLowerCase()));
    const missing: { name: string; category: string; createdBy: string | null }[] = [];
    for (const [category, names] of Object.entries(STANDARD)) {
        for (const plain of names) {
            const suffixed = `${plain} (${category})`;
            if (list.some((s) => s.category === category && [plain, suffixed].some((n) => n.toLowerCase() === s.name.toLowerCase()))) continue;
            const name = taken.has(plain.toLowerCase()) ? suffixed : plain;
            if (taken.has(name.toLowerCase())) continue;
            taken.add(name.toLowerCase());
            missing.push({ name, category, createdBy: req.user?.employee_id ?? null });
        }
    }
    if (missing.length) await prisma.hrSkill.createMany({ data: missing });
    return res.json({ success: true, added: missing.length });
};

/** GET /api/training/matrix?group=Machine%20Shop&department=Laser */
export const skillMatrix = async (req: HrmsRequest, res: Response) => {
    const team = (req as TeamRequest).skillTeam;
    const skillsAll = await prisma.hrSkill.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
    const groups = [...new Set(skillsAll.map((s) => s.category ?? "Other"))];
    const group = groups.includes(String(req.query.group)) ? String(req.query.group) : groups[0] ?? "";
    const skills = skillsAll.filter((s) => (s.category ?? "Other") === group);
    const ratings = await prisma.employeeSkill.findMany({ where: { skillId: { in: skills.map((s) => s.id) } } });
    const active = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, ...(team ? { EMPNO: { in: team } } : {}) }, select: { EMPNO: true, name: true, department: true, designation: true }, orderBy: { name: "asc" } });
    const departments = [...new Set(active.map((e) => e.department).filter(Boolean) as string[])].sort();
    const department = departments.includes(String(req.query.department)) ? String(req.query.department) : "";
    // With no department chosen, only the people already rated in this group, so the table stays readable.
    const rated = new Set(ratings.map((r) => r.employeeId));
    const people = active.filter((e) => (department ? e.department === department : !!team || rated.has(e.EMPNO))).map((e) => ({
        id: e.EMPNO, name: e.name?.trim() ?? e.EMPNO, department: e.department, designation: e.designation,
        ratings: Object.fromEntries(ratings.filter((r) => r.employeeId === e.EMPNO).map((r) => [r.skillId, { required: r.requiredLevel, current: r.currentLevel, reviewDue: Date.now() - r.updatedAt.getTime() > SIX_MONTHS }])),
    }));
    return res.json({ success: true, teamOnly: !!team, groups, group, departments, department, skills: skills.map((s) => ({ id: s.id, name: s.name })), people, employees: active.map((e) => ({ id: e.EMPNO, name: e.name?.trim() ?? e.EMPNO })) });
};

type TeamRequest = HrmsRequest & { skillTeam?: string[] };

/** Training staff (whole company), or a department head for the people who report to them. */
export const skillRater = async (req: HrmsRequest, res: Response, next: NextFunction) => {
    const me = req.user?.employee_id ?? req.user?.empno ?? "";
    const g = await grantsFor(req);
    if (g.hr_preview && g.training?.scope === "ALL" && (req.method === "GET" || g.training.level === "edit")) {
        (req as { moduleElevated?: boolean }).moduleElevated = true;
        return next();
    }
    const team = me ? (await prisma.employee.findMany({ where: { reportingManagerId: me, deletedAt: null }, select: { EMPNO: true } })).map((e) => e.EMPNO) : [];
    const target = String(req.params.empNo ?? req.body?.employeeId ?? "");
    if (!team.length || (target && !team.includes(target))) return res.status(403).json({ success: false, message: "You can rate only the people who report to you." });
    (req as TeamRequest).skillTeam = team;
    (req as { moduleElevated?: boolean }).moduleElevated = true;
    next();
};

/** GET /api/training/skill-history/:empNo/:skillId */
export const skillHistory = async (req: HrmsRequest, res: Response) => {
    const rows = await prisma.employeeSkillRating.findMany({ where: { employeeId: String(req.params.empNo), skillId: String(req.params.skillId) }, orderBy: { ratedAt: "desc" }, take: 50 });
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: rows.map((r) => r.ratedBy ?? "") } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name?.trim()]));
    return res.json({ success: true, history: rows.map((r) => ({ required: r.requiredLevel, current: r.currentLevel, at: r.ratedAt, by: names.get(r.ratedBy ?? "") ?? r.ratedBy })) });
};
