import { companyName } from "../config/companyName";
import { countedOvertime } from "../utils/payrollRules";
import { overtimeMinimumMinutes } from "./policyConfig.service";
import { onePerDay } from "../utils/dayRows";
import { customShiftOf } from "../utils/customShift";
import { managementEmpnos } from "../utils/managementScope";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { ensureHolidaysForYear } from "./holiday.service";
import { isMissingPunchOut, recomputePenalties, monthRangeOf, istDateKey } from "./attendancePenalty.service";
import { markPayrollDirty } from "./payrollRefreshQueue";

export class AttendanceValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AttendanceValidationError";
    }
}

export function startOfDay(d: Date): Date {
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
    return copy;
}

function toISODateKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function eachDateInclusive(start: Date, end: Date): Date[] {
    const dates: Date[] = [];
    const cursor = startOfDay(new Date(start));
    const last = startOfDay(new Date(end));
    while (cursor <= last) {
        dates.push(new Date(cursor));
        cursor.setDate(cursor.getDate() + 1);
    }
    return dates;
}

export async function getOrgWeekOffDays(organizationId: string = DEFAULT_ORG_ID): Promise<number[]> {
    const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { weekOffDays: true },
    });
    return org?.weekOffDays?.length ? org.weekOffDays : [4]; // Default to Thursday (ISO 4)
}

export function isDateWeekOff(d: Date, weekOffDays: number[]): boolean {
    const dow = d.getDay();
    const isoDow = dow === 0 ? 7 : dow; // 1=Mon .. 7=Sun
    return weekOffDays.includes(isoDow);
}

/**
 * Dates in [from, to] that are paid holidays (government or company), as YYYY-MM-DD keys.
 * A holiday is never an absence, so every "absent days" count must skip these.
 */
export async function holidayKeysBetween(from: Date, to: Date): Promise<Set<string>> {
    for (let y = from.getFullYear(); y <= to.getFullYear(); y++) await ensureHolidaysForYear(y);
    const rows = await prisma.holiday.findMany({
        where: { date: { gte: startOfDay(from), lte: new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999) }, type: { in: ["GOVT", "COMPANY"] } },
        select: { date: true },
    });
    return new Set(rows.map((r) => toISODateKey(new Date(r.date))));
}

/** Working dates in the range (excluding weekly-off days, e.g. Thursday), inclusive. */
function workingDatesInRange(start: Date, end: Date, weekOffDays: number[] = [4]): Date[] {
    return eachDateInclusive(start, end).filter((d) => !isDateWeekOff(d, weekOffDays));
}

function parseShiftTimeOn(baseDate: Date, hhmm: string): Date {
    const [h, m] = hhmm.split(":").map(Number);
    const d = new Date(baseDate);
    d.setHours(h, m, 0, 0);
    return d;
}

/**
 * Was the arrival at `punchInAt` late? Late = after the shift start time
 * plus the grace window (policy keys attendance.shift.start_time /
 * attendance.shift.grace_minutes). Shared by the self-service punch-in path
 * and the biometric-device fold (biometricAttendance.service.ts).
 */
export async function isPunchInLate(punchInAt: Date): Promise<boolean> {
    const shiftStart = await PolicyConfigService.get<string>("attendance.shift.start_time") || "09:30";
    const graceMinutes = await PolicyConfigService.get<number>("attendance.shift.grace_minutes") ?? 15;
    const istPunch = new Date(punchInAt.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const punchHour = istPunch.getHours();
    const punchMinute = istPunch.getMinutes();
    const [h, m] = shiftStart.split(":").map(Number);
    return (punchHour * 60 + punchMinute) > (h * 60 + m + graceMinutes);
}

/** Were the hours worked below the daily minimum (attendance.shift.min_daily_hours)? */
export async function isShortDay(hoursWorked: number): Promise<boolean> {
    const minDailyHours = await PolicyConfigService.get<number>("attendance.shift.min_daily_hours");
    return hoursWorked < minDailyHours;
}

/** Scheduled working days count from monthStart through today, inclusive. */
function workingDaysSoFar(today: Date, weekOffDays: number[] = [4]): number {
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    let count = 0;
    for (let d = new Date(monthStart); d <= today; d.setDate(d.getDate() + 1)) {
        if (!isDateWeekOff(d, weekOffDays)) count++;
    }
    return count;
}

/**
 * F3.7 (HRMS spec): if an employee has been late on more than 5% of the
 * month's working days so far, notify them right away rather than waiting
 * for a monthly report. Re-checked on every punch-in but rate-limited to one
 * notification per calendar month via dedupeKey, since the ratio only ever
 * climbs back above the threshold once it's crossed.
 */
async function checkLatenessNonCompliance(employeeId: string, today: Date): Promise<void> {
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const lateDaysThisMonth = await prisma.attendanceRecord.count({
        where: { employeeId, isLate: true, date: { gte: monthStart, lte: today } },
    });
    const workingDays = workingDaysSoFar(today);
    if (workingDays === 0 || lateDaysThisMonth / workingDays <= 0.05) return;

    const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    await NotificationService.send({
        recipientEmployeeId: employeeId,
        type: "attendance_lateness_warning",
        title: "You're arriving late more often than usual",
        body: `You've been late on ${lateDaysThisMonth} of ${workingDays} working day(s) so far this month - more than 5%. Please try to be on time going forward.`,
        relatedEntityType: "AttendanceRecord",
        relatedEntityId: employeeId,
        severity: "warning",
        requiresAction: false,
        dedupeKey: `lateness-warning:${employeeId}:${monthKey}`,
    });
}

export async function punchIn(employeeId: string, now: Date = new Date()) {
    const today = startOfDay(now);

    const existing = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: today } } });
    if (existing?.punchIn) {
        throw new AttendanceValidationError("Already punched in today.");
    }

    const isLate = await isPunchInLate(now);

    const record = await prisma.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId, date: today } },
        create: { employeeId, date: today, punchIn: now, isLate },
        update: { punchIn: now, isLate },
    });

    await AuditService.logAction({
        action: "Punched In",
        moduleName: "HRMS.Attendance",
        recordId: record.id,
        targetEmpno: employeeId,
        entityType: "AttendanceRecord",
        entityId: record.id,
        newValue: { punchIn: now, isLate },
    });

    if (isLate) {
        await checkLatenessNonCompliance(employeeId, today);
    }

    return record;
}


