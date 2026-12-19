import { Response } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { getAccessTier } from "../middleware/accessScope";
import { actsAsHr, canReadModule } from "../utils/hrAccess";
import { PolicyConfigService } from "../services/policyConfig.service";
import { NotificationService } from "../services/notification.service";
import { issueLetter, LETTER_SERIES } from "../services/letterNumber.service";
import { renderSalaryLetter } from "../services/salaryLetterPdf.service";
import { AuditService } from "../services/audit.service";
import { reviseStructureForCtc } from "../services/salaryStructure.service";
import { usersHolding } from "../utils/areaAccess";

/**
 * Salary decisions: new-hire offers, revisions (increments) and promotions.
 *   HR collects the head's quote and its own  ->  the director recommends and approves an amount (straight to finance)
 *   ->  finance confirms it. Finance confirming fixes the salary: the employee master takes it (or the candidate's offer does).
 * Who may see what:
 *   - previous salaries: finance approver and the director / senior management only (and each person on their own profile);
 *   - HR sees the quotes and decisions of proposals, never the previous salary;
 *   - department heads see proposals of their own department without any salary figures except their own quote.
 */

const me = (req: HrmsRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const KINDS = ["NEW_HIRE", "REVISION", "PROMOTION"];
const int = (v: unknown) => { const n = Math.round(Number(String(v ?? "").replace(/[^\d.]/g, ""))); return Number.isFinite(n) && n > 0 && n < 1e9 ? n : null; };
const text = (v: unknown, max = 1000) => { const t = String(v ?? "").trim().slice(0, max); return t || null; };

type Who = { empno: string; name: string; department: string | null; isHr: boolean; canRead: boolean; isDirector: boolean; isFinance: boolean; isHead: boolean };
async function whoAmI(req: HrmsRequest): Promise<Who> {
    const empno = me(req);
    const emp = empno ? await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true, department: true } }) : null;
    const financeEmp = (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006";
    const u = req.user?.id ? await prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true, is_ceo: true } }) : null;
    const senior = getAccessTier(req) === "SENIOR" || u?.is_ceo === true || u?.role === Role.MANAGEMENT || u?.role === ("DIRECTOR" as Role);
    return {
        empno, name: emp?.name?.trim() ?? empno, department: emp?.department ?? null,
        isHr: await actsAsHr(req, "salary_decisions"), canRead: await canReadModule(req, "salary_decisions"), isDirector: !!senior, isFinance: !!empno && empno === financeEmp,
        isHead: !!u && (u.role === Role.TEAM_LEADER || u.role === Role.SENIOR_MANAGER) && !!emp?.department,
    };
}

/** Removes figures this person must not see. */
function shape(p: any, who: Who) {
    const canSeePrevious = who.isFinance || who.isDirector;
    const out: any = { ...p };
    if (!canSeePrevious) out.previousCtc = null;
    if (who.isHead && !who.isHr && !who.isDirector && !who.isFinance) {
        out.hrQuote = null; out.directorAmount = null; out.financeAmount = null; out.verbalNote = null; out.directorNote = null; out.financeNote = null;
    }
    return out;
}

const notify = async (ids: (string | null | undefined)[], title: string, body: string, id: string, requiresAction = false) => {
    for (const rid of [...new Set(ids.filter(Boolean) as string[])]) {
        await NotificationService.send({ recipientEmployeeId: rid, type: "salary_proposal", title, body, relatedEntityType: "SalaryProposal", relatedEntityId: id, requiresAction, dedupeKey: `salary:${id}:${rid}:${title}` }).catch(() => undefined);
    }
};
const directorIds = async () => {
    const us = await prisma.user.findMany({ where: { OR: [{ role: Role.MANAGEMENT }, { role: "DIRECTOR" as Role }, { is_ceo: true }] }, select: { employee_id: true } });
    return us.map((u) => u.employee_id).filter(Boolean) as string[];
};
const hrIds = async () => (await usersHolding("salary_decisions", "edit")).map((u) => u.employee_id).filter(Boolean) as string[];

/** GET /api/salary-proposals */
export const listProposals = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (!who.canRead && !who.isDirector && !who.isFinance && !who.isHead) return res.status(403).json({ success: false, message: "You do not have access to salary decisions." });
    const where: Record<string, unknown> = {};
    if (who.isHead && !who.isHr && !who.isDirector && !who.isFinance) where.department = { equals: who.department, mode: "insensitive" };
    if (who.isFinance && !who.isHr && !who.isDirector) where.status = { in: ["PENDING_FINANCE", "FIXED", "REJECTED"] };
    if (who.isDirector && !who.isHr && !who.isFinance) where.status = { not: "DRAFT" };
    const rows = await prisma.salaryProposal.findMany({ where, orderBy: { createdAt: "desc" }, take: 300 });
    return res.json({ success: true, who: { isHr: who.isHr, isDirector: who.isDirector, isFinance: who.isFinance, isHead: who.isHead }, data: rows.map((r) => shape(r, who)) });
};

