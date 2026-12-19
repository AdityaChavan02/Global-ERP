/**
 * Weekly-off work: the person asks, the department head approves, then Finance & HR approve. Only then is the day
 * credited. Finance & HR can change the times and approve even after a rejection. Directors are told.
 */
import prisma from "../prisma/client";
import { ApprovalStage } from "@prisma/client";
import { findDirectors, resolveApproverCandidates } from "./approvalWorkflow.service";
import { NotificationService } from "./notification.service";
import { registerQuickDecider } from "./notificationActions";
import { usersHolding } from "../utils/areaAccess";
import { getOrgWeekOffDays, isDateWeekOff } from "./attendance.service";
import { arrearDaysFor, ARREAR_REQUESTS_FROM } from "../utils/weeklyOffWork";

export class ArrearRequestError extends Error {}
export type ArrearStatus = "PENDING_HEAD" | "PENDING_HR" | "APPROVED" | "REJECTED";
export interface ArrearRequest {
    id: string; employee_id: string; work_date: string; time_in: string; time_out: string; days: number; reason: string;
    status: ArrearStatus; head_empno: string | null; head_remark: string | null; decided_by: string | null; remark: string | null; created_at: Date;
}

const istDate = (d = new Date()) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const byId = async (id: string) => (await prisma.$queryRaw<ArrearRequest[]>`select * from hr_arrear_requests where id = ${id}`)[0];

/** Finance & HR: whoever acts for everyone on attendance or payroll. */
export async function financeAndHr(): Promise<string[]> {
    const [a, p] = await Promise.all([usersHolding("attendance", "edit"), usersHolding("payroll", "edit")]);
    return [...new Set([...a, ...p].map((u) => u.employee_id))];
}
const headsOf = async (empno: string) => (await resolveApproverCandidates(empno, ApprovalStage.MANAGER)).filter((e) => e !== empno);
const nameOf = async (empno: string) => (await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } }))?.name?.trim() || empno;
const sayDays = (d: number) => (d >= 1 ? "1 arrear day" : "half an arrear day");

async function tell(ids: string[], type: string, title: string, body: string, r: { id: string }, step: string, action = false) {
    for (const to of [...new Set(ids.filter(Boolean))]) {
        await NotificationService.send({
            recipientEmployeeId: to, type, title, body, relatedEntityType: "ArrearRequest", relatedEntityId: r.id,
            requiresAction: action, dedupeKey: `arrear:${r.id}:${step}`,
        }).catch((e) => console.error("[arrear] notify failed", to, e?.message ?? e));
    }
}
const closeWaiting = (id: string) => prisma.notification.updateMany({ where: { relatedEntityId: id, requiresAction: true, actionTakenAt: null }, data: { actionTakenAt: new Date() } });

async function askFinance(r: ArrearRequest, who: string, step: string) {
    const body = `${who} worked on ${r.work_date}, ${r.time_in} to ${r.time_out} (${sayDays(r.days)}). Reason: ${r.reason}`;
    await tell((await financeAndHr()).filter((e) => e !== r.employee_id), "arrear_hr", `Arrear request from ${who}`, body, r, `hr:${step}`, true);
}

export async function createArrearRequest(empno: string, input: { workDate?: string; timeIn?: string; timeOut?: string; reason?: string }) {
    const workDate = String(input.workDate ?? ""), timeIn = String(input.timeIn ?? ""), timeOut = String(input.timeOut ?? "");
    const reason = String(input.reason ?? "").trim().slice(0, 500);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) throw new ArrearRequestError("Choose the day you worked.");
    if (workDate > istDate()) throw new ArrearRequestError("That day has not come yet.");
    if (workDate < ARREAR_REQUESTS_FROM) throw new ArrearRequestError("Days before 19 December 2026 are already counted from the punches.");
    if (!isDateWeekOff(new Date(`${workDate}T12:00:00`), await getOrgWeekOffDays())) throw new ArrearRequestError("That day is not a weekly off.");
    if (!reason) throw new ArrearRequestError("Say why you were working that day.");
    const { days } = arrearDaysFor(timeIn, timeOut);
    if (!days) throw new ArrearRequestError("An arrear needs at least 3 hours of work.");

    const old = (await prisma.$queryRaw<ArrearRequest[]>`select * from hr_arrear_requests where employee_id = ${empno} and work_date = ${workDate}`)[0];
    if (old && old.status !== "REJECTED") throw new ArrearRequestError("You already have a request for that day.");
    if (old) throw new ArrearRequestError("That day's request was rejected. Ask HR or Finance to reopen it.");
    const heads = await headsOf(empno);
    const status: ArrearStatus = heads.length ? "PENDING_HEAD" : "PENDING_HR";
    const r = (await prisma.$queryRaw<ArrearRequest[]>`insert into hr_arrear_requests (employee_id, work_date, time_in, time_out, days, reason, status)
        values (${empno}, ${workDate}, ${timeIn}, ${timeOut}, ${days}, ${reason}, ${status}) returning *`)[0];
    const who = await nameOf(empno);
    if (heads.length) await tell(heads, "arrear_head", `Arrear request from ${who}`, `${who} worked on ${workDate}, ${timeIn} to ${timeOut} (${sayDays(days)}). Reason: ${reason}`, r, "head", true);
    else await askFinance(r, who, "new");
    return r;
}

async function afterChange(r: ArrearRequest) {
    const { clearArrearsCache } = await import("./arrears.service");
    clearArrearsCache();
    const { markPayrollDirty } = await import("./payrollRefreshQueue");
    markPayrollDirty([r.employee_id], new Date(`${r.work_date}T00:00:00Z`));
}