export async function punchOut(employeeId: string, now: Date = new Date()) {
    const today = startOfDay(now);

    const record = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: today } } });
    if (!record || !record.punchIn) {
        throw new AttendanceValidationError("You needs to punch in before punching out.");
    }
    if (record.punchOut) {
        throw new AttendanceValidationError("Already punched out today.");
    }

    const hoursWorked = (now.getTime() - record.punchIn.getTime()) / (1000 * 60 * 60);
    const isShortHours = await isShortDay(hoursWorked);
    // Policy confirmed: attendance.late_escalation.counts_all_red_days is a
    // single combined tally (late OR short hours), not two separate ones.
    const isRedDay = record.isLate || isShortHours;

    const updated = await prisma.attendanceRecord.update({
        where: { id: record.id },
        data: { punchOut: now, hoursWorked, isShortHours, isRedDay },
    });
    await recomputePenalties([employeeId], monthRangeOf(today));
    markPayrollDirty([employeeId], today);

    await AuditService.logAction({
        action: "Punched Out",
        moduleName: "HRMS.Attendance",
        recordId: record.id,
        targetEmpno: employeeId,
        entityType: "AttendanceRecord",
        entityId: record.id,
        newValue: { punchOut: now, hoursWorked, isRedDay },
    });

    return updated;
}

function monthRange(month?: string): { gte: Date; lte: Date } | undefined {
    if (!month) return undefined;
    const [y, m] = month.split("-").map(Number);
    return { gte: new Date(y, m - 1, 1), lte: new Date(y, m, 0, 23, 59, 59, 999) };
}

function explicitRange(from?: string, to?: string): { gte: Date; lte: Date } | undefined {
    if (!from || !to) return undefined;
    const gte = new Date(from);
    gte.setHours(0, 0, 0, 0);
    const lte = new Date(to);
    lte.setHours(23, 59, 59, 999);
    return { gte, lte };
}

export async function listAttendance(employeeId: string, opts?: { month?: string; from?: string; to?: string }) {
    const dateRange = explicitRange(opts?.from, opts?.to) ?? monthRange(opts?.month);
    const records = await prisma.attendanceRecord.findMany({
        where: { employeeId, ...(dateRange ? { date: dateRange } : {}) },
        orderBy: { date: "desc" },
    });
    return withPunchSource(employeeId, records);
}

/** Says where each in and out was punched: on the office device, or with the phone. Nothing is guessed: a time that
 *  was typed in by a correction matches no punch and carries no label. */
