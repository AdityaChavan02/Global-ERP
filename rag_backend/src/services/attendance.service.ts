import { AttendancePenalty } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";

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

/** Mon-Fri dates in the range, inclusive. */
function weekdayDatesInRange(start: Date, end: Date): Date[] {
    return eachDateInclusive(start, end).filter((d) => d.getDay() !== 0 && d.getDay() !== 6);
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
    const shiftStart = await PolicyConfigService.get<string>("attendance.shift.start_time");
    const graceMinutes = await PolicyConfigService.get<number>("attendance.shift.grace_minutes");
    const graceDeadline = new Date(parseShiftTimeOn(punchInAt, shiftStart).getTime() + graceMinutes * 60_000);
    return punchInAt > graceDeadline;
}

/** Were the hours worked below the daily minimum (attendance.shift.min_daily_hours)? */
export async function isShortDay(hoursWorked: number): Promise<boolean> {
    const minDailyHours = await PolicyConfigService.get<number>("attendance.shift.min_daily_hours");
    return hoursWorked < minDailyHours;
}

/** Mon-Fri count from monthStart through today, inclusive. */
function workingDaysSoFar(today: Date): number {
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    let count = 0;
    for (let d = new Date(monthStart); d <= today; d.setDate(d.getDate() + 1)) {
        const day = d.getDay();
        if (day !== 0 && day !== 6) count++;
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

/**
 * Red-day penalty escalation (HRMS spec 5.9-5.11, policy keys
 * attendance.late_escalation.*): the first N red days in a calendar month
 * are free, the next two escalate (day4 -> day4_penalty, day5 ->
 * day5_penalty), and every one after that repeats day6_plus_penalty.
 * Computed from how many red days this employee already has THIS month
 * before today, so it stays correct no matter when in the month punch-out
 * happens.
 */
export async function computePenaltyForRedDay(employeeId: string, today: Date): Promise<AttendancePenalty> {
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
    const isShortHours = await isShortDay(hoursWorked);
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
        targetEmpno: employeeId,
        entityType: "AttendanceRecord",
        entityId: record.id,
        newValue: { punchOut: now, hoursWorked, isRedDay, penalty },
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
export async function getOrgAttendanceOverview() {
    const today = startOfDay(new Date());
    const monthStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const monthDateRange = monthRange(monthStr)!;
    const effectiveEnd = monthDateRange.lte < today ? monthDateRange.lte : today;

    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE" },
        select: { EMPNO: true, name: true, department: true, designation: true, workMode: true },
        orderBy: { name: "asc" },
    });
    if (employees.length === 0) return [];

    const empnos = employees.map((e) => e.EMPNO);

    const users = await prisma.user.findMany({
        where: { employee_id: { in: empnos } },
        select: { employee_id: true, role: true },
    });
    const roleByEmpno = new Map(users.map((u) => [u.employee_id, u.role]));

    const [todayRecords, monthRecords, approvedLeaves, latePenaltyPoints, absentPenaltyPoints, shiftStart] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId: { in: empnos }, date: today } }),
        prisma.attendanceRecord.findMany({ where: { employeeId: { in: empnos }, date: monthDateRange } }),
        prisma.leaveApplication.findMany({
            where: { employeeId: { in: empnos }, status: "APPROVED", startDate: { lte: effectiveEnd }, endDate: { gte: monthDateRange.gte } },
            select: { employeeId: true, startDate: true, endDate: true },
        }),
        PolicyConfigService.get<number>("attendance.compliance.late_penalty_points"),
        PolicyConfigService.get<number>("attendance.compliance.absent_penalty_points"),
        PolicyConfigService.get<string>("attendance.shift.start_time"),
    ]);

    const todayByEmployee = new Map(todayRecords.map((r) => [r.employeeId, r]));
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

    const workingDates = weekdayDatesInRange(monthDateRange.gte, effectiveEnd);

    return employees.map((emp) => {
        const todayRecord = todayByEmployee.get(emp.EMPNO);
        const monthForEmp = monthByEmployee.get(emp.EMPNO) ?? [];
        const presentDatesThisMonth = new Set(monthForEmp.map((r) => toISODateKey(r.date)));
        const leaveDatesThisMonth = leaveDatesByEmployee.get(emp.EMPNO) ?? new Set<string>();
        const lateDaysThisMonth = monthForEmp.filter((r) => r.isLate).length;

        let absentDaysThisMonth = 0;
        for (const d of workingDates) {
            const iso = toISODateKey(d);
            if (presentDatesThisMonth.has(iso) || leaveDatesThisMonth.has(iso)) continue;
            absentDaysThisMonth++;
        }
        const rawScore = 100 - lateDaysThisMonth * latePenaltyPoints - absentDaysThisMonth * absentPenaltyPoints;
        const complianceScore = Math.max(0, Math.min(100, rawScore));

        // Minutes past the shift start time (not the grace deadline) - the
        // figure HR actually wants when they ask "how late were they".
        const isLateToday = todayRecord?.isLate ?? false;
        const lateMinutesToday = isLateToday && todayRecord?.punchIn
            ? Math.max(0, Math.round((todayRecord.punchIn.getTime() - parseShiftTimeOn(todayRecord.punchIn, shiftStart).getTime()) / 60_000))
            : null;
        // Signed minutes vs. shift start (negative = early, 0 = exact, positive
        // = late) - the "Status" column bands on this directly rather than the
        // grace-window isLate flag, so an early arrival reads as green too.
        const minutesFromShiftStart = todayRecord?.punchIn
            ? Math.round((todayRecord.punchIn.getTime() - parseShiftTimeOn(todayRecord.punchIn, shiftStart).getTime()) / 60_000)
            : null;

        return {
            empNo: emp.EMPNO,
            name: emp.name,
            department: emp.department,
            designation: emp.designation,
            workMode: emp.workMode,
            role: roleByEmpno.get(emp.EMPNO) ?? null,
            punchInToday: todayRecord?.punchIn ?? null,
            punchOutToday: todayRecord?.punchOut ?? null,
            attendanceSourceToday: todayRecord?.source ?? null,
            isRedDayToday: todayRecord?.isRedDay ?? false,
            isLateToday,
            lateMinutesToday,
            minutesFromShiftStart,
            redDaysThisMonth: monthForEmp.filter((r) => r.isRedDay).length,
            penaltiesThisMonth: monthForEmp.filter((r) => r.penalty !== "NONE").length,
            lateDaysThisMonth,
            absentDaysThisMonth,
            complianceScore,
        };
    });
}

