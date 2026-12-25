import { askSeniors, inform, isDirectorEmpno } from "../services/seniorOnly.service";
import { registerQuickDecider } from "../services/notificationActions";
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
import { usersHolding, grantsFor } from "../utils/areaAccess";
import { loadCtcPolicy } from "../services/payrollPolicy.service";
import { calculateCTCBreakdown } from "../utils/payroll/ctcCalculator";

/**
 * Manpower requisition.
 *   Department head raises it  ->  senior management approves or rejects  ->  approved: a recruitment role opens by itself.
 * HR is told and runs the recruitment. Heads see their own department's requisitions; HR and senior management see all.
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
    // A draft belongs to whoever is writing it: nobody else sees or counts it.
    const notOthersDraft = { OR: [{ status: { not: "DRAFT" } }, { raisedBy: who.empno }] };
    const where: Record<string, unknown> = { ...(who.kind === "HEAD" ? { department: { equals: who.department, mode: "insensitive" } } : {}), ...notOthersDraft };
    const status = String(req.query.status ?? "");
    if (status) where.status = status;
    const rows = await prisma.manpowerRequisition.findMany({ where, orderBy: { raisedAt: "desc" }, take: 500 });
    const all = await prisma.manpowerRequisition.groupBy({ by: ["status"], _count: true, where: { ...(who.kind === "HEAD" ? { department: { equals: who.department!, mode: "insensitive" } } : {}), ...notOthersDraft } });
    const reminders = await prisma.$queryRaw<{ requisition_id: string; n: bigint; last: Date }[]>`select requisition_id, count(*) as n, max(sent_at) as last from hr_requisition_reminders group by requisition_id`;
    const reminded = new Map(reminders.map((x) => [x.requisition_id, { sent: Number(x.n), last: x.last }]));
    return res.json({ success: true, who: who.kind, department: who.department, data: (await withNames(rows)).map((r) => ({ ...r, reminders: reminded.get(r.id)?.sent ?? 0, lastReminder: reminded.get(r.id)?.last ?? null })),
 counts: Object.fromEntries(all.map((g) => [g.status, g._count])) });
};

/** GET /api/requisitions/net-pay?ctc=  - what an annual CTC comes to each month after PF, ESI, PT and tax, by Policy Configuration. */
export const netPayEstimate = async (req: HrmsRequest, res: Response) => {
    const ctc = int(req.query.ctc);
    if (!ctc) return res.json({ success: true, monthlyNet: null });
    const b = calculateCTCBreakdown(ctc, { policy: await loadCtcPolicy() });
    return res.json({ success: true, monthlyGross: Math.round(b.grossSalary / 12), monthlyDeductions: Math.round((b.pt + b.pf + b.esi + b.tds) / 12), monthlyNet: Math.round(b.netSalary / 12) });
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
        // Drafts and the department head's remarks: not yet released to everyone (utils/preview.ts).
        const released = !!(await grantsFor(req)).hr_preview;
        const draft = released && b.draft === true;
        const draftId = released ? text(b.draftId, 100) : null;
        const old = draftId ? await prisma.manpowerRequisition.findFirst({ where: { id: draftId, raisedBy: who.empno, status: "DRAFT" } }) : null;
        if (draftId && !old) return res.status(404).json({ success: false, message: "That draft is no longer there." });
        if (!designation.trim()) return res.status(400).json({ success: false, message: "Choose the designation." });
        if (!REASONS.includes(reason)) return res.status(400).json({ success: false, message: "Choose the reason for the requirement." });
        // HR may raise on behalf of a department; a head is always tied to their own.
        const department = who.kind === "HR" ? (text(b.department, 100) ?? who.department) : who.department;
        if (!department) return res.status(400).json({ success: false, message: "Choose the department." });
        let salaryMin = int(b.salaryMin), salaryMax = int(b.salaryMax);
        if (salaryMin && salaryMax && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];
        const reqNo = old?.reqNo ?? (await nextLetterNo(LETTER_SERIES.REQUISITION)).letterNo;
        const h = normaliseHiring(b);
        const brief = normaliseBrief(b);
        const data = {
                reqNo, department, designation, vacancies, reason, reasonDetail: text(b.reasonDetail), hiringType: h.hiringType,
                qualification: text(b.qualification, 300), experience: text(b.experience, 200), roleSummary: brief.roleSummary,
                responsibilities: brief.responsibilities, requirements: brief.requirements, workMode: brief.workMode,
                requiredBy: /^\d{4}-\d{2}-\d{2}$/.test(String(b.requiredBy ?? "")) ? String(b.requiredBy) : null,
                salaryMin, salaryMax: salaryMax ?? salaryMin, raisedBy: who.empno,
                status: draft ? "DRAFT" : "PENDING_HR", raisedAt: new Date(), headRemarks: released ? text(b.headRemarks) : null,
                jdFileUrl: /^https?:\/\//i.test(String(b.jdFileUrl ?? "")) ? String(b.jdFileUrl).slice(0, 1000) : null, jdFileName: text(b.jdFileName, 200), organizationId: DEFAULT_ORG_ID,
        };
        const row = old ? await prisma.manpowerRequisition.update({ where: { id: old.id }, data }) : await prisma.manpowerRequisition.create({ data });
        if (draft) return res.status(201).json({ success: true, requisition: row });
        const note = { title: `Requisition ${row.reqNo}: ${vacancies} x ${designation}`, body: `${who.name} (${department}) needs ${vacancies} ${designation}.${row.headRemarks ? ` Department head: ${row.headRemarks}` : ""}`, entityType: "ManpowerRequisition", entityId: row.id };
        await askSeniors({ ...note, type: "requisition_senior", key: `req:${row.id}` }, who.empno);
        await inform("manpower", { ...note, key: `req-hr:${row.id}` }, [who.empno]);
        return res.status(201).json({ success: true, requisition: row });
    } catch (e: any) {
        console.error("[Requisition] create error:", e);
        return res.status(500).json({ success: false, message: "We couldn't save the requisition just now. Please try again." });
    }
};

