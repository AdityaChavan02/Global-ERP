import { askSeniors, inform, isDirectorEmpno, isManagerApplicant, managersAmong, SeniorOnlyError } from "../services/seniorOnly.service";
import { registerQuickDecider } from "../services/notificationActions";
import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { requestGrace, decideGrace, stayedMinutes, waiverRules } from "../services/lateStay.service";
import { usersHolding } from "../utils/areaAccess";

const me = (req: HrmsRequest) => req.user?.employee_id ?? req.user?.empno ?? "";

const shape = async (rows: any[]) => {
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    return rows.map((r) => ({ ...r, employeeName: names.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: names.get(r.employeeId)?.department ?? null }));
};

/** GET /api/late-stay/preview?workDate= - how long the person stayed beyond their shift on that day. */
export const previewStay = async (req: HrmsRequest, res: Response) => {
    const workDate = String(req.query.workDate ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) return res.status(400).json({ success: false, message: "Choose a day." });
    const { minutes, lastOut } = await stayedMinutes(me(req), workDate);
    return res.json({ success: true, stayedMinutes: minutes, lastPunchOut: lastOut, ...(await waiverRules()) });
};

export const createRequest = async (req: HrmsRequest, res: Response) => {
    try {
        const empno = me(req);
        if (!empno) return res.status(403).json({ success: false, message: "Send this request is done by employees. Please ask them if you need a hand." });
        const row = await requestGrace(empno, String(req.body?.workDate ?? ""), String(req.body?.reason ?? ""));
        const emp = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } });
        const hrs = Math.round((row.stayedMinutes / 60) * 10) / 10;
        const manager = await isManagerApplicant(empno);
        const ask = `${emp?.name?.trim() ?? empno} asks for grace on ${row.appliesOn} for staying ${hrs} hours beyond their shift on ${row.workDate}. Reason: ${row.reason}`;
        if (manager) {
            await askSeniors({ type: "late_stay_senior", title: `${emp?.name?.trim() ?? empno} stayed ${hrs} h late`, body: ask, entityType: "LateStayGrace", entityId: row.id, key: `late_stay_senior:${row.id}` }, empno);
            await inform("late_stay", { title: "A manager asked for late-stay grace", body: ask, entityType: "LateStayGrace", entityId: row.id, key: `late_stay_fyi:${row.id}` }, [empno]);
        }
        // A waiver goes to HR and Finance only.
        const hr = manager ? [] : [...(await usersHolding("late_stay", "edit")), ...(await usersHolding("payroll", "edit"))];
        for (const id of [...new Set(hr.map((h) => h.employee_id).filter(Boolean) as string[])]) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "late_stay_request", title: `${emp?.name?.trim() ?? empno} stayed ${hrs} h late`,
                body: `${emp?.name?.trim() ?? empno} asks for grace on ${row.appliesOn} for staying ${hrs} hours beyond their shift on ${row.workDate}. Reason: ${row.reason}`,
                relatedEntityType: "LateStayGrace", relatedEntityId: row.id, requiresAction: true, dedupeKey: `late_stay:${row.id}:${id}`,
            }).catch(() => undefined);
        }
        return res.status(201).json({ success: true, request: row });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e?.message ?? "Could not send the request." });
    }
};

export const myRequests = async (req: HrmsRequest, res: Response) => {
    const rows = await prisma.lateStayGrace.findMany({ where: { employeeId: me(req) }, orderBy: { workDate: "desc" }, take: 60 });
    return res.json({ success: true, data: rows });
};

export const listRequests = async (req: HrmsRequest, res: Response) => {
    if (!isHrDepartmentUser(req)) return res.status(403).json({ success: false, message: "See all requests is done by HR. Please ask them if you need a hand." });
    const status = String(req.query.status ?? "");
    const rows = await prisma.lateStayGrace.findMany({ where: status ? { status } : {}, orderBy: [{ status: "asc" }, { workDate: "desc" }], take: 300 });
    const managers = await managersAmong(rows.map((r) => r.employeeId));
    return res.json({ success: true, data: (await shape(rows)).map((r) => ({ ...r, seniorOnly: managers.has(r.employeeId) })) });
};