export async function withPunchSource<T extends { date?: Date; punchIn: Date | null; punchOut: Date | null; punchIn2?: Date | null; punchOut2?: Date | null }>(employeeId: string, records: T[]) {
    const shiftKindOf = (r: T): "Day" | "Night" | "Day + Night" | null => {
        if (!r.punchIn) return null;
        if (r.punchIn2) return "Day + Night";
        const mins = Number(r.punchIn.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).slice(0, 2)) * 60;
        return mins >= 15 * 60 ? "Night" : "Day";
    };
    const times = records.flatMap((r) => [r.punchIn, r.punchOut]).filter((t): t is Date => !!t);
    if (!times.length) return records.map((r) => ({ ...r, inVia: null as string | null, outVia: null as string | null, shiftKind: shiftKindOf(r) }));
    const punches = await prisma.biometricPunch.findMany({ where: { employeeId, punchAt: { in: times } }, select: { punchAt: true, deviceSerial: true } });
    const via = new Map(punches.map((p) => [p.punchAt.getTime(), p.deviceSerial === "PHONE" ? "Phone" : "Device"]));
    // A time that came from an approved correction says so, and who made it and when.
    const regs = await prisma.attendanceRegularisation.findMany({
        where: { employeeId, status: "APPROVED", OR: [{ requestedPunchIn: { in: times } }, { requestedPunchOut: { in: times } }] },
        select: { requestedPunchIn: true, requestedPunchOut: true, approverEmpno: true, decidedAt: true, createdAt: true, raisedBy: true },
        orderBy: { createdAt: "asc" },
    });
    const byEmp = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(regs.flatMap((r) => [r.approverEmpno, r.raisedBy]).filter((x): x is string => !!x))] } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name ?? e.EMPNO]));
    const fixed = new Map<number, string>();
    for (const r of regs) {
        const who = byEmp.get(r.approverEmpno ?? "") ?? byEmp.get(r.raisedBy ?? "") ?? "HR";
        const when = (r.decidedAt ?? r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
        const label = `Regularised by ${who}, ${when}`;
        if (r.requestedPunchIn) fixed.set(r.requestedPunchIn.getTime(), label);
        if (r.requestedPunchOut) fixed.set(r.requestedPunchOut.getTime(), label);
        // The out time of a night shift may have been moved to the next morning when it was saved.
        if (r.requestedPunchOut) fixed.set(r.requestedPunchOut.getTime() + 24 * 3_600_000, label);
    }
    const labelOf = (t: Date | null) => (t ? fixed.get(t.getTime()) ?? via.get(t.getTime()) ?? null : null);
    return records.map((r) => ({ ...r, inVia: labelOf(r.punchIn), outVia: labelOf(r.punchOut), shiftKind: shiftKindOf(r) }));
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

/**
 * Org-wide attendance overview for HR/Admin: every active employee's
 * today's punch status, this month's red-day/penalty count so far, and a
 * F5 compliance score (100 minus a per-late-day penalty minus a
 * per-absent-day penalty - see policyConfig.service.ts). A browse/report
 * view, deliberately with no punch in/out control here - that's the
 * individual employee's own action on their own page. Batched across every
 * employee in a handful of queries rather than looping per-employee (see
 * computeEmployeeComplianceForMonth below for the single-employee version
 * used by the drawer detail/trend, where the query count doesn't matter).
 */
export async function getOrgAttendanceOverview(dateParam?: string) {
    const today = startOfDay(new Date());
    const targetDate = dateParam ? startOfDay(new Date(dateParam)) : today;
    const monthStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}`;
    const monthDateRange = monthRange(monthStr)!;
    const effectiveEnd = monthDateRange.lte < today ? monthDateRange.lte : today;
    const weekOffDays = await getOrgWeekOffDays();

    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE", EMPNO: { notIn: await managementEmpnos() } },
        select: {
            EMPNO: true,
            name: true,
            department: true,
            designation: true,
            workMode: true,
            employmentType: true,
            employeeClass: true, customShiftStart: true, customShiftEnd: true,
            contractorId: true,
            dateOfJoining: true,
            contractor: { select: { id: true, name: true } },
        },
        orderBy: [{ contractorId: "asc" }, { name: "asc" }],
    });
    if (employees.length === 0) return [];

    const empnos = employees.map((e) => e.EMPNO);

    const users = await prisma.user.findMany({
        where: { employee_id: { in: empnos } },
        select: { employee_id: true, role: true },
    });
    const roleByEmpno = new Map(users.map((u) => [u.employee_id, u.role]));

    // Latest day each person was punched in, ever: contractors with no punch for a month are shown apart.
    const lastPunches = await prisma.attendanceRecord.groupBy({
        by: ["employeeId"],
        where: { employeeId: { in: empnos }, punchIn: { not: null } },
        _max: { date: true },
    });
    const lastPunchByEmp = new Map(lastPunches.map((p) => [p.employeeId, p._max.date]));

    const [targetRecords, monthRecords, approvedLeaves, latePenaltyPoints, absentPenaltyPoints, shiftStart] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId: { in: empnos }, date: targetDate } }),
        prisma.attendanceRecord.findMany({ where: { employeeId: { in: empnos }, date: monthDateRange } }),
        prisma.leaveApplication.findMany({
            where: { employeeId: { in: empnos }, status: "APPROVED", startDate: { lte: effectiveEnd }, endDate: { gte: monthDateRange.gte } },
            select: { employeeId: true, startDate: true, endDate: true },
        }),
        PolicyConfigService.get<number>("attendance.compliance.late_penalty_points"),
        PolicyConfigService.get<number>("attendance.compliance.absent_penalty_points"),
        PolicyConfigService.get<string>("attendance.shift.start_time"),
    ]);

    const targetByEmployee = new Map(targetRecords.map((r) => [r.employeeId, r]));
    // Whether each of the day's times was punched with a phone or on the office device.
    const dayTimes = targetRecords.flatMap((r) => [r.punchIn, r.punchOut]).filter((t): t is Date => !!t);
    const viaToday = new Map<string, string>((dayTimes.length ? await prisma.biometricPunch.findMany({ where: { employeeId: { in: empnos }, punchAt: { in: dayTimes } }, select: { employeeId: true, punchAt: true, deviceSerial: true } }) : []).map((p) => [`${p.employeeId}|${p.punchAt.getTime()}`, p.deviceSerial === "PHONE" ? "Phone" : "Device"]));
    if (dayTimes.length) {
        const regs = await prisma.attendanceRegularisation.findMany({
            where: { employeeId: { in: empnos }, status: "APPROVED", OR: [{ requestedPunchIn: { in: dayTimes } }, { requestedPunchOut: { in: dayTimes } }] },
            select: { employeeId: true, requestedPunchIn: true, requestedPunchOut: true, approverEmpno: true, raisedBy: true, decidedAt: true, createdAt: true },
        });
        const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(regs.flatMap((r) => [r.approverEmpno, r.raisedBy]).filter((x): x is string => !!x))] } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name ?? e.EMPNO]));
        for (const r of regs) {
            const label = `Regularised by ${names.get(r.approverEmpno ?? "") ?? names.get(r.raisedBy ?? "") ?? "HR"}, ${(r.decidedAt ?? r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}`;
            for (const t of [r.requestedPunchIn, r.requestedPunchOut]) if (t) viaToday.set(`${r.employeeId}|${t.getTime()}`, label);
            if (r.requestedPunchOut) viaToday.set(`${r.employeeId}|${r.requestedPunchOut.getTime() + 24 * 3_600_000}`, label);
        }
    }
    const monthByEmployee = new Map<string, typeof monthRecords>();
    for (const r of monthRecords) {
        if (!monthByEmployee.has(r.employeeId)) monthByEmployee.set(r.employeeId, []);
        monthByEmployee.get(r.employeeId)!.push(r);
    }

    const leaveDatesByEmployee = new Map<string, Set<string>>();
    for (const l of approvedLeaves) {
        const set = leaveDatesByEmployee.get(l.employeeId) ?? new Set<string>();
        for (const d of eachDateInclusive(l.startDate, l.endDate)) set.add(toISODateKey(d));
        leaveDatesByEmployee.set(l.employeeId, set);
    }

    const workingDates = workingDatesInRange(monthDateRange.gte, effectiveEnd, weekOffDays);
    const holidayKeys = await holidayKeysBetween(monthDateRange.gte, effectiveEnd);

    return employees.map((emp) => {
        const targetRecord = targetByEmployee.get(emp.EMPNO);
        const monthForEmp = monthByEmployee.get(emp.EMPNO) ?? [];
        const presentDatesThisMonth = new Set(monthForEmp.map((r) => toISODateKey(r.date)));
        const leaveDatesThisMonth = leaveDatesByEmployee.get(emp.EMPNO) ?? new Set<string>();
        const lateDaysThisMonth = monthForEmp.filter((r) => r.isLate).length;

        let absentDaysThisMonth = 0;
        const joinedOn = emp.dateOfJoining ? toISODateKey(new Date(emp.dateOfJoining)) : null;
        for (const d of workingDates) {
            const iso = toISODateKey(d);
            if (presentDatesThisMonth.has(iso) || leaveDatesThisMonth.has(iso)) continue;
            if (holidayKeys.has(iso) || (joinedOn && iso < joinedOn)) continue; // not an absence
            absentDaysThisMonth++;
        }
        const rawScore = 100 - lateDaysThisMonth * latePenaltyPoints - absentDaysThisMonth * absentPenaltyPoints;
        const complianceScore = Math.max(0, Math.min(100, rawScore));

        const isContractor = Boolean(emp.contractorId || emp.employmentType === "CONTRACTOR_LABOR");
        const empClass = emp.employeeClass;
        const designationLower = (emp.designation || "").toLowerCase();
        const isHeadOrManager = designationLower.includes("head") ||
                                designationLower.includes("incharge") ||
                                designationLower.includes("manager") ||
                                designationLower.includes("director") ||
                                designationLower.includes("engineer");

        let empShiftStart = "09:30";
        const customShift = customShiftOf(emp);
        if (customShift) {
            empShiftStart = customShift.startTime;
        } else if (empClass === "OFFICE_STAFF" || (!isContractor && isHeadOrManager && empClass !== "OPERATOR")) {
            empShiftStart = "09:30";
        } else if (empClass === "HOUSEKEEPING" || designationLower.includes("housekeeping")) {
            empShiftStart = "08:00";
        } else if (empClass === "OPERATOR" || isContractor || ["Laser", "Machine Shop", "Lab"].includes(emp.department ?? "")) {
            if (targetRecord?.punchIn) {
                const istDate = new Date(targetRecord.punchIn.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
                const h = istDate.getHours();
                empShiftStart = (h >= 17 || h < 5) ? "20:00" : "08:00";
            } else {
                empShiftStart = "08:00";
            }
        } else {
            empShiftStart = shiftStart || "09:30";
        }

        let minutesFromShiftStart: number | null = null;
        if (targetRecord?.punchIn) {
            const istDate = new Date(targetRecord.punchIn.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
            const punchHours = istDate.getHours();
            const punchMinutes = istDate.getMinutes();

            const [sHours, sMinutes] = empShiftStart.split(":").map(Number);
            let punchTotalMin = punchHours * 60 + punchMinutes;
            const shiftTotalMin = sHours * 60 + sMinutes;

            if (empShiftStart === "20:00" && punchHours < 12) {
                punchTotalMin += 24 * 60;
            }

            minutesFromShiftStart = punchTotalMin - shiftTotalMin;
        }

        // 15-minute grace period: arriving on or before shiftStart + 15 min is NEVER late!
        const isLateToday = minutesFromShiftStart !== null ? minutesFromShiftStart > 15 : false;
        const lateMinutesToday = isLateToday && minutesFromShiftStart !== null
            ? minutesFromShiftStart
            : null;

        const contractorName = emp.contractor?.name ?? (emp.contractorId ? "Contractor" : null);
        const companyGroup = isContractor ? (contractorName ?? "Contractors") : `${companyName}`;

        return {
            empNo: emp.EMPNO,
            name: emp.name,
            department: emp.department,
            designation: emp.designation,
            workMode: emp.workMode,
            employmentType: emp.employmentType,
            contractorId: emp.contractorId,
            contractorName,
            isContractor,
            companyGroup,
            role: roleByEmpno.get(emp.EMPNO) ?? null,
            lastPunchDate: lastPunchByEmp.get(emp.EMPNO) ? istDateKey(lastPunchByEmp.get(emp.EMPNO)!) : null,
            punchInToday: targetRecord?.punchIn ?? null,
            punchOutToday: targetRecord?.punchOut ?? null,
            inViaToday: targetRecord?.punchIn ? viaToday.get(`${emp.EMPNO}|${targetRecord.punchIn.getTime()}`) ?? null : null,
            outViaToday: targetRecord?.punchOut ? viaToday.get(`${emp.EMPNO}|${targetRecord.punchOut.getTime()}`) ?? null : null,
            punchIn2Today: (targetRecord as any)?.punchIn2 ?? null,
            punchOut2Today: (targetRecord as any)?.punchOut2 ?? null,
            hoursWorkedToday: targetRecord?.hoursWorked ?? null,
            attendanceSourceToday: targetRecord?.source ?? null,
            isRedDayToday: targetRecord?.isRedDay ?? false,
            isLateToday,
            lateMinutesToday,
            minutesFromShiftStart,
            redDaysThisMonth: monthForEmp.filter((r) => r.isRedDay).length,
            penaltiesThisMonth: monthForEmp.filter((r) => r.penalty !== "NONE").length,
            lateDaysThisMonth,
            absentDaysThisMonth,
            complianceScore,
            targetDate: toISODateKey(targetDate),
        };
    });
}

/**
 * Single-employee compliance computation for one month, used by the F5
 * drawer's detail view and its 6-month trend.
 */
async function computeEmployeeComplianceForMonth(employeeId: string, monthISO: string) {
    const today = startOfDay(new Date());
    const range = monthRange(monthISO)!;
    const effectiveEnd = range.lte < today ? range.lte : today;
    const weekOffDays = await getOrgWeekOffDays();

    const [records, approvedLeaves, latePenaltyPoints, absentPenaltyPoints] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId, date: { gte: range.gte, lte: effectiveEnd } } }),
        prisma.leaveApplication.findMany({
            where: { employeeId, status: "APPROVED", startDate: { lte: effectiveEnd }, endDate: { gte: range.gte } },
            select: { startDate: true, endDate: true, leaveType: true },
        }),
        PolicyConfigService.get<number>("attendance.compliance.late_penalty_points"),
        PolicyConfigService.get<number>("attendance.compliance.absent_penalty_points"),
    ]);

    const leaveDates = new Set<string>();
    const unpaidLeaveDates = new Set<string>();
    for (const l of approvedLeaves) {
        for (const d of eachDateInclusive(l.startDate, l.endDate)) { leaveDates.add(toISODateKey(d)); if (l.leaveType === "UNPAID") unpaidLeaveDates.add(toISODateKey(d)); }
    }
    const recordsByDate = new Map(onePerDay(records).map((r) => [toISODateKey(r.date), r]));
    const workingDates = effectiveEnd < range.gte ? [] : workingDatesInRange(range.gte, effectiveEnd, weekOffDays);
    const holidayKeys = effectiveEnd < range.gte ? new Set<string>() : await holidayKeysBetween(range.gte, effectiveEnd);
    const empRow = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { dateOfJoining: true } });
    const joinedOn = empRow?.dateOfJoining ? toISODateKey(new Date(empRow.dateOfJoining)) : null;

    let presentDays = 0;
    let lateDays = 0;
    let graceLateDays = 0; // late, but one of the free lates of the month: nothing was cut
    let shortLeaveDays = 0; // short day forgiven as a short leave
    let absentDays = 0;
    for (const rec of records) {
        if (rec.punchIn) {
            presentDays++;
            if (rec.isLate) { lateDays++; if (rec.penalty === "NONE") graceLateDays++; }
            else if (rec.isShortHours && rec.penalty === "NONE") shortLeaveDays++;
        }
    }
    for (const d of workingDates) {
        const iso = toISODateKey(d);
        const rec = recordsByDate.get(iso);
        if (holidayKeys.has(iso) || (joinedOn && iso < joinedOn)) continue; // a holiday or pre-joining day is not an absence
        if (!rec && !leaveDates.has(iso)) {
            absentDays++;
        }
    }
    const redDays = records.filter((r) => r.isRedDay).length;
    const halfDayPenalties = records.filter((r) => r.penalty === "HALF_DAY").length;
    const fullDayPenalties = records.filter((r) => r.penalty === "FULL_DAY").length;
    // Grace lates are not counted against the person: only lates that cost a half day lower the score.
    const rawScore = 100 - (lateDays - graceLateDays) * latePenaltyPoints - absentDays * absentPenaltyPoints;
    const complianceScore = Math.max(0, Math.min(100, rawScore));

    return {
        month: monthISO,
        rangeStart: range.gte,
        rangeEnd: effectiveEnd,
        complianceScore,
        graceLateDays,
        shortLeaveDays,
        presentDays,
        lateDays,
        absentDays,
        redDays,
        halfDayPenalties,
        fullDayPenalties,
        recordsByDate,
        leaveDates,
        unpaidLeaveDates,
        holidayKeys,
        joinedOn,
    };
}

/**
 * F5 drawer detail: one employee's full compliance picture for a given
 * month and timeframe (defaults to 6 months).
 */
export async function getComplianceDetail(employeeId: string, monthISO?: string, timeframe: string = "6month") {
    const today = startOfDay(new Date());
    const month = monthISO ?? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const current = await computeEmployeeComplianceForMonth(employeeId, month);
    const weekOffDays = await getOrgWeekOffDays();

    const todayRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_date: { employeeId, date: today } },
    });

    const [y, m] = month.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const sources = new Map((await withPunchSource(employeeId, [...current.recordsByDate.values()])).map((r) => [r.id, r]));
    const heatStrip: { date: string; status: string; shiftKind?: string | null; shiftReview?: string | null; reviewNote?: string | null; inVia?: string | null; outVia?: string | null; punchIn?: string | null; punchOut?: string | null; punchIn2?: string | null; punchOut2?: string | null; hoursWorked?: number | null; isLate?: boolean; penalty?: string }[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(y, m - 1, day);
        const iso = toISODateKey(d);
        const dow = d.getDay();
        const isoDow = dow === 0 ? 7 : dow;
        const isWeekOff = weekOffDays.includes(isoDow);
        const rec = current.recordsByDate.get(iso);

        let status: string;
        if (d > today) {
            status = "FUTURE";
        } else if (current.joinedOn && iso < current.joinedOn) {
            status = "FUTURE"; // before joining: nothing to show
        } else if (rec && (rec.punchIn || rec.punchOut)) {
            // A day with only a way-out scan was worked: it is not an absence (the missing way in counts as late).
            // A late that cost nothing is a grace late; a short day forgiven is a short leave.
            if (rec.penalty !== "NONE" && isMissingPunchOut({ ...rec, date: d })) status = "NO_PUNCH_OUT";
            else if (rec.isLate) status = rec.penalty !== "NONE" ? "LATE" : "GRACE_LATE";
            else if (rec.isShortHours) status = rec.penalty !== "NONE" ? "LATE" : "SHORT_LEAVE";
            else status = "PRESENT";
        } else if (isWeekOff) {
            status = "WEEKEND";
        } else if (current.holidayKeys.has(iso)) {
            status = "HOLIDAY";
        } else if (current.leaveDates.has(iso)) {
            status = current.unpaidLeaveDates.has(iso) ? "ON_LEAVE_UNPAID" : "ON_LEAVE";
        } else {
            status = "ABSENT";
        }

        heatStrip.push({
            date: iso,
            status,
            shiftKind: rec ? sources.get(rec.id)?.shiftKind ?? null : null,
            shiftReview: rec?.needsReview && rec.reviewReason?.includes("shift not confirmed") ? (/read as a (day|night)/.exec(rec.reviewReason)?.[1] ?? "day") : null,
            reviewNote: rec?.needsReview ? rec.reviewReason : null,
            inVia: rec ? sources.get(rec.id)?.inVia ?? null : null,
            outVia: rec ? sources.get(rec.id)?.outVia ?? null : null,
            punchIn: rec?.punchIn?.toISOString() ?? null,
            punchOut: rec?.punchOut?.toISOString() ?? null,
            punchIn2: (rec as any)?.punchIn2?.toISOString() ?? null,
            punchOut2: (rec as any)?.punchOut2?.toISOString() ?? null,
            hoursWorked: rec?.hoursWorked ?? null,
            isLate: rec?.isLate ?? false,
            penalty: rec?.penalty ?? "NONE",
        });
    }

    // A weekly off or holiday between two absences is not paid (sandwich rule). The monthly register decides which, so
    // the calendar and the pay always agree.
    const { buildMonthlyRegister } = await import("./attendanceRegister.service");
    const cells = (await buildMonthlyRegister({ year: y, month: m, empnos: [employeeId] })).rows[0]?.cells ?? [];
    cells.forEach((cell, i) => {
        // Contract workers have their own holidays, so their calendar follows the register.
        if (cell.noPay && cell.code === "WO" && heatStrip[i]?.status === "HOLIDAY") heatStrip[i].status = "WEEKEND";
        else if (cell.code === "PH" && heatStrip[i] && (heatStrip[i].status === "WEEKEND" || heatStrip[i].status === "ABSENT")) heatStrip[i].status = "HOLIDAY";
        else if (cell.code === "A" && heatStrip[i]?.status === "HOLIDAY") heatStrip[i].status = "ABSENT";
        if (cell.unpaidOff && heatStrip[i] && (heatStrip[i].status === "WEEKEND" || heatStrip[i].status === "HOLIDAY")) heatStrip[i].status = "OFF_UNPAID";
    });

    // Determine number of trend intervals from timeframe
    let trendMonths = 6;
    if (timeframe === "week" || timeframe === "month") trendMonths = 1;
    else if (timeframe === "quarter") trendMonths = 3;
    else if (timeframe === "6month") trendMonths = 6;
    else if (timeframe === "year") trendMonths = 12;
    else if (timeframe === "3year") trendMonths = 36;
    else if (timeframe === "5year") trendMonths = 60;
    else if (timeframe === "7year") trendMonths = 84;
    else if (timeframe === "10year") trendMonths = 120;
    else if (timeframe === "max") trendMonths = 120;

    const trend: { month: string; score: number }[] = [];
    const step = trendMonths > 12 ? Math.ceil(trendMonths / 12) : 1;
    for (let i = trendMonths - 1; i >= 0; i -= step) {
        const d = new Date(y, m - 1 - i, 1);
        const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const c = mStr === month ? current : await computeEmployeeComplianceForMonth(employeeId, mStr);
        trend.push({ month: mStr, score: c.complianceScore });
    }

    // Timeframe overall compliance score
    const avgScore = trend.length > 0 ? Math.round(trend.reduce((acc, t) => acc + t.score, 0) / trend.length) : current.complianceScore;

    return {
        month,
        timeframe,
        complianceScore: current.complianceScore,
        timeframeComplianceScore: avgScore,
        presentDays: current.presentDays,
        lateDays: current.lateDays,
        graceLateDays: current.graceLateDays,
        shortLeaveDays: current.shortLeaveDays,
        absentDays: current.absentDays,
        redDays: current.redDays,
        halfDayPenalties: current.halfDayPenalties,
        fullDayPenalties: current.fullDayPenalties,
        todayPunchIn: todayRecord?.punchIn?.toISOString() ?? null,
        todayPunchOut: todayRecord?.punchOut?.toISOString() ?? null,
        todayHoursWorked: todayRecord?.hoursWorked ?? null,
        heatStrip,
        barCounts: { present: current.presentDays, late: current.lateDays, absent: current.absentDays },
        trend,
    };
}

/**
 * Org-wide "HR attendance dashboard" summary: today's present/absent/
 * on-leave/late-arrival/early-out counts, a 30-day late-comers leaderboard,
 * headcount by gender, and who's absent today. Everything is derived from
 * AttendanceRecord + LeaveApplication + Employee - no separate approval
 * concept exists for attendance itself (unlike leave/comp-off), so there is
 * deliberately no "pending attendance approvals" figure here.
 */
export async function getOrgDashboardStats() {
    const today = startOfDay(new Date());
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE", EMPNO: { notIn: await managementEmpnos() } },
        select: { EMPNO: true, name: true, department: true, gender: true },
    });
    const empnos = employees.map((e) => e.EMPNO);
    const total = employees.length;

    const [todayRecords, onLeaveToday, last30DaysRecords, shiftEndTime] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId: { in: empnos }, date: today } }),
        prisma.leaveApplication.findMany({
            where: { employeeId: { in: empnos }, status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
            select: { employeeId: true },
        }),
        prisma.attendanceRecord.findMany({
            where: { employeeId: { in: empnos }, date: { gte: thirtyDaysAgo, lte: today }, isLate: true },
            select: { employeeId: true },
        }),
        PolicyConfigService.get<string>("attendance.shift.end_time"),
    ]);

    const onLeaveEmpnos = new Set(onLeaveToday.map((l) => l.employeeId));
    const todayByEmployee = new Map(todayRecords.map((r) => [r.employeeId, r]));

    const [shiftEndH, shiftEndM] = shiftEndTime.split(":").map(Number);
    let present = 0;
    let onLeave = 0;
    let lateArrivals = 0;
    let earlyOut = 0;
    const absentToday: { empNo: string; name: string; department: string | null }[] = [];

    for (const emp of employees) {
        const record = todayByEmployee.get(emp.EMPNO);
        if (onLeaveEmpnos.has(emp.EMPNO)) {
            onLeave++;
            continue;
        }
        if (record?.punchIn) {
            present++;
            if (record.isLate) lateArrivals++;
            if (record.punchOut) {
                const shiftEnd = new Date(record.punchOut);
                shiftEnd.setHours(shiftEndH, shiftEndM, 0, 0);
                if (record.punchOut < shiftEnd) earlyOut++;
            }
        } else {
            absentToday.push({ empNo: emp.EMPNO, name: emp.name, department: emp.department });
        }
    }
    const absent = absentToday.length;

    const lateCountByEmployee = new Map<string, number>();
    for (const r of last30DaysRecords) {
        lateCountByEmployee.set(r.employeeId, (lateCountByEmployee.get(r.employeeId) ?? 0) + 1);
    }
    const employeeByEmpno = new Map(employees.map((e) => [e.EMPNO, e]));
    const lateComers = [...lateCountByEmployee.entries()]
        .map(([empNo, count]) => ({ empNo, name: employeeByEmpno.get(empNo)?.name ?? empNo, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    const headcountByGender = { MALE: 0, FEMALE: 0, OTHER: 0, UNSPECIFIED: 0 };
    for (const e of employees) {
        if (e.gender === "MALE") headcountByGender.MALE++;
        else if (e.gender === "FEMALE") headcountByGender.FEMALE++;
        else if (e.gender === "OTHER") headcountByGender.OTHER++;
        else headcountByGender.UNSPECIFIED++;
    }

    return {
        total,
        present,
        absent,
        onLeave,
        lateArrivals,
        earlyOut,
        lateComers,
        headcountByGender,
        absentToday: absentToday.slice(0, 10),
    };
}

export async function exportAttendanceRecords(params: {
    from: string;
    to: string;
    companies?: string[];
    employeeId?: string;
}) {
    const fromDate = startOfDay(new Date(params.from));
    const toDate = startOfDay(new Date(params.to));
    const whereEmp: any = { status: "ACTIVE" };
    whereEmp.EMPNO = params.employeeId ? params.employeeId : { notIn: await managementEmpnos() };
    const employees = await prisma.employee.findMany({
        where: whereEmp,
        select: {
            EMPNO: true,
            name: true,
            department: true,
            designation: true,
            employmentType: true,
            contractorId: true,
            overtimeEligible: true,
            shiftPattern: true,
            contractor: { select: { id: true, name: true } },
        },
        orderBy: [{ contractorId: "asc" }, { name: "asc" }],
    });

    const filteredEmployees = employees.filter((emp) => {
        if (!params.companies || params.companies.length === 0 || params.companies.includes("all")) return true;
        const cName = emp.contractor?.name?.toLowerCase() ?? "";
        const isSukhakarta = !emp.contractorId && emp.employmentType !== "CONTRACTOR_LABOR";
        if (params.companies.includes("sukhakarta") && isSukhakarta) return true;
        if (params.companies.includes("swami") && cName.includes("swami")) return true;
        if (params.companies.includes("shivanya") && cName.includes("shivanya")) return true;
        if (params.companies.includes("contractors") && (emp.contractorId || emp.employmentType === "CONTRACTOR_LABOR")) return true;
        return false;
    });

    const empIds = filteredEmployees.map((e) => e.EMPNO);
    const empMap = new Map(filteredEmployees.map((e) => [e.EMPNO, e]));

    const records = await prisma.attendanceRecord.findMany({
        where: {
            employeeId: { in: empIds },
            date: { gte: fromDate, lte: toDate },
        },
        include: { shiftProfile: true },
        orderBy: [{ date: "asc" }, { employeeId: "asc" }],
    });

    const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const otMinimum = await overtimeMinimumMinutes();

    return onePerDay(records).map((r) => {
        const emp = empMap.get(r.employeeId);
        const d = new Date(r.date);
        const dayName = DAY_NAMES[d.getDay()];
        const dateStr = `${toISODateKey(d)} (${dayName})`;
        const company = emp?.contractor?.name ?? `${companyName}`;

        let status = "ABSENT";
        if (r.punchIn) {
            status = r.isLate ? "LATE" : "PRESENT";
        }

        return {
            employeeId: r.employeeId,
            employeeName: emp?.name ?? r.employeeId,
            department: emp?.department ?? "-",
            company,
            employmentType: emp?.employmentType ?? "PERMANENT",
            date: dateStr,
            rawDate: toISODateKey(d),
            dayOfWeek: dayName,
            punchIn: r.punchIn?.toISOString() ?? null,
            punchOut: r.punchOut?.toISOString() ?? null,
            punchIn2: (r as any).punchIn2?.toISOString() ?? null,
            punchOut2: (r as any).punchOut2?.toISOString() ?? null,
            hoursWorked: r.hoursWorked,
            // Contract workers: beyond 8 hours. Staff: only those switched on for overtime in Employee Master.
            overtimeHours: emp?.contractorId || emp?.employmentType === "CONTRACTOR_LABOR"
                ? countedOvertime(Math.max(0, (r.hoursWorked ?? 0) - 8), otMinimum)
                : emp?.overtimeEligible || emp?.shiftPattern === "DOUBLE" ? countedOvertime(r.overtimeHours ?? 0, otMinimum) : 0,
            isLate: r.isLate,
            isShortHours: r.isShortHours,
            isRedDay: r.isRedDay,
            penalty: r.penalty,
            status,
            shiftName: r.shiftProfile?.name ?? "Default",
        };
    });
}
