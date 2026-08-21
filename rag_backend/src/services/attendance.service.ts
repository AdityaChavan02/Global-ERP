import { AttendancePenalty } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";

export class AttendanceValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AttendanceValidationError";
    }
}

function startOfDay(d: Date): Date {
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
    return copy;
}

function parseShiftTimeOn(baseDate: Date, hhmm: string): Date {
    const [h, m] = hhmm.split(":").map(Number);
    const d = new Date(baseDate);
    d.setHours(h, m, 0, 0);
    return d;
}

export async function punchIn(employeeId: string, now: Date = new Date()) {
    const today = startOfDay(now);

    const existing = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: today } } });
    if (existing?.punchIn) {
        throw new AttendanceValidationError("Already punched in today.");
    }

    const shiftStart = await PolicyConfigService.get<string>("attendance.shift.start_time");
    const graceMinutes = await PolicyConfigService.get<number>("attendance.shift.grace_minutes");
    const graceDeadline = new Date(parseShiftTimeOn(now, shiftStart).getTime() + graceMinutes * 60_000);
    const isLate = now > graceDeadline;

    const record = await prisma.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId, date: today } },
        create: { employeeId, date: today, punchIn: now, isLate },
        update: { punchIn: now, isLate },
    });

    await AuditService.logAction({
        action: "Punched In",
        moduleName: "HRMS.Attendance",
        recordId: record.id,
        newValue: { punchIn: now, isLate },
    });

    return record;
}

/**
 * Red-day penalty escalation (HRMS spec 5.9-5.11, policy keys
 * attendance.late_escalation.*): the first N red days in a calendar month
 * are free, the next two escalate (day4 -> day4_penalty, day5 ->
 * day5_penalty), and every one after that repeats day6_plus_penalty.
 * Computed from how many red days this employee already has THIS month
 * before today, so it stays correct no matter when in the month punch-out
 * happens.
 */
async function computePenaltyForRedDay(employeeId: string, today: Date): Promise<AttendancePenalty> {
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const priorRedDaysThisMonth = await prisma.attendanceRecord.count({
        where: { employeeId, isRedDay: true, date: { gte: monthStart, lt: today } },
    });
    const redDayOrdinal = priorRedDaysThisMonth + 1;

    const freeDays = await PolicyConfigService.get<number>("attendance.late_escalation.free_days_per_month");
    if (redDayOrdinal <= freeDays) return "NONE";
    if (redDayOrdinal === freeDays + 1) {
        return (await PolicyConfigService.get<string>("attendance.late_escalation.day4_penalty")) as AttendancePenalty;
    }
    if (redDayOrdinal === freeDays + 2) {
        return (await PolicyConfigService.get<string>("attendance.late_escalation.day5_penalty")) as AttendancePenalty;
    }
    return (await PolicyConfigService.get<string>("attendance.late_escalation.day6_plus_penalty")) as AttendancePenalty;
}

export async function punchOut(employeeId: string, now: Date = new Date()) {
    const today = startOfDay(now);

    const record = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: today } } });
    if (!record || !record.punchIn) {
        throw new AttendanceValidationError("You must punch in before punching out.");
    }
    if (record.punchOut) {
        throw new AttendanceValidationError("Already punched out today.");
    }

    const hoursWorked = (now.getTime() - record.punchIn.getTime()) / (1000 * 60 * 60);
    const minDailyHours = await PolicyConfigService.get<number>("attendance.shift.min_daily_hours");
    const isShortHours = hoursWorked < minDailyHours;
    // Policy confirmed: attendance.late_escalation.counts_all_red_days is a
    // single combined tally (late OR short hours), not two separate ones.
    const isRedDay = record.isLate || isShortHours;

    const penalty = isRedDay ? await computePenaltyForRedDay(employeeId, today) : "NONE";

    const updated = await prisma.attendanceRecord.update({
        where: { id: record.id },
        data: { punchOut: now, hoursWorked, isShortHours, isRedDay, penalty },
    });

    await AuditService.logAction({
        action: "Punched Out",
        moduleName: "HRMS.Attendance",
        recordId: record.id,
        newValue: { punchOut: now, hoursWorked, isRedDay, penalty },
    });

    return updated;
}

function monthRange(month?: string): { gte: Date; lte: Date } | undefined {
    if (!month) return undefined;
    const [y, m] = month.split("-").map(Number);
    return { gte: new Date(y, m - 1, 1), lte: new Date(y, m, 0, 23, 59, 59, 999) };
}

export async function listAttendance(employeeId: string, month?: string) {
    const dateRange = monthRange(month);
    return prisma.attendanceRecord.findMany({
        where: { employeeId, ...(dateRange ? { date: dateRange } : {}) },
        orderBy: { date: "desc" },
    });
}

export async function getAttendanceSummary(employeeId: string, month: string) {
    const dateRange = monthRange(month);
    if (!dateRange) throw new AttendanceValidationError("month is required (YYYY-MM).");
    const records = await prisma.attendanceRecord.findMany({ where: { employeeId, date: dateRange } });
    return {
        month,
        totalDaysRecorded: records.length,
        redDays: records.filter((r) => r.isRedDay).length,
        halfDayPenalties: records.filter((r) => r.penalty === "HALF_DAY").length,
        fullDayPenalties: records.filter((r) => r.penalty === "FULL_DAY").length,
        totalHoursWorked: records.reduce((sum, r) => sum + (r.hoursWorked ?? 0), 0),
    };
}