/**
 * Single-employee compliance computation for one month, used by the F5
 * drawer's detail view and its 6-month trend (looping this per month is
 * fine here - it's bounded to one employee at a time on click, unlike the
 * batched org table above which must avoid an N+1 query per employee).
 * Returns the raw records/leave-date set too so getComplianceDetail can
 * build the calendar heat strip without a second query round-trip.
 */
async function computeEmployeeComplianceForMonth(employeeId: string, monthISO: string) {
    const today = startOfDay(new Date());
    const range = monthRange(monthISO)!;
    const effectiveEnd = range.lte < today ? range.lte : today;

    const [records, approvedLeaves, latePenaltyPoints, absentPenaltyPoints] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId, date: { gte: range.gte, lte: effectiveEnd } } }),
        prisma.leaveApplication.findMany({
            where: { employeeId, status: "APPROVED", startDate: { lte: effectiveEnd }, endDate: { gte: range.gte } },
            select: { startDate: true, endDate: true },
        }),
        PolicyConfigService.get<number>("attendance.compliance.late_penalty_points"),
        PolicyConfigService.get<number>("attendance.compliance.absent_penalty_points"),
    ]);

    const leaveDates = new Set<string>();
    for (const l of approvedLeaves) {
        for (const d of eachDateInclusive(l.startDate, l.endDate)) leaveDates.add(toISODateKey(d));
    }
    const recordsByDate = new Map(records.map((r) => [toISODateKey(r.date), r]));
    const workingDates = effectiveEnd < range.gte ? [] : weekdayDatesInRange(range.gte, effectiveEnd);

    let presentDays = 0;
    let lateDays = 0;
    let absentDays = 0;
    for (const d of workingDates) {
        const iso = toISODateKey(d);
        const rec = recordsByDate.get(iso);
        if (rec) {
            presentDays++;
            if (rec.isLate) lateDays++;
        } else if (!leaveDates.has(iso)) {
            absentDays++;
        }
    }
    const redDays = records.filter((r) => r.isRedDay).length;
    const halfDayPenalties = records.filter((r) => r.penalty === "HALF_DAY").length;
    const fullDayPenalties = records.filter((r) => r.penalty === "FULL_DAY").length;
    const rawScore = 100 - lateDays * latePenaltyPoints - absentDays * absentPenaltyPoints;
    const complianceScore = Math.max(0, Math.min(100, rawScore));

    return {
        month: monthISO,
        rangeStart: range.gte,
        rangeEnd: effectiveEnd,
        complianceScore,
        presentDays,
        lateDays,
        absentDays,
        redDays,
        halfDayPenalties,
        fullDayPenalties,
        recordsByDate,
        leaveDates,
    };
}

/**
 * F5 drawer detail: one employee's full compliance picture for a given
 * month (defaults to the current month) - summary counts, a day-by-day
 * calendar heat strip (every calendar day, not just working days, so the
 * chart reads as a real month grid), a present/late/absent bar-chart
 * dataset, and a 6-month score trend.
 */
export async function getComplianceDetail(employeeId: string, monthISO?: string) {
    const today = startOfDay(new Date());
    const month = monthISO ?? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const current = await computeEmployeeComplianceForMonth(employeeId, month);

    const [y, m] = month.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const heatStrip: { date: string; status: string }[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(y, m - 1, day);
        const iso = toISODateKey(d);
        const dow = d.getDay();
        let status: string;
        if (d > today) status = "FUTURE";
        else if (dow === 0 || dow === 6) status = "WEEKEND";
        else if (current.leaveDates.has(iso)) status = "ON_LEAVE";
        else {
            const rec = current.recordsByDate.get(iso);
            status = !rec ? "ABSENT" : rec.isLate ? "LATE" : "PRESENT";
        }
        heatStrip.push({ date: iso, status });
    }

    const trend: { month: string; score: number }[] = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(y, m - 1 - i, 1);
        const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const c = mStr === month ? current : await computeEmployeeComplianceForMonth(employeeId, mStr);
        trend.push({ month: mStr, score: c.complianceScore });
    }

    return {
        month,
        complianceScore: current.complianceScore,
        presentDays: current.presentDays,
        lateDays: current.lateDays,
        absentDays: current.absentDays,
        redDays: current.redDays,
        halfDayPenalties: current.halfDayPenalties,
        fullDayPenalties: current.fullDayPenalties,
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
        where: { status: "ACTIVE" },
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