/**
 * One decision by whoever is entitled to it at this stage. Finance & HR may also decide a rejected or approved
 * request again, changing the times.
 */
export async function decideArrearRequest(id: string, actor: string, input: { decision: "APPROVED" | "REJECTED"; remark?: string; timeIn?: string; timeOut?: string }) {
    const r = await byId(id);
    if (!r) throw new ArrearRequestError("That request was not found.");
    if (actor === r.employee_id) throw new ArrearRequestError("Someone else has to decide your own request.");
    const hr = (await financeAndHr()).includes(actor);
    const remark = String(input.remark ?? "").trim().slice(0, 500) || null;
    const who = await nameOf(r.employee_id);

    if (r.status === "PENDING_HEAD" && !hr) {
        if (!(await headsOf(r.employee_id)).includes(actor)) throw new ArrearRequestError("Only the department head can decide this now.");
    } else if (!hr) {
        throw new ArrearRequestError(r.status === "PENDING_HR" ? "Only Finance & HR can decide this now." : "This request has already been decided.");
    }

    // The department head's yes sends it on; it counts nothing yet. (Someone who is both head and HR does this step first.)
    if (r.status === "PENDING_HEAD" && (await headsOf(r.employee_id)).includes(actor)) {
        const next: ArrearStatus = input.decision === "APPROVED" ? "PENDING_HR" : "REJECTED";
        const n = await prisma.$executeRaw`update hr_arrear_requests set status = ${next}, head_empno = ${actor}, head_remark = ${remark}, updated_at = now() where id = ${id} and status = 'PENDING_HEAD'`;
        if (!n) throw new ArrearRequestError("This request has already been decided.");
        await closeWaiting(id);
        const row = await byId(id);
        if (next === "PENDING_HR") {
            await askFinance(row, who, "after-head");
            await tell(await findDirectors(), "approval_update", "Arrear request approved by department head", `${who}, ${r.work_date}. Now with Finance & HR.`, row, "dir:head");
            await tell([r.employee_id], "approval_update", "Your arrear request is with Finance & HR", `Your department head approved ${r.work_date}.`, row, "me:head");
        } else {
            await tell([r.employee_id], "approval_update", "Your arrear request was rejected", `${r.work_date}: rejected by your department head.${remark ? ` ${remark}` : ""}`, row, "me:rej-head");
            await tell([...(await financeAndHr()), ...(await findDirectors())], "approval_update", "Arrear request rejected by department head", `${who}, ${r.work_date}.`, row, "fyi:rej-head");
        }
        return row;
    }

    const timeIn = input.timeIn || r.time_in, timeOut = input.timeOut || r.time_out;
    const { days } = arrearDaysFor(timeIn, timeOut);
    if (input.decision === "APPROVED" && !days) throw new ArrearRequestError("An arrear needs at least 3 hours of work.");
    const status: ArrearStatus = input.decision;
    await prisma.$executeRaw`update hr_arrear_requests set status = ${status}, time_in = ${timeIn}, time_out = ${timeOut}, days = ${days || r.days}, decided_by = ${actor}, remark = ${remark}, updated_at = now() where id = ${id}`;
    await closeWaiting(id);
    await afterChange(r);
    const row = await byId(id);
    const step = `${status}:${Date.now()}`;
    const word = status === "APPROVED" ? "approved" : "rejected";
    await tell([r.employee_id], "approval_update", `Your arrear request was ${word}`, `${r.work_date}: ${status === "APPROVED" ? `${sayDays(row.days)} added.` : "rejected by Finance & HR."}${remark ? ` ${remark}` : ""}`, row, `me:${step}`);
    await tell((await findDirectors()).filter((d) => d !== actor), "approval_update", `Arrear request ${word}`, `${who}, ${r.work_date}, ${timeIn} to ${timeOut}.`, row, `dir:${step}`);
    return row;
}

export async function listArrearRequests(where: { empno?: string } = {}) {
    const rows = where.empno
        ? await prisma.$queryRaw<ArrearRequest[]>`select * from hr_arrear_requests where employee_id = ${where.empno} order by work_date desc limit 100`
        : await prisma.$queryRaw<ArrearRequest[]>`select * from hr_arrear_requests order by created_at desc limit 300`;
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.employee_id))] } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name?.trim()]));
    return rows.map((r) => ({ ...r, name: names.get(r.employee_id) ?? r.employee_id }));
}

/** Weekly offs since the rule began on which the person punched but has not asked for the arrear. */
export async function unclaimedDays(empno: string) {
    const off = await getOrgWeekOffDays();
    const recs = await prisma.attendanceRecord.findMany({ where: { employeeId: empno, date: { gte: new Date(`${ARREAR_REQUESTS_FROM}T00:00:00+05:30`) } }, select: { date: true, punchIn: true, punchOut: true } });
    const asked = new Set((await prisma.$queryRaw<{ work_date: string }[]>`select work_date from hr_arrear_requests where employee_id = ${empno}`).map((r) => r.work_date));
    const hm = (d: Date | null) => (d ? new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(11, 16) : "");
    return recs.filter((r) => (r.punchIn || r.punchOut) && !asked.has(istDate(r.date)) && isDateWeekOff(new Date(`${istDate(r.date)}T12:00:00`), off))
        .map((r) => ({ workDate: istDate(r.date), timeIn: hm(r.punchIn), timeOut: hm(r.punchOut) }));
}

const quick = async (id: string, ctx: { empno: string; decision: "APPROVED" | "REJECTED"; remark: string }) => { await decideArrearRequest(id, ctx.empno, { decision: ctx.decision, remark: ctx.remark }); };
registerQuickDecider("arrear_head", quick);
registerQuickDecider("arrear_hr", quick);
