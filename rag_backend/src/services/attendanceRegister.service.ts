import { companyName } from "../config/companyName";
import { applySheet, monthKey, reconciledMonths } from "./reconciledMonths.service";
import { managementEmpnos } from "../utils/managementScope";
import prisma from "../prisma/client";
import {
    classifyDay,
    summariseCells,
    DayCell,
    DAY_NAMES,
    applySandwichRule,
    SECOND_HALF_LATE_MINUTES,
    SECOND_SESSION_CUTOFF,
    PenaltyKind,
    RegisterTotals,
} from "../utils/attendanceRegisterCore";
import { parseFullOvertimeDays } from "../utils/payrollRules";
import { getOrgWeekOffDays, isDateWeekOff } from "./attendance.service";
import { istMinutesOf } from "../utils/attendancePenaltyRules";
import { PolicyConfigService } from "./policyConfig.service";
import { birthMonthDay } from "../utils/birthday";
import { ensureHolidaysForYear } from "./holiday.service";
import { onePerDay } from "../utils/dayRows";
import { ARREAR_REQUESTS_FROM } from "../utils/weeklyOffWork";
import { contractorPaidHoliday, isDiwaliHoliday, diwaliAttendance, needsDiwaliAttendance, DiwaliAttendance } from "../utils/contractorHolidays";

export interface RegisterDay {
    key: string; // YYYY-MM-DD
    day: number;
    month: number;
    dow: number; // 0 = Sunday
    dowName: string;
    isWeeklyOff: boolean;
    holidayName: string | null;
}

export interface RegisterRow {
    empNo: string;
    empCode: number | string;
    name: string;
    company: string;
    companyKey: string;
    department: string;
    designation: string;
    /** Contract worker: own holiday list, no paid weekly off. */
    contract?: boolean;
    /** Contract workers, in a month with Diwali: attendance that decides whether Diwali is paid. */
    diwali?: DiwaliAttendance;
    cells: DayCell[];
    totals: RegisterTotals;
}

export interface MonthlyRegister {
    year: number;
    month: number; // 1-12
    daysInMonth: number;
    label: string; // "AUGUST 2026"
    days: RegisterDay[];
    rows: RegisterRow[];
}

export interface RegisterQuery {
    year: number;
    month: number;
    /** Restrict to these employees (manager/self scoping). */
    empnos?: string[];
    /** sukhakarta | swami | shivanya | contractors | all */
    companies?: string[];
    department?: string;
    /** "Now" - injectable for tests. */
    today?: Date;
}

