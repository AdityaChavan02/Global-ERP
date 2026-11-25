import { Response } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { NotificationService } from "../services/notification.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { titleCaseRole, roleTitleKey } from "../utils/titleCase";
import { normaliseHiring } from "../utils/hiringType";
import { normaliseBrief } from "../utils/roleBrief";
import { ROUND_KIND, TOTAL_ROUNDS } from "./recruitmentController";
import { usersHolding } from "../utils/areaAccess";

// Department head's hiring: a head opens a role for their own department, adds the job
// description, adds candidates and follows the interview progress. They see their own
// department only; HR sees every department in the HR recruitment screens.
// Runs on the shared client with the department as an explicit filter, the same trust
// model as the other requester-side recruitment routes.

const me = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const HEAD_ROLES: Role[] = [Role.TEAM_LEADER, Role.SENIOR_MANAGER];

async function headContext(req: AuthRequest): Promise<{ empno: string; department: string; name: string } | null> {
    const empno = me(req);
    if (!empno || !req.user?.id) return null;
    const [user, emp] = await Promise.all([
        prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true } }),
        prisma.employee.findUnique({ where: { EMPNO: empno }, select: { department: true, name: true, deletedAt: true } }),
    ]);
    if (!user || !emp || emp.deletedAt || !emp.department) return null;
    if (!HEAD_ROLES.includes(user.role)) return null;
    return { empno, department: emp.department, name: emp.name };
}

const notHead = (res: Response) =>
    res.status(403).json({ success: false, error: "Only a department head can use department hiring." });

const sameDept = (a: string | null | undefined, b: string) => (a ?? "").toLowerCase() === b.toLowerCase();

async function tellHr(title: string, body: string, roleId: string) {
    try {
        const hr = await usersHolding("recruitment", "edit");
        for (const id of [...new Set(hr.map((h) => h.employee_id).filter(Boolean) as string[])]) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "recruitment_hod_activity", title, body,
                relatedEntityType: "RecruitmentRole", relatedEntityId: roleId, dedupeKey: `hod_activity:${roleId}:${Date.now()}:${id}`,
            });
        }
    } catch { /* a missed notice never blocks the head */ }
}

/** GET /api/recruitment-requests/hod - my department's roles, candidates and interview progress. */
export const hodOverview = async (req: AuthRequest, res: Response) => {
    try {
        const ctx = await headContext(req);
        if (!ctx) return res.json({ success: true, isHead: false, department: null, roles: [], titles: [] });
        const roles = await prisma.recruitmentRole.findMany({
            where: { department: { equals: ctx.department, mode: "insensitive" } },
            orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
            include: {
                candidates: {
                    orderBy: { updatedAt: "desc" },
                    select: {
                        id: true, name: true, email: true, phone: true, stage: true, source: true, expectedCtc: true,
                        hiringType: true, applicationDecision: true, finalApprovalStatus: true, updatedAt: true,
                        rounds: { orderBy: { roundNumber: "asc" }, select: { roundNumber: true, kind: true, status: true, outcome: true, scheduledAt: true, interviewerName: true } },
                    },
                },
            },
        });
        const titles = await prisma.recruitmentRoleTitle.findMany({ orderBy: { title: "asc" }, select: { title: true } });
        return res.json({ success: true, isHead: true, department: ctx.department, roles, titles: titles.map((t) => t.title) });
    } catch (e: any) {
        console.error("[Hod hiring] overview error:", e);
        return res.status(500).json({ success: false, error: "Could not load your department's hiring." });
    }
};