/** POST /api/salary-proposals  { kind, employeeId | candidateId, designationTo?, hodQuote?, hrQuote?, verbalNote?, effectiveDate? } - HR only. */
export const createProposal = async (req: HrmsRequest, res: Response) => {
    try {
        const who = await whoAmI(req);
        if (!who.isHr) return res.status(403).json({ success: false, message: "Only HR starts a salary decision." });
        const b = req.body ?? {};
        const kind = String(b.kind ?? "").toUpperCase();
        if (!KINDS.includes(kind)) return res.status(400).json({ success: false, message: "Choose new hire, revision or promotion." });
        let subjectName = "", department: string | null = null, designationFrom: string | null = null, previousCtc: number | null = null;
        let employeeId: string | null = null, candidateId: string | null = null;
        if (kind === "NEW_HIRE") {
            const c = await prisma.recruitmentCandidate.findUnique({ where: { id: String(b.candidateId ?? "") } });
            if (!c) return res.status(404).json({ success: false, message: "We couldn't find candidate. It may have been moved or removed." });
            const open = await prisma.salaryProposal.findFirst({ where: { candidateId: c.id, status: { in: ["DRAFT", "PENDING_DIRECTOR", "PENDING_FINANCE", "FIXED"] } } });
            if (open) return res.status(409).json({ success: false, message: "A salary decision already exists for this candidate." });
            candidateId = c.id; subjectName = c.name; department = c.department; designationFrom = null;
        } else {
            const e = await prisma.employee.findUnique({ where: { EMPNO: String(b.employeeId ?? "") }, select: { EMPNO: true, name: true, department: true, designation: true, ctcPA: true, deletedAt: true } });
            if (!e || e.deletedAt) return res.status(404).json({ success: false, message: "Employee not found." });
            const open = await prisma.salaryProposal.findFirst({ where: { employeeId: e.EMPNO, status: { in: ["DRAFT", "PENDING_DIRECTOR", "PENDING_FINANCE"] } } });
            if (open) return res.status(409).json({ success: false, message: "There is already a salary decision in progress for this person." });
            employeeId = e.EMPNO; subjectName = e.name.trim(); department = e.department; designationFrom = e.designation;
            previousCtc = int(e.ctcPA);
        }
        const designationTo = kind === "PROMOTION" ? text(b.designationTo, 120) : null;
        if (kind === "PROMOTION" && !designationTo) return res.status(400).json({ success: false, message: "Enter the new designation for the promotion." });
        const row = await prisma.salaryProposal.create({
            data: {
                kind, employeeId, candidateId, subjectName, department, designationFrom, designationTo, previousCtc,
                hodQuote: int(b.hodQuote), hrQuote: int(b.hrQuote), verbalNote: text(b.verbalNote),
                effectiveDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.effectiveDate ?? "")) ? String(b.effectiveDate) : null,
                createdBy: who.empno,
            },
        });
        return res.status(201).json({ success: true, proposal: shape(row, who) });
    } catch (e: any) {
        console.error("[Salary] create error:", e);
        return res.status(500).json({ success: false, message: "Could not save." });
    }
};

/** PATCH /api/salary-proposals/:id  - HR edits the quotes while it is still a draft. */
export const updateProposal = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (!who.isHr) return res.status(403).json({ success: false, message: "Change the quotes is done by HR. Please ask them if you need a hand." });
    const p = await prisma.salaryProposal.findUnique({ where: { id: String(req.params.id) } });
    if (!p || p.status !== "DRAFT") return res.status(400).json({ success: false, message: "Quotes can be changed only while the decision is a draft." });
    const b = req.body ?? {};
    const row = await prisma.salaryProposal.update({
        where: { id: p.id },
        data: {
            ...("hodQuote" in b ? { hodQuote: int(b.hodQuote) } : {}), ...("hrQuote" in b ? { hrQuote: int(b.hrQuote) } : {}),
            ...("verbalNote" in b ? { verbalNote: text(b.verbalNote) } : {}), ...("designationTo" in b && p.kind === "PROMOTION" ? { designationTo: text(b.designationTo, 120) } : {}),
            ...("effectiveDate" in b ? { effectiveDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.effectiveDate ?? "")) ? String(b.effectiveDate) : null } : {}),
        },
    });
    return res.json({ success: true, proposal: shape(row, who) });
};