/** DELETE /api/requisitions/:id - a person throws away their own draft. Anything already sent stays. */
export const deleteDraft = async (req: HrmsRequest, res: Response) => {
    const gone = await prisma.manpowerRequisition.deleteMany({ where: { id: String(req.params.id), raisedBy: me(req), status: "DRAFT" } });
    return gone.count ? res.json({ success: true }) : res.status(404).json({ success: false, message: "That draft is no longer there." });
};

/** POST /api/requisitions/:id/remind - the head who raised it (or their department) nudges HR. */
export const remindRequisition = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    const r = await prisma.manpowerRequisition.findUnique({ where: { id: String(req.params.id) } });
    if (!r) return res.status(404).json({ success: false, message: "We couldn't find requisition. It may have been moved or removed." });
    const mine = r.raisedBy === who.empno || (who.kind === "HEAD" && r.department.toLowerCase() === (who.department ?? "").toLowerCase());
    if (!mine) return res.status(403).json({ success: false, message: "Only the department that raised it can send a reminder." });
    if (r.status !== "PENDING_HR") return res.status(400).json({ success: false, message: "This requisition is no longer waiting for a decision." });
    const sent = await prisma.$queryRaw<{ sent_at: Date }[]>`select sent_at from hr_requisition_reminders where requisition_id = ${r.id} order by sent_at desc`;
    if (sent.length >= 3) return res.status(400).json({ success: false, message: "All three reminders have been sent." });
    const GAP = 2 * 86_400_000;
    if (sent[0] && Date.now() - sent[0].sent_at.getTime() < GAP) {
        return res.status(400).json({ success: false, message: `The next reminder can be sent on ${new Date(sent[0].sent_at.getTime() + GAP).toLocaleDateString("en-GB")}.` });
    }
    await prisma.$executeRaw`insert into hr_requisition_reminders (requisition_id) values (${r.id})`;
    await askSeniors({ type: "requisition_senior", title: `Reminder: requisition ${r.reqNo}`, body: `${who.name} is waiting for a decision on ${r.vacancies} x ${r.designation}. Reminder ${sent.length + 1} of 3.`, entityType: "ManpowerRequisition", entityId: r.id, key: `req-remind:${r.id}:${sent.length + 1}` });
    return res.json({ success: true, sent: sent.length + 1 });
};

/** POST /api/requisitions/:id/decide
  { decision: "APPROVED" | "REJECTED", note? } - HR only. */
export const decideRequisition = async (req: HrmsRequest, res: Response) => {
    try {
        const who = await whoAmI(req);
        if (!(await isDirectorEmpno(who.empno))) return res.status(403).json({ success: false, message: "Approve or reject a requisition is done by senior management. Please ask them if you need a hand." });
        const decision = String(req.body?.decision ?? "").toUpperCase();
        if (decision !== "APPROVED" && decision !== "REJECTED") return res.status(400).json({ success: false, message: "Choose approve or reject." });
        const note = text(req.body?.note, 500);
        if (decision === "REJECTED" && !note) return res.status(400).json({ success: false, message: "Write the reason for rejecting." });
        const r = await prisma.manpowerRequisition.findUnique({ where: { id: String(req.params.id) } });
        if (!r) return res.status(404).json({ success: false, message: "We couldn't find requisition. It may have been moved or removed." });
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
            body: decision === "APPROVED" ? `Senior management approved ${r.vacancies} x ${r.designation}. Recruitment has started.` : `Senior management rejected the requisition. Reason: ${note}`,
            relatedEntityType: "ManpowerRequisition", relatedEntityId: r.id, dedupeKey: `req_decided:${r.id}`,
        }).catch(() => undefined);
        await inform("manpower", { title: `Requisition ${r.reqNo} ${decision.toLowerCase()} by senior management`, body: `${r.vacancies} x ${r.designation}.`, entityType: "ManpowerRequisition", entityId: r.id, key: `req-done:${r.id}` });
        return res.json({ success: true, requisition: updated });
    } catch (e: any) {
        console.error("[Requisition] decide error:", e);
        return res.status(500).json({ success: false, message: "We couldn't save the decision just now. Please try again." });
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

// From the Decisions list: the same decision, with a standard reason when declined.
registerQuickDecider("requisition_senior", async (id, ctx) => {
    let status = 200;
    let message = "";
    const res = { status: (c: number) => { status = c; return res; }, json: (b: { message?: string }) => { message = b?.message ?? ""; return res; } } as unknown as Response;
    const user = await prisma.user.findFirst({ where: { employee_id: ctx.empno }, select: { id: true, role: true, department_id: true, employee_id: true } });
    await decideRequisition({ params: { id }, body: { decision: ctx.decision, note: ctx.remark }, user } as unknown as HrmsRequest, res);
    if (status >= 300) throw new Error(message || "We couldn't save the decision just now. Please try again.");
});