/** POST /api/recruitment-requests/hod/roles */
export const hodCreateRole = async (req: AuthRequest, res: Response) => {
    try {
        const ctx = await headContext(req);
        if (!ctx) return notHead(res);
        const b = req.body ?? {};
        const title = titleCaseRole(String(b.title ?? ""));
        if (!title.trim()) return res.status(400).json({ success: false, error: "Choose or type the role title." });
        const jdFileUrl = String(b.jdFileUrl ?? "").trim() || null;
        const role = await prisma.recruitmentRole.create({
            data: {
                title,
                department: ctx.department,
                headcount: Number.isFinite(+b.headcount) && +b.headcount > 0 ? Math.floor(+b.headcount) : 1,
                status: "Open",
                targetStartDate: b.targetStartDate || null,
                notes: String(b.notes ?? "").trim() || null,
                createdBy: ctx.empno,
                jdRequestedFrom: ctx.empno,
                jdRequestedFromName: ctx.name,
                jdFileUrl,
                jdFileName: jdFileUrl ? String(b.jdFileName ?? "").trim() || null : null,
                jdSubmittedAt: jdFileUrl ? new Date() : null,
                ...normaliseHiring(b),
                ...normaliseBrief(b),
            },
        });
        await prisma.recruitmentRoleTitle.upsert({
            where: { organizationId_titleKey: { organizationId: DEFAULT_ORG_ID, titleKey: roleTitleKey(role.title) } },
            update: {},
            create: { title: role.title, titleKey: roleTitleKey(role.title), createdBy: ctx.empno },
        }).catch(() => undefined);
        await tellHr(
            `${ctx.name} opened a role: ${role.title}`,
            `${ctx.name} (${ctx.department}) opened the role ${role.title}${jdFileUrl ? " with a job description" : ""}. You can see it in Recruitment.`,
            role.id,
        );
        return res.status(201).json({ success: true, role });
    } catch (e: any) {
        console.error("[Hod hiring] create role error:", e);
        return res.status(500).json({ success: false, error: "Could not open the role." });
    }
};

/** POST /api/recruitment-requests/hod/roles/:id/jd  { fileUrl, fileName } */
export const hodSetJd = async (req: AuthRequest, res: Response) => {
    try {
        const ctx = await headContext(req);
        if (!ctx) return notHead(res);
        const fileUrl = String(req.body?.fileUrl ?? "").trim();
        if (!fileUrl) return res.status(400).json({ success: false, error: "Attach the job description file." });
        const role = await prisma.recruitmentRole.findUnique({ where: { id: String(req.params.id) } });
        if (!role || !sameDept(role.department, ctx.department)) return res.status(404).json({ success: false, error: "Role not found in your department." });
        const updated = await prisma.recruitmentRole.update({
            where: { id: role.id },
            data: { jdFileUrl: fileUrl, jdFileName: String(req.body?.fileName ?? "").trim() || null, jdSubmittedAt: new Date(), status: role.status === "JD Pending" ? "Open" : role.status },
        });
        return res.json({ success: true, role: updated });
    } catch {
        return res.status(500).json({ success: false, error: "Could not save the job description." });
    }
};

/** POST /api/recruitment-requests/hod/roles/:id/candidates  { name, email, phone?, source?, expectedCtc?, hiringType?, ... } */
export const hodAddCandidate = async (req: AuthRequest, res: Response) => {
    try {
        const ctx = await headContext(req);
        if (!ctx) return notHead(res);
        const role = await prisma.recruitmentRole.findUnique({ where: { id: String(req.params.id) } });
        if (!role || !sameDept(role.department, ctx.department)) return res.status(404).json({ success: false, error: "Role not found in your department." });
        if (role.status === "JD Pending") return res.status(409).json({ success: false, error: "Add the job description first, then add candidates." });
        const b = req.body ?? {};
        const name = String(b.name ?? "").trim();
        const email = String(b.email ?? "").trim();
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, error: "Enter the candidate's name and a valid email address." });
        const dup = await prisma.recruitmentCandidate.findFirst({ where: { roleId: role.id, email: { equals: email, mode: "insensitive" } }, select: { name: true } });
        if (dup) return res.status(409).json({ success: false, error: `${dup.name} is already added for this role.` });
        const candidate = await prisma.recruitmentCandidate.create({
            data: {
                name, email, phone: String(b.phone ?? "").trim() || null,
                roleId: role.id, positionTitle: role.title, department: role.department,
                source: String(b.source ?? "").trim() || null, expectedCtc: String(b.expectedCtc ?? "").trim() || null,
                createdBy: ctx.empno,
                ...normaliseHiring("hiringType" in b ? b : { hiringType: role.hiringType, contractMonths: role.contractMonths, probationMonths: role.probationMonths }),
                rounds: { create: Array.from({ length: TOTAL_ROUNDS }, (_, i) => ({ roundNumber: i + 1, kind: ROUND_KIND[i + 1], status: i === 0 ? "Pending" : "Locked" })) },
            },
        });
        await tellHr(
            `${ctx.name} added a candidate: ${name}`,
            `${ctx.name} (${ctx.department}) added ${name} for ${role.title}. HR can now send the application form and schedule interviews.`,
            role.id,
        );
        return res.status(201).json({ success: true, candidate });
    } catch (e: any) {
        console.error("[Hod hiring] add candidate error:", e);
        return res.status(500).json({ success: false, error: "Could not add the candidate." });
    }
};