/** DELETE /api/salary-proposals/:id - only a draft, which nobody has been asked to decide yet. */
export const deleteProposal = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (!who.isHr) return res.status(403).json({ success: false, message: "Delete a draft is done by HR. Please ask them if you need a hand." });
    const p = await prisma.salaryProposal.findUnique({ where: { id: String(req.params.id) } });
    if (!p || p.status !== "DRAFT") return res.status(400).json({ success: false, message: "Only a draft can be deleted." });
    await prisma.salaryProposal.delete({ where: { id: p.id } });
    await AuditService.logAction({ userId: req.user?.id, action: "Salary decision draft removed.", moduleName: "SalaryDecisions", recordId: p.id, targetEmpno: p.employeeId ?? undefined, previousValue: { hodQuote: p.hodQuote, hrQuote: p.hrQuote, kind: p.kind } });
    return res.json({ success: true });
};

/** POST /api/salary-proposals/:id/submit - HR sends it to the director (never to finance). */
export const submitProposal = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (!who.isHr) return res.status(403).json({ success: false, message: "Send this to the director is done by HR. Please ask them if you need a hand." });
    const p = await prisma.salaryProposal.findUnique({ where: { id: String(req.params.id) } });
    if (!p || p.status !== "DRAFT") return res.status(400).json({ success: false, message: "Only a draft can be sent." });
    if (!p.hodQuote && !p.hrQuote) return res.status(400).json({ success: false, message: "Enter at least one quote first." });
    const row = await prisma.salaryProposal.update({ where: { id: p.id }, data: { status: "PENDING_DIRECTOR" } });
    await notify(await directorIds(), `Salary approval: ${p.subjectName}`, `HR sent a ${p.kind.toLowerCase().replace("_", " ")} salary decision for ${p.subjectName} for your approval.`, p.id, true);
    return res.json({ success: true, proposal: shape(row, who) });
};

/** POST /api/salary-proposals/:id/director  { decision, amount?, note? } - the director recommends and approves; it goes straight to finance. */
export const directorDecision = async (req: HrmsRequest, res: Response) => {
    try {
        const who = await whoAmI(req);
        if (!who.isDirector) return res.status(403).json({ success: false, message: "Only the director or senior management can decide this." });
        const p = await prisma.salaryProposal.findUnique({ where: { id: String(req.params.id) } });
        if (p && p.employeeId === who.empno) return res.status(403).json({ success: false, message: "Someone else has to decide your own salary." });
        if (!p || p.status !== "PENDING_DIRECTOR") return res.status(400).json({ success: false, message: "This decision is not waiting for the director." });
        const decision = String(req.body?.decision ?? "").toUpperCase();
        const note = text(req.body?.note, 500);
        if (decision === "REJECTED") {
            if (!note) return res.status(400).json({ success: false, message: "Write the reason for rejecting." });
            const row = await prisma.salaryProposal.update({ where: { id: p.id }, data: { status: "REJECTED", directorBy: who.empno, directorAt: new Date(), directorNote: note } });
            await notify(await hrIds(), `Salary decision rejected: ${p.subjectName}`, `The director rejected it. Reason: ${note}`, p.id);
            return res.json({ success: true, proposal: shape(row, who) });
        }
        if (decision !== "APPROVED") return res.status(400).json({ success: false, message: "Choose approve or reject." });
        const amount = int(req.body?.amount);
        if (!amount) return res.status(400).json({ success: false, message: "Enter the approved annual CTC." });
        const row = await prisma.salaryProposal.update({ where: { id: p.id }, data: { status: "PENDING_FINANCE", directorAmount: amount, directorNote: note, directorBy: who.empno, directorAt: new Date() } });
        const financeEmp = (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006";
        await notify([financeEmp], `Salary to confirm: ${p.subjectName}`, `The director approved INR ${amount.toLocaleString("en-IN")} per year for ${p.subjectName}. Please confirm it.`, p.id, true);
        await notify(await hrIds(), `Director approved: ${p.subjectName}`, "It is now with finance for the final confirmation.", p.id);
        return res.json({ success: true, proposal: shape(row, who) });
    } catch (e: any) {
        console.error("[Salary] director error:", e);
        return res.status(500).json({ success: false, message: "Could not save." });
    }
};

/** POST /api/salary-proposals/:id/finance  { decision, note?, effectiveDate? } - finance confirms: the salary is fixed. */
export const financeDecision = async (req: HrmsRequest, res: Response) => {
    try {
        const who = await whoAmI(req);
        if (!who.isFinance) return res.status(403).json({ success: false, message: "Confirm a salary is done by the finance approver. Please ask them if you need a hand." });
        const p = await prisma.salaryProposal.findUnique({ where: { id: String(req.params.id) } });
        if (!p || p.status !== "PENDING_FINANCE" || !p.directorAmount) return res.status(400).json({ success: false, message: "This decision is not waiting for finance." });
        const decision = String(req.body?.decision ?? "").toUpperCase();
        const note = text(req.body?.note, 500);
        if (decision === "REJECTED") {
            if (!note) return res.status(400).json({ success: false, message: "Write the reason for rejecting." });
            const row = await prisma.salaryProposal.update({ where: { id: p.id }, data: { status: "REJECTED", financeBy: who.empno, financeAt: new Date(), financeNote: note } });
            await notify(await hrIds(), `Finance rejected: ${p.subjectName}`, `Reason: ${note}`, p.id);
            return res.json({ success: true, proposal: shape(row, who) });
        }
        if (decision !== "APPROVED") return res.status(400).json({ success: false, message: "Choose confirm or reject." });
        const amount = p.directorAmount; // finance confirms what the director approved
        const effective = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.effectiveDate ?? "")) ? String(req.body.effectiveDate) : p.effectiveDate;
        let letterNo: string | null = null;
        if (p.employeeId) {
            // The salary is now fixed in the employee master and therefore in payroll.
            await prisma.employee.update({ where: { EMPNO: p.employeeId }, data: { ctcPA: String(amount), ...(p.kind === "PROMOTION" && p.designationTo ? { designation: p.designationTo } : {}) } });
            await reviseStructureForCtc(p.employeeId, amount, { userId: req.user?.id, actorLabel: req.user?.email || "Finance" }, `${p.kind === "PROMOTION" ? "Promotion" : "Revision"} confirmed by finance`);
            const l = await issueLetter({ series: p.kind === "PROMOTION" ? LETTER_SERIES.PROMOTION : LETTER_SERIES.REVISION, subjectName: p.subjectName, employeeId: p.employeeId, issuedBy: who.empno, details: { proposalId: p.id, effectiveDate: effective } });
            letterNo = l.letterNo;
        } else if (p.candidateId) {
            await prisma.recruitmentCandidate.update({ where: { id: p.candidateId }, data: { offeredCtc: String(amount) } });
        }
        const row = await prisma.salaryProposal.update({ where: { id: p.id }, data: { status: "FIXED", financeAmount: amount, financeNote: note, financeBy: who.empno, financeAt: new Date(), effectiveDate: effective, letterNo } });
        await AuditService.logAction({ userId: req.user?.id, action: "Salary fixed", moduleName: "SalaryProposal", recordId: p.id }).catch(() => undefined);
        await notify(await hrIds(), `Salary fixed: ${p.subjectName}`, p.candidateId ? "Finance confirmed the salary. You can check the offer letter and send it to the candidate." : `Finance confirmed the new salary. The ${p.kind === "PROMOTION" ? "promotion" : "revision"} letter ${letterNo} is ready.`, p.id, true);
        return res.json({ success: true, proposal: shape(row, who) });
    } catch (e: any) {
        console.error("[Salary] finance error:", e);
        return res.status(500).json({ success: false, message: "Could not save." });
    }
};

