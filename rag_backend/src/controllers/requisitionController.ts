import { Response } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { getAccessTier } from "../middleware/accessScope";
import { NotificationService } from "../services/notification.service";
import { nextLetterNo, LETTER_SERIES } from "../services/letterNumber.service";
import { normaliseHiring } from "../utils/hiringType";
import { normaliseBrief } from "../utils/roleBrief";
import { titleCaseRole } from "../utils/titleCase";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { usersHolding } from "../utils/areaAccess";

/**
 * Manpower requisition.
 *   Department head raises it  ->  HR approves or rejects  ->  approved: a recruitment role opens by itself.
 * The director and senior management only view. Heads see their own department's requisitions, HR sees all.
 */

const me = (req: HrmsRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const REASONS = ["NEW_POSITION", "REPLACEMENT", "EXPANSION", "PROJECT", "OTHER"];
const HEAD_ROLES: Role[] = [Role.TEAM_LEADER, Role.SENIOR_MANAGER];
const text = (v: unknown, max = 2000) => { const t = String(v ?? "").trim().slice(0, max); return t || null; };
const int = (v: unknown) => { const n = Math.round(Number(String(v ?? "").replace(/[^\d.]/g, ""))); return Number.isFinite(n) && n > 0 ? n : null; };

type Who = { kind: "HR" | "SENIOR" | "HEAD" | "NONE"; empno: string; department: string | null; name: string };
async function whoAmI(req: HrmsRequest): Promise<Who> {
    const empno = me(req);
    const emp = empno ? await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { department: true, name: true } }) : null;
    const base = { empno, department: emp?.department ?? null, name: emp?.name?.trim() ?? empno };
    if (isHrDepartmentUser(req)) return { kind: "HR", ...base };
    if (getAccessTier(req) === "SENIOR") return { kind: "SENIOR", ...base };
    const u = req.user?.id ? await prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true } }) : null;
    if (u && HEAD_ROLES.includes(u.role) && base.department) return { kind: "HEAD", ...base };
    return { kind: "NONE", ...base };
}

const withNames = async (rows: any[]) => {
    const ids = [...new Set(rows.flatMap((r) => [r.raisedBy, r.decidedBy]).filter(Boolean))] as string[];
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: ids } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name.trim()]));
    return rows.map((r) => ({ ...r, raisedByName: names.get(r.raisedBy) ?? r.raisedBy, decidedByName: r.decidedBy ? names.get(r.decidedBy) ?? r.decidedBy : null }));
};

/** GET /api/requisitions  - heads: own department; HR and senior management: everyone. */
export const listRequisitions = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (who.kind === "NONE") return res.status(403).json({ success: false, message: "Only department heads, HR and senior management can use manpower requisitions." });
    const where: Record<string, unknown> = who.kind === "HEAD" ? { department: { equals: who.department, mode: "insensitive" } } : {};
    const status = String(req.query.status ?? "");
    if (status) where.status = status;
    const rows = await prisma.manpowerRequisition.findMany({ where, orderBy: { raisedAt: "desc" }, take: 500 });
    const all = await prisma.manpowerRequisition.groupBy({ by: ["status"], _count: true, where: who.kind === "HEAD" ? { department: { equals: who.department!, mode: "insensitive" } } : {} });
    return res.json({ success: true, who: who.kind, department: who.department, data: await withNames(rows), counts: Object.fromEntries(all.map((g) => [g.status, g._count])) });
};

/** POST /api/requisitions - a department head raises a requisition for their own department. */
export const createRequisition = async (req: HrmsRequest, res: Response) => {
    try {
        const who = await whoAmI(req);
        if (who.kind !== "HEAD" && who.kind !== "HR") return res.status(403).json({ success: false, message: "Only a department head can raise a requisition." });
        const b = req.body ?? {};
        const designation = titleCaseRole(String(b.designation ?? ""));
        const vacancies = Math.max(1, Math.min(200, Math.floor(Number(b.vacancies) || 1)));
        const reason = String(b.reason ?? "").toUpperCase();
        if (!designation.trim()) return res.status(400).json({ success: false, message: "Choose the designation." });
        if (!REASONS.includes(reason)) return res.status(400).json({ success: false, message: "Choose the reason for the requirement." });
        // HR may raise on behalf of a department; a head is always tied to their own.
        const department = who.kind === "HR" ? (text(b.department, 100) ?? who.department) : who.department;
        if (!department) return res.status(400).json({ success: false, message: "Choose the department." });
        let salaryMin = int(b.salaryMin), salaryMax = int(b.salaryMax);
        if (salaryMin && salaryMax && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];
        const { letterNo } = await nextLetterNo(LETTER_SERIES.REQUISITION);
        const h = normaliseHiring(b);
        const brief = normaliseBrief(b);
        const row = await prisma.manpowerRequisition.create({
            data: {
                reqNo: letterNo, department, designation, vacancies, reason, reasonDetail: text(b.reasonDetail), hiringType: h.hiringType,
                qualification: text(b.qualification, 300), experience: text(b.experience, 200), roleSummary: brief.roleSummary,
                responsibilities: brief.responsibilities, requirements: brief.requirements, workMode: brief.workMode,
                requiredBy: /^\d{4}-\d{2}-\d{2}$/.test(String(b.requiredBy ?? "")) ? String(b.requiredBy) : null,
                salaryMin, salaryMax: salaryMax ?? salaryMin, raisedBy: who.empno,
                jdFileUrl: /^https?:\/\//i.test(String(b.jdFileUrl ?? "")) ? String(b.jdFileUrl).slice(0, 1000) : null, jdFileName: text(b.jdFileName, 200), organizationId: DEFAULT_ORG_ID,
            },
        });
        const hr = await usersHolding("manpower", "edit");
        for (const id of [...new Set(hr.map((x) => x.employee_id).filter(Boolean) as string[])]) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "requisition_pending", title: `Requisition ${row.reqNo}: ${vacancies} x ${designation}`,
                body: `${who.name} (${department}) needs ${vacancies} ${designation}. Please review and approve or reject.`,
                relatedEntityType: "ManpowerRequisition", relatedEntityId: row.id, requiresAction: true, dedupeKey: `req:${row.id}:${id}`,
            }).catch(() => undefined);
        }
        return res.status(201).json({ success: true, requisition: row });
    } catch (e: any) {
        console.error("[Requisition] create error:", e);
        return res.status(500).json({ success: false, message: "Could not save the requisition." });
    }
};

