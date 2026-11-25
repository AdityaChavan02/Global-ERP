import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { requestGrace, decideGrace, stayedMinutes } from "../services/lateStay.service";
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
    return res.json({ success: true, stayedMinutes: minutes, lastPunchOut: lastOut });
};

export const createRequest = async (req: HrmsRequest, res: Response) => {
    try {
        const empno = me(req);
        if (!empno) return res.status(403).json({ success: false, message: "Only employees can send this request." });
        const row = await requestGrace(empno, String(req.body?.workDate ?? ""), String(req.body?.reason ?? ""));
        const emp = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } });
        const hr = await usersHolding("late_stay", "edit");
        const hrs = Math.round((row.stayedMinutes / 60) * 10) / 10;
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
    if (!isHrDepartmentUser(req)) return res.status(403).json({ success: false, message: "Only HR can see all requests." });
    const status = String(req.query.status ?? "");
    const rows = await prisma.lateStayGrace.findMany({ where: status ? { status } : {}, orderBy: [{ status: "asc" }, { workDate: "desc" }], take: 300 });
    return res.json({ success: true, data: await shape(rows) });
};

export const decideRequest = async (req: HrmsRequest, res: Response) => {
    if (!isHrDepartmentUser(req)) return res.status(403).json({ success: false, message: "Only HR can decide this." });
    try {
        const decision = String(req.body?.decision ?? "").toUpperCase();
        if (decision !== "APPROVED" && decision !== "REJECTED") return res.status(400).json({ success: false, message: "Choose approve or reject." });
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