export const decideRequest = async (req: HrmsRequest, res: Response) => {
    if (!isHrDepartmentUser(req)) return res.status(403).json({ success: false, message: "Decide this is done by HR. Please ask them if you need a hand." });
    try {
        const decision = String(req.body?.decision ?? "").toUpperCase();
        if (decision !== "APPROVED" && decision !== "REJECTED") return res.status(400).json({ success: false, message: "Choose approve or reject." });
        const asked = await prisma.lateStayGrace.findUnique({ where: { id: String(req.params.id) }, select: { employeeId: true } });
        if (asked && (await isManagerApplicant(asked.employeeId))) return res.status(403).json({ success: false, message: new SeniorOnlyError().message });
        const row = await decideGrace(String(req.params.id), decision, me(req) || req.user?.email || "HR", { graceMinutes: req.body?.graceMinutes != null ? Number(req.body.graceMinutes) : undefined, note: req.body?.note });
        await NotificationService.send({
            recipientEmployeeId: row.employeeId, type: "late_stay_decided",
            title: decision === "APPROVED" ? "Your late-stay grace was approved" : "Your late-stay request was not approved",
            body: decision === "APPROVED" ? `HR approved ${Math.round(row.graceMinutes / 6) / 10} hours of grace for ${row.appliesOn}. You will not be marked late within that time.` : `HR did not approve grace for ${row.appliesOn}.${row.decisionNote ? " Note: " + row.decisionNote : ""}`,
            relatedEntityType: "LateStayGrace", relatedEntityId: row.id, dedupeKey: `late_stay_decided:${row.id}`,
        }).catch(() => undefined);
        return res.json({ success: true, request: row });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e?.message ?? "Could not save." });
    }
};

// Senior management decides a manager's request from their Decisions list.
registerQuickDecider("late_stay_senior", async (id, ctx) => {
    if (!(await isDirectorEmpno(ctx.empno))) throw new SeniorOnlyError();
    const row = await decideGrace(id, ctx.decision, ctx.empno, { note: ctx.remark });
    const title = ctx.decision === "APPROVED" ? "Your late-stay grace was approved" : "Your late-stay request was not approved";
    await NotificationService.send({ recipientEmployeeId: row.employeeId, type: "late_stay_decided", title, body: `Senior management decided your request for ${row.appliesOn}.`, relatedEntityType: "LateStayGrace", relatedEntityId: row.id, dedupeKey: `late_stay_decided:${row.id}` }).catch(() => undefined);
    await inform("late_stay", { title: `Late-stay grace ${ctx.decision.toLowerCase()} by senior management`, body: `For ${row.appliesOn}.`, entityType: "LateStayGrace", entityId: row.id, key: `late_stay_done:${row.id}` }, [row.employeeId]);
});

// HR or Finance decides an employee's waiver from their Decisions list.
registerQuickDecider("late_stay_request", async (id, ctx) => {
    const allowed = [...(await usersHolding("late_stay", "edit")), ...(await usersHolding("payroll", "edit"))].some((u) => u.employee_id === ctx.empno);
    if (!allowed) throw new Error("A waiver is decided by HR or Finance.");
    const asked = await prisma.lateStayGrace.findUnique({ where: { id }, select: { employeeId: true } });
    if (asked && (await isManagerApplicant(asked.employeeId))) throw new SeniorOnlyError();
    const row = await decideGrace(id, ctx.decision, ctx.empno, { note: ctx.remark });
    await NotificationService.send({ recipientEmployeeId: row.employeeId, type: "late_stay_decided", title: ctx.decision === "APPROVED" ? "Your late-stay grace was approved" : "Your late-stay request was not approved", body: `For ${row.appliesOn}. Remark: ${ctx.remark}`, relatedEntityType: "LateStayGrace", relatedEntityId: row.id, dedupeKey: `late_stay_decided:${row.id}` }).catch(() => undefined);
});