const MONTH_NAMES = [
    "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
    "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

const key = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function companyOf(emp: {
    contractorId: string | null;
    employmentType: string;
    contractor?: { name: string } | null;
}): { key: string; label: string } {
    const cName = emp.contractor?.name ?? "";
    const lower = cName.toLowerCase();
    if (!emp.contractorId && emp.employmentType !== "CONTRACTOR_LABOR") {
        return { key: "sukhakarta", label: `${companyName}` };
    }
    if (lower.includes("swami")) return { key: "swami", label: cName };
    if (lower.includes("shivanya")) return { key: "shivanya", label: cName };
    return { key: "contractors", label: cName || "Contractor" };
}

function empCodeOf(empNo: string): number | string {
    const digits = empNo.replace(/\D/g, "");
    return digits ? Number(digits) : empNo;
}

export async function buildMonthlyRegister(q: RegisterQuery): Promise<MonthlyRegister> {
    const { year, month } = q;
    const today = q.today ?? new Date();
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month - 1, daysInMonth, 23, 59, 59, 999);

    // Days either side of the month are looked at too, so the weekly-off / holiday sandwich rule
    // works at month ends (a Thursday on the 1st depends on the 30th of the month before).
    const PAD = 7;
    const padStart = new Date(year, month - 1, 1 - PAD);
    const padEnd = new Date(year, month - 1, daysInMonth + PAD, 23, 59, 59, 999);
    for (const y of new Set([padStart.getFullYear(), year, padEnd.getFullYear()])) await ensureHolidaysForYear(y);

    const [weekOffDays, holidayRows] = await Promise.all([
        getOrgWeekOffDays(),
        prisma.holiday.findMany({
            where: { date: { gte: padStart, lte: padEnd }, type: { in: ["GOVT", "COMPANY"] } },
        }),
    ]);
    const holidayByKey = new Map<string, string>();
    for (const h of holidayRows) {
        const k = key(new Date(h.date));
        holidayByKey.set(k, holidayByKey.has(k) ? `${holidayByKey.get(k)} / ${h.name}` : h.name);
    }

    const allDays: RegisterDay[] = [];
    for (let d = 1 - PAD; d <= daysInMonth + PAD; d++) {
        const date = new Date(year, month - 1, d);
        const k = key(date);
        allDays.push({
            key: k,
            day: date.getDate(),
            month: date.getMonth() + 1,
            dow: date.getDay(),
            dowName: DAY_NAMES[date.getDay()],
            isWeeklyOff: isDateWeekOff(date, weekOffDays),
            holidayName: holidayByKey.get(k) ?? null,
        });
    }
    const days: RegisterDay[] = allDays.slice(PAD, PAD + daysInMonth);
    // Approved weekly-off work: the only thing that credits a weekly off from the date the rule began.
    const askedRows = await prisma.$queryRaw<{ employee_id: string; work_date: string; days: number }[]>`select employee_id, work_date, days from hr_arrear_requests where status = 'APPROVED' and work_date between ${allDays[0].key} and ${allDays[allDays.length - 1].key}`;
    const approvedOff = new Map(askedRows.map((r) => [`${r.employee_id}|${r.work_date}`, r.days]));

    const employees = await prisma.employee.findMany({
        where: {
            EMPNO: { ...(q.empnos ? { in: q.empnos } : {}), notIn: await managementEmpnos() },
            ...(q.department ? { department: { equals: q.department, mode: "insensitive" as const } } : {}),
            AND: [
                { OR: [{ dateOfJoining: null }, { dateOfJoining: { lte: monthEnd } }] },
                {
                    OR: [
                        { status: { in: ["ACTIVE", "ON_LEAVE"] } },
                        { exitDate: { gte: monthStart } },
                    ],
                },
                { OR: [{ deletedAt: null }, { deletedAt: { gte: monthStart } }] },
            ],
        },
        select: {
            EMPNO: true, name: true, department: true, designation: true, employmentType: true,
            contractorId: true, contractor: { select: { name: true } },
            dateOfJoining: true, exitDate: true, workMode: true, dateOfBirth: true,
        },
    });

    const wantCompanies = q.companies?.map((c) => c.toLowerCase()).filter(Boolean);
    const filtered = employees.filter((e) => {
        if (!wantCompanies || wantCompanies.length === 0 || wantCompanies.includes("all")) return true;
        const c = companyOf(e);
        return wantCompanies.includes(c.key) || (wantCompanies.includes("contractors") && c.key !== "sukhakarta");
    });
    const empIds = filtered.map((e) => e.EMPNO);

    // "Emp code" on the sheet is the number the person punches with on the device.
    const enrollments = await prisma.biometricEnrollment.findMany({
        where: { employeeId: { in: empIds }, isActive: true },
        select: { employeeId: true, deviceUserId: true },
        orderBy: { created_at: "asc" },
    });
    const deviceCodeByEmp = new Map<string, string>();
    for (const e of enrollments) if (!deviceCodeByEmp.has(e.employeeId)) deviceCodeByEmp.set(e.employeeId, e.deviceUserId);

    const [records, leaves] = await Promise.all([
        prisma.attendanceRecord.findMany({
            where: { employeeId: { in: empIds }, date: { gte: padStart, lte: padEnd } },
            select: { employeeId: true, date: true, punchIn: true, punchOut: true, punchIn2: true, punchOut2: true, hoursWorked: true, penalty: true },
        }),
        prisma.leaveApplication.findMany({
            where: {
                employeeId: { in: empIds },
                status: "APPROVED",
                startDate: { lte: padEnd },
                endDate: { gte: padStart },
            },
            select: { employeeId: true, startDate: true, endDate: true, halfDay: true, halfDaySession: true, leaveType: true },
        }),
    ]);

    const recordByEmpDay = new Map<string, { punchIn: Date | null; penalty: PenaltyKind; hours: number }>();
    for (const r of onePerDay(records)) {
        const span = (a: Date | null, b: Date | null) => (a && b && b > a ? (b.getTime() - a.getTime()) / 3600000 : 0);
        const hours = r.hoursWorked ?? (span(r.punchIn, r.punchOut) + span(r.punchIn2, r.punchOut2));
        recordByEmpDay.set(`${r.employeeId}|${key(new Date(r.date))}`, { punchIn: r.punchIn ?? r.punchOut, penalty: r.penalty as PenaltyKind, hours });
    }
    const leavesByEmp = new Map<string, typeof leaves>();
    for (const l of leaves) {
        const list = leavesByEmp.get(l.employeeId) ?? [];
        list.push(l);
        leavesByEmp.set(l.employeeId, list);
    }

    const todayKey = key(today);
    // Contract workers rarely have a joining date saved: they count from their first punch.
    const contractIds = filtered.filter((e) => !!e.contractorId || e.employmentType === "CONTRACTOR_LABOR").map((e) => e.EMPNO);
    const firstSeen = new Map(
        (contractIds.length ? await prisma.attendanceRecord.groupBy({ by: ["employeeId"], where: { employeeId: { in: contractIds } }, _min: { date: true } }) : [])
            .map((g) => [g.employeeId, key(new Date(g._min.date!))]),
    );
    const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

    const diwaliKeys = [...holidayByKey].filter(([, name]) => isDiwaliHoliday(name)).map(([k]) => k);

    // Diwali is paid to a contract worker only with high attendance in the month the break starts in.
    const diwaliMonth = [...diwaliKeys].sort()[0]?.slice(0, 7);
    const diwaliWorkingDays: string[] = [];
    const diwaliPresent = new Map<string, Set<string>>();
    let diwaliMinimum = 0.5;
    if (diwaliMonth && contractIds.length) {
        const [dy, dm] = diwaliMonth.split("-").map(Number);
        const from = new Date(dy, dm - 1, 1);
        const to = new Date(dy, dm, 0, 23, 59, 59, 999);
        const set = Number(await PolicyConfigService.get<number>("attendance.contractor.diwali_min_attendance_percent"));
        if (Number.isFinite(set) && set >= 0 && set <= 1) diwaliMinimum = set;
        const [monthHolidays, came] = await Promise.all([
            prisma.holiday.findMany({ where: { date: { gte: from, lte: to }, type: { in: ["GOVT", "COMPANY"] } } }),
            prisma.attendanceRecord.findMany({ where: { employeeId: { in: contractIds }, date: { gte: from, lte: to }, OR: [{ punchIn: { not: null } }, { punchOut: { not: null } }] }, select: { employeeId: true, date: true } }),
        ]);
        const names = new Map(monthHolidays.map((h) => [key(new Date(h.date)), h.name]));
        for (let d = new Date(from); d <= to && key(d) <= todayKey; d.setDate(d.getDate() + 1)) {
            const k = key(d);
            const off = isDateWeekOff(d, weekOffDays);
            if (off || contractorPaidHoliday(k, off, names.get(k) ?? null, diwaliKeys)) continue;
            diwaliWorkingDays.push(k);
        }
        for (const c of came) {
            const mine = diwaliPresent.get(c.employeeId) ?? new Set<string>();
            mine.add(key(new Date(c.date)));
            diwaliPresent.set(c.employeeId, mine);
        }
    }
    const fullOtDays = parseFullOvertimeDays(await PolicyConfigService.get<string>("payroll.overtime.full_days"));
    const tolerance = Number(await PolicyConfigService.get<number>("attendance.short_day.tolerance_minutes")) || 0;
    const arrearRequestOn = (await PolicyConfigService.get<boolean>("attendance.weekly_off.arrear_request.enabled")) !== false;
    const diwaliRuleOn = (await PolicyConfigService.get<boolean>("attendance.contractor.diwali_rule.enabled")) !== false;
    const [sandwichOn, halfCutOn, firstHalfCut, secondHalfCut, birthdayOn] = await Promise.all([
        PolicyConfigService.get<boolean>("attendance.sandwich_rule.enabled"),
        PolicyConfigService.get<boolean>("attendance.half_day_leave_late_cut.enabled"),
        PolicyConfigService.get<string>("attendance.half_day_leave_late_cut.first_half_cutoff"),
        PolicyConfigService.get<string>("attendance.half_day_leave_late_cut.second_half_cutoff"),
        PolicyConfigService.get<boolean>("attendance.birthday_paid_leave.enabled"),
    ]);
    const hhmm = (s: string, fallback: number) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? ""); return m ? Number(m[1]) * 60 + Number(m[2]) : fallback; };
    const firstHalfCutMin = hhmm(firstHalfCut, SECOND_HALF_LATE_MINUTES);
    const secondHalfCutMin = hhmm(secondHalfCut, SECOND_SESSION_CUTOFF);
    const sheetRows = (await reconciledMonths())[monthKey(year, month)] ?? {};
    const rows: RegisterRow[] = filtered.map((emp) => {
        const joinKey = emp.dateOfJoining ? key(new Date(emp.dateOfJoining)) : firstSeen.get(emp.EMPNO) ?? null;
        const exitKey = emp.exitDate ? key(new Date(emp.exitDate)) : null;
        const myLeaves = (leavesByEmp.get(emp.EMPNO) ?? []).map((l) => ({
            from: key(new Date(l.startDate)), to: key(new Date(l.endDate)), half: l.halfDay, session: l.halfDaySession, unpaid: l.leaveType === "UNPAID",
        }));
        const birthMd = birthMonthDay(emp.dateOfBirth);
        const presumedPresent = emp.workMode !== "OFFICE";
        const isContractorStaff = !!emp.contractorId || emp.employmentType === "CONTRACTOR_LABOR";

        // A contract worker who did not come at all in the month is paid no holidays for it.
        const cameThisMonth = records.some((r) => r.employeeId === emp.EMPNO && (r.punchIn || r.punchOut) && key(new Date(r.date)).startsWith(monthPrefix));

        const diwali = isContractorStaff && diwaliMonth ? diwaliAttendance(diwaliWorkingDays, diwaliPresent.get(emp.EMPNO) ?? new Set(), diwaliMinimum) : undefined;

        const padded: DayCell[] = allDays.map((d) => {
            const leave = myLeaves.find((l) => d.key >= l.from && d.key <= l.to);
            const rec = recordByEmpDay.get(`${emp.EMPNO}|${d.key}`);
            // Contract workers have their own holidays and no paid weekly off; nothing counts ahead of today.
            if (isContractorStaff && d.key > todayKey) return { code: "" as const };
            let contractHoliday = isContractorStaff && cameThisMonth ? contractorPaidHoliday(d.key, d.isWeeklyOff, d.holidayName, diwaliKeys) : null;
            // Without the attendance, a Diwali day is not paid: worked it is an ordinary day, not worked it shows as an unpaid holiday.
            const diwaliUnpaid = !!contractHoliday && diwaliRuleOn && needsDiwaliAttendance(d.key, contractHoliday) && !diwali?.eligible;
            const unpaidHolidayShown = diwaliUnpaid && !d.isWeeklyOff && !rec?.punchIn;
            if (diwaliUnpaid && !unpaidHolidayShown) contractHoliday = null;
            const cell = classifyDay({
                inEmployment: (!joinKey || d.key >= joinKey) && (!exitKey || d.key <= exitKey),
                isWeeklyOff: d.isWeeklyOff && !contractHoliday,
                // Birthday counts as a paid day when the person did not come in (a paid day, not taken from leave balance).
                holidayName: isContractorStaff ? contractHoliday : d.holidayName ?? (birthdayOn !== false && !rec?.punchIn && birthMd && birthMd.m === d.month && birthMd.d === d.day ? "Birthday" : null),
                isFuture: d.key > todayKey,
                onFullLeave: !!leave && !leave.half,
                onHalfLeave: !!leave && leave.half,
                leaveUnpaid: !!leave?.unpaid,
                hasPunch: !!rec?.punchIn,
                penalty: isContractorStaff ? "NONE" : (rec?.penalty ?? "NONE"), // no lateness penalties for contractors
                presumedPresent,
                // Half-day leave: if the other half is not worked it is lost too. First-half leave: no punch, or in
                // after 13:30. Second-half leave: no punch, or in after the 10:00 cut-off (an old record with no
                // session is treated as first half).
                lateOnHalfLeave: halfCutOn !== false && !!leave && !leave.unpaid && leave.half && !presumedPresent && !isContractorStaff
                    && (!rec?.punchIn || (istMinutesOf(rec.punchIn) > (leave.session === "SECOND" ? secondHalfCutMin : firstHalfCutMin) && istMinutesOf(rec.punchIn) < 18 * 60)),
            });
            if (isContractorStaff && (cell.code === "WO" || unpaidHolidayShown)) cell.noPay = true;
            if (isContractorStaff && cell.code === "PH" && rec?.punchIn) cell.holidayWorked = true;
            return cell;
        });
        padded.forEach((c, i) => {
            if (allDays[i].isWeeklyOff && !isContractorStaff) {
                c.weeklyOffDay = true;
                // From Nov 2026: more than 6 hours worked = a full arrear day, more than 4 hours = half, otherwise none.
                // Earlier months keep the old rule (the credit stays undefined).
                if (year * 12 + month >= 2026 * 12 + 11) {
                    const h = recordByEmpDay.get(`${emp.EMPNO}|${allDays[i].key}`)?.hours ?? 0;
                    c.arrearCredit = h > 6 || (tolerance > 0 && h >= 6 - tolerance / 60) ? 1 : h > 4 ? 0.5 : 0;
                    // A half day worked on the weekly off earns half an arrear day (the weekly off itself is paid either way).
                    if (c.code === "HA" && !c.halfLeave && c.arrearCredit === 0) c.arrearCredit = 0.5;
                    // Paid for those hours as overtime, so no arrear day as well.
                    if (fullOtDays.get(emp.EMPNO) === (new Date(`${allDays[i].key}T00:00:00Z`).getUTCDay() || 7)) c.arrearCredit = 0;
                }
                if (arrearRequestOn && allDays[i].key >= ARREAR_REQUESTS_FROM && (c.code === "P" || c.code === "HA" || c.code === "WO")) {
                    const got = approvedOff.get(`${emp.EMPNO}|${allDays[i].key}`);
                    c.code = got ? (got >= 1 ? "P" : "HA") : "WO";
                    c.arrearCredit = got ?? 0;
                }
            }
        });
        if (sandwichOn !== false && !isContractorStaff) applySandwichRule(padded);
        let cells: DayCell[] = padded.slice(PAD, PAD + daysInMonth);
        let totals = summariseCells(cells, 0);
        if (sheetRows[emp.EMPNO]) ({ cells, totals } = applySheet(cells, totals, sheetRows[emp.EMPNO]));

        const c = companyOf(emp);
        return {
            empNo: emp.EMPNO,
            empCode: (() => {
                const code = deviceCodeByEmp.get(emp.EMPNO);
                return code && /^\d+$/.test(code) ? Number(code) : (code ?? empCodeOf(emp.EMPNO));
            })(),
            name: emp.name.trim(),
            company: c.label,
            companyKey: c.key,
            department: emp.department ?? "",
            designation: emp.designation ?? "",
            contract: isContractorStaff,
            diwali,
            cells,
            totals,
        };
    });

    const order = ["sukhakarta", "swami", "shivanya", "contractors"];
    rows.sort((a, b) => {
        const ca = order.indexOf(a.companyKey), cb = order.indexOf(b.companyKey);
        if (ca !== cb) return ca - cb;
        if (typeof a.empCode === "number" && typeof b.empCode === "number") return a.empCode - b.empCode;
        return a.name.localeCompare(b.name);
    });

    return { year, month, daysInMonth, label: `${MONTH_NAMES[month - 1]} ${year}`, days, rows };
}