/** POST /api/requisitions/:id/decide  { decision: "APPROVED" | "REJECTED", note? } - HR only. */
export const decideRequisition = async (req: HrmsRequest, res: Response) => {
    try {
        const who = await whoAmI(req);
        if (who.kind !== "HR") return res.status(403).json({ success: false, message: "Only HR can approve or reject a requisition." });
        const decision = String(req.body?.decision ?? "").toUpperCase();
        if (decision !== "APPROVED" && decision !== "REJECTED") return res.status(400).json({ success: false, message: "Choose approve or reject." });
        const note = text(req.body?.note, 500);
        if (decision === "REJECTED" && !note) return res.status(400).json({ success: false, message: "Write the reason for rejecting." });
        const r = await prisma.manpowerRequisition.findUnique({ where: { id: String(req.params.id) } });
        if (!r) return res.status(404).json({ success: false, message: "Requisition not found." });
        if (r.status !== "PENDING_HR") return res.status(400).json({ success: false, message: "This requisition was already decided." });

        let roleId: string | null = null;
        if (decision === "APPROVED") {
            // Approval opens the role in Recruitment, carrying what the head asked for.
            const role = await prisma.recruitmentRole.create({
                data: {
                    title: r.designation, department: r.department, headcount: r.vacancies, status: "Open", targetStartDate: r.requiredBy,
                    notes: `Requisition ${r.reqNo}${r.reasonDetail ? ": " + r.reasonDetail : ""}${r.jdFileUrl ? `. Job description file: ${r.jdFileUrl}` : ""}`, createdBy: who.empno, requisitionId: r.id,
                    hiringType: r.hiringType, workMode: r.workMode, ctcMin: r.salaryMin, ctcMax: r.salaryMax,
                    roleSummary: r.roleSummary, responsibilities: r.responsibilities, requirements: [r.requirements, r.qualification && `Qualification: ${r.qualification}`, r.experience && `Experience: ${r.experience}`].filter(Boolean).join("\n") || null,
                    jdRequestedFrom: r.raisedBy, jdSubmittedAt: new Date(),
                },
            });
            roleId = role.id;
        }
        const updated = await prisma.manpowerRequisition.update({
            where: { id: r.id },
            data: { status: decision === "APPROVED" ? "RECRUITMENT_IN_PROGRESS" : "REJECTED", decidedBy: who.empno, decidedAt: new Date(), decisionNote: note, roleId },
        });
        await NotificationService.send({
            recipientEmployeeId: r.raisedBy, type: "requisition_decided",
            title: decision === "APPROVED" ? `Requisition ${r.reqNo} approved` : `Requisition ${r.reqNo} rejected`,
            body: decision === "APPROVED" ? `HR approved ${r.vacancies} x ${r.designation}. Recruitment has started.` : `HR rejected the requisition. Reason: ${note}`,
            relatedEntityType: "ManpowerRequisition", relatedEntityId: r.id, dedupeKey: `req_decided:${r.id}`,
        }).catch(() => undefined);
        return res.json({ success: true, requisition: updated });
    } catch (e: any) {
        console.error("[Requisition] decide error:", e);
        return res.status(500).json({ success: false, message: "Could not save the decision." });
    }
};

/** POST /api/requisitions/:id/close - HR closes a requisition once hiring is done. */
export const closeRequisition = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (who.kind !== "HR") return res.status(403).json({ success: false, message: "Only HR can close a requisition." });
    const r = await prisma.manpowerRequisition.findUnique({ where: { id: String(req.params.id) } });
    if (!r || r.status !== "RECRUITMENT_IN_PROGRESS") return res.status(400).json({ success: false, message: "Only a requisition in recruitment can be closed." });
    const updated = await prisma.manpowerRequisition.update({ where: { id: r.id }, data: { status: "CLOSED" } });
    return res.json({ success: true, requisition: updated });
};