/** GET /api/salary-proposals/:id/letter - the revision / promotion letter (a fixed employee decision). */
export const proposalLetter = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (!who.isHr && !who.isFinance && !who.isDirector) return res.status(403).json({ success: false, message: "Not allowed." });
    const p = await prisma.salaryProposal.findUnique({ where: { id: String(req.params.id) } });
    if (!p || p.status !== "FIXED" || !p.employeeId || !p.financeAmount) return res.status(400).json({ success: false, message: "The letter is available after finance fixes the salary." });
    const pdf = await renderSalaryLetter({ kind: p.kind as "REVISION" | "PROMOTION", name: p.subjectName, designation: p.designationTo || p.designationFrom || "", department: p.department, effectiveDate: p.effectiveDate, annualCtc: p.financeAmount, letterNo: p.letterNo });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${p.kind}_${p.subjectName.replace(/[^A-Za-z0-9]+/g, "_")}.pdf"`);
    return res.send(pdf);
};

/** GET /api/salary-proposals/history/:empNo - past salaries. Finance and the director only. */
export const salaryHistory = async (req: HrmsRequest, res: Response) => {
    const who = await whoAmI(req);
    if (!who.isFinance && !who.isDirector) return res.status(403).json({ success: false, message: "Only finance and the director can see salary history." });
    const rows = await prisma.salaryProposal.findMany({ where: { employeeId: String(req.params.empNo), status: "FIXED" }, orderBy: { financeAt: "desc" } });
    return res.json({ success: true, data: rows.map((r) => ({ id: r.id, kind: r.kind, previousCtc: r.previousCtc, newCtc: r.financeAmount, designationFrom: r.designationFrom, designationTo: r.designationTo, effectiveDate: r.effectiveDate, fixedAt: r.financeAt, letterNo: r.letterNo })) });
};
