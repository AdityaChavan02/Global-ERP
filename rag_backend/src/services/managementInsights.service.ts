import prisma from "../prisma/client";
import { measuredStaff, measuredStaffSql } from "../utils/analyticsStaff";
import { PolicyConfigService } from "./policyConfig.service";
import { computePerformance } from "./performanceScore.service";

const IST_MS = 5.5 * 3_600_000;
const istDayStart = (y: number, m0: number, d: number) => new Date(Date.UTC(y, m0, d) - IST_MS);
const n = (v: unknown) => Number(v ?? 0);
const r1 = (v: number) => Math.round(v * 10) / 10;
const ymd = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const monthKey = (d: Date) => ymd(d).slice(0, 7);

/** Documents every employee on company payroll should have on file. */
export const REQUIRED_DOCUMENTS = ["AADHAAR_CARD", "PAN_CARD", "BANK_DOCUMENT", "OFFER_LETTER"] as const;
export const DOC_LABEL: Record<string, string> = {
    AADHAAR_CARD: "Aadhaar", PAN_CARD: "PAN", BANK_DOCUMENT: "Bank proof", OFFER_LETTER: "Offer letter",
};

function startOfMonthsAgo(nowIst: Date, monthsAgo: number) {
    return istDayStart(nowIst.getUTCFullYear(), nowIst.getUTCMonth() - monthsAgo, 1);
}

/** Pay for one day, from the person's salary structure (else their CTC). */
async function dayRates(empnos: string[]) {
    const [structs, emps] = await Promise.all([
        prisma.salaryStructure.findMany({ where: { employeeId: { in: empnos }, effectiveTo: null }, select: { employeeId: true, grossAnnual: true } }),
        prisma.employee.findMany({ where: { EMPNO: { in: empnos } }, select: { EMPNO: true, ctcPA: true } }),
    ]);
    const rate = new Map<string, number>();
    for (const e of emps) {
        const ctc = Number(String(e.ctcPA ?? "").replace(/[^\d.]/g, ""));
        if (ctc > 0) rate.set(e.EMPNO, ctc / 12 / 30);
    }
    for (const s of structs) rate.set(s.employeeId, s.grossAnnual / 12 / 30);
    return rate;
}

const hhmm = (s: unknown, fallback: number) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
};

/**
 * What the company paid for time that was not worked, because of grace.
 *  - Policy grace: late arrivals and short days that carried no deduction, valued at the person's hourly pay
 *    (minutes late, or the hours short of a full day).
 *  - HR corrections: each approved correction is valued at the half-day deduction it avoided (an estimate, the
 *    system does not keep the day's state from before the correction).
 */
async function graceCost(from: Date, to: Date) {
    const startMin = hhmm(await PolicyConfigService.get<string>("attendance.shift.start_time").catch(() => "09:30"), 570);
    const fullTime = String(await PolicyConfigService.get<string>("attendance.class.office.full_day_min_time").catch(() => "06:00"));
    const fullHours = (Number(fullTime.split(":")[0]) * 60 + Number(fullTime.split(":")[1] || 0)) / 60 || 6;

    const rows = await prisma.attendanceRecord.findMany({
        where: {
            date: { gte: from, lt: to },
            penalty: "NONE",
            OR: [{ isLate: true }, { isShortHours: true }],
            employee: { employmentType: { not: "CONTRACTOR_LABOR" } },
        },
        select: { employeeId: true, date: true, punchIn: true, hoursWorked: true, isLate: true, isShortHours: true },
    });
    const regs = await prisma.attendanceRegularisation.findMany({
        where: { status: "APPROVED", date: { gte: from, lt: to }, employee: { employmentType: { not: "CONTRACTOR_LABOR" } } },
        select: { employeeId: true, date: true },
    });
    const rates = await dayRates([...new Set([...rows.map((r) => r.employeeId), ...regs.map((r) => r.employeeId)])]);

    const byMonth = new Map<string, { policy: number; corrections: number; lateMinutes: number }>();
    const bucket = (d: Date) => {
        const k = monthKey(d);
        if (!byMonth.has(k)) byMonth.set(k, { policy: 0, corrections: 0, lateMinutes: 0 });
        return byMonth.get(k)!;
    };
    for (const r of rows) {
        const rate = rates.get(r.employeeId) ?? 0;
        const b = bucket(r.date);
        if (r.isLate && r.punchIn) {
            const istMin = Math.floor(((r.punchIn.getTime() + IST_MS) % 86_400_000) / 60_000);
            if (istMin < 15 * 60) { // evening starts are night shift, not lateness
                const late = Math.max(0, istMin - startMin);
                b.lateMinutes += late;
                b.policy += (late / 60) * (rate / 8);
            }
        }
        if (r.isShortHours && r.hoursWorked != null) {
            b.policy += Math.max(0, fullHours - r.hoursWorked) * (rate / 8);
        }
    }
    for (const g of regs) bucket(g.date).corrections += (rates.get(g.employeeId) ?? 0) * 0.5;
    return byMonth;
}

export async function getManagementInsights() {
    const nowIst = new Date(Date.now() + IST_MS);
    const y = nowIst.getUTCFullYear();
    const m = nowIst.getUTCMonth();
    const d = nowIst.getUTCDate();
    const today = istDayStart(y, m, d);
    const tomorrow = istDayStart(y, m, d + 1);
    const monthStart = istDayStart(y, m, 1);
    const nextMonth = istDayStart(y, m + 1, 1);
    const threeYearsAgo = startOfMonthsAgo(nowIst, 35);
    const ninetyDaysAgo = istDayStart(y, m, d - 90);

    const [headcount, byDept, todayRows, monthByDept, payrollRows, contractors, graceByMonth, lateTrend] = await Promise.all([
        prisma.employee.groupBy({ by: ["employmentType"], where: measuredStaff, _count: true }),
        prisma.employee.groupBy({ by: ["department"], where: measuredStaff, _count: true }),
        prisma.$queryRaw<{ present: bigint; late: bigint }[]>`
            select count(*) filter (where a.punch_in is not null) as present, count(*) filter (where a.is_late) as late
            from hr_attendance_records a join "Employee" e on e."EMPNO" = a.employee_id where a.date >= ${today} and a.date < ${tomorrow} and ${measuredStaffSql}`,
        prisma.$queryRaw<{ department: string | null; present_days: bigint; late: bigint; penalised: bigint; avg_hours: number | null }[]>`
            select e.department,
                   count(*) filter (where a.punch_in is not null) as present_days,
                   count(*) filter (where a.is_late) as late,
                   count(*) filter (where a.penalty::text <> 'NONE') as penalised,
                   avg(a.hours_worked) as avg_hours
            from hr_attendance_records a join "Employee" e on e."EMPNO" = a.employee_id
            where a.date >= ${monthStart} and a.date < ${nextMonth} and e."employmentType"::text <> 'CONTRACTOR_LABOR' and ${measuredStaffSql}
            group by e.department order by e.department`,
        prisma.$queryRaw<{ pay_year: number; pay_month: number; people: bigint; gross: number; net: number; lop: number }[]>`
            select "payYear" as pay_year, "payMonth" as pay_month, count(*) as people,
                   sum("grossEarnings") as gross, sum("netPayable") as net, sum("lopDays") as lop
            from payslips group by 1, 2 order by 1 desc, 2 desc limit 12`,
        prisma.contractor.findMany({
            where: { deletedAt: null, isActive: true },
            select: { id: true, name: true, ratePerManDay: true, otRatePerHour: true, employees: { where: { status: { not: "EXITED" } }, select: { EMPNO: true } } },
        }),
        graceCost(threeYearsAgo, nextMonth),
        prisma.$queryRaw<{ ym: string; present: bigint; late: bigint }[]>`
            select to_char(a.date + interval '5 hours 30 minutes', 'YYYY-MM') as ym,
                   count(*) filter (where a.punch_in is not null) as present, count(*) filter (where a.is_late) as late
            from hr_attendance_records a join "Employee" e on e."EMPNO" = a.employee_id
            where a.date >= ${startOfMonthsAgo(nowIst, 11)} and a.date < ${nextMonth} and e."employmentType"::text <> 'CONTRACTOR_LABOR' and ${measuredStaffSql}
            group by 1 order by 1`,
    ]);

    // ---- grace windows and trend ----
    const monthsList = Array.from({ length: 12 }, (_, i) => monthKey(startOfMonthsAgo(nowIst, 11 - i)));
    const sumGrace = (keys: string[]) => {
        let policy = 0, corrections = 0, lateMinutes = 0;
        for (const k of keys) {
            const b = graceByMonth.get(k);
            if (b) { policy += b.policy; corrections += b.corrections; lateMinutes += b.lateMinutes; }
        }
        return { policy: Math.round(policy), corrections: Math.round(corrections), total: Math.round(policy + corrections), lateMinutes: Math.round(lateMinutes) };
    };
    const cur = monthKey(monthStart);
    const quarterStart = Math.floor(m / 3) * 3;
    const quarterKeys = [0, 1, 2].map((i) => `${y}-${String(quarterStart + i + 1).padStart(2, "0")}`);
    const yearKeys = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
    const threeYearKeys = Array.from({ length: 36 }, (_, i) => monthKey(startOfMonthsAgo(nowIst, 35 - i)));
    const grace = {
        thisMonth: sumGrace([cur]),
        thisQuarter: sumGrace(quarterKeys),
        thisYear: sumGrace(yearKeys),
        lastThreeYears: sumGrace(threeYearKeys),
        byMonth: monthsList.map((k) => ({ month: k, policy: Math.round(graceByMonth.get(k)?.policy ?? 0), corrections: Math.round(graceByMonth.get(k)?.corrections ?? 0) })),
    };

    // ---- repeat defaulters (company payroll staff) ----
    const [lateRows, regRows] = await Promise.all([
        prisma.attendanceRecord.findMany({
            where: { date: { gte: ninetyDaysAgo, lt: nextMonth }, OR: [{ isLate: true }, { penalty: { not: "NONE" } }], employee: { employmentType: { not: "CONTRACTOR_LABOR" }, status: { not: "EXITED" } } },
            select: { employeeId: true, date: true, isLate: true, penalty: true },
        }),
        prisma.attendanceRegularisation.findMany({
            where: { createdAt: { gte: ninetyDaysAgo }, status: { in: ["APPROVED", "FORWARDED", "PENDING"] } },
            select: { employeeId: true },
        }),
    ]);
    const tally = new Map<string, { lateMonth: number; late90: number; penalised90: number; corrections90: number }>();
    const t = (id: string) => { if (!tally.has(id)) tally.set(id, { lateMonth: 0, late90: 0, penalised90: 0, corrections90: 0 }); return tally.get(id)!; };
    for (const r of lateRows) {
        const x = t(r.employeeId);
        if (r.isLate) { x.late90++; if (r.date >= monthStart) x.lateMonth++; }
        if (r.penalty !== "NONE") x.penalised90++;
    }
    for (const r of regRows) t(r.employeeId).corrections90++;
    const defaulterIds = [...tally.entries()].filter(([, x]) => x.lateMonth >= 3 || x.penalised90 >= 3 || x.corrections90 >= 2).map(([id]) => id);
    const defEmps = await prisma.employee.findMany({ where: { EMPNO: { in: defaulterIds } }, select: { EMPNO: true, name: true, department: true } });
    const defaulters = defEmps
        .map((e) => ({ empNo: e.EMPNO, name: e.name, department: e.department ?? "Unassigned", ...tally.get(e.EMPNO)! }))
        .sort((a, b) => b.lateMonth + b.penalised90 + b.corrections90 - (a.lateMonth + a.penalised90 + a.corrections90));

    // ---- corrections register, this month ----
    const regsMonth = await prisma.attendanceRegularisation.findMany({
        where: { date: { gte: monthStart, lt: nextMonth } },
        orderBy: { createdAt: "desc" },
        include: { employee: { select: { name: true, department: true } } },
    });
    const people = await prisma.employee.findMany({
        where: { EMPNO: { in: [...new Set(regsMonth.flatMap((r) => [r.raisedBy, r.approverEmpno, r.forwardedBy].filter(Boolean) as string[]))] } },
        select: { EMPNO: true, name: true },
    });
    const nameOf = new Map(people.map((p) => [p.EMPNO, p.name]));
    const corrections = regsMonth.map((r) => ({
        id: r.id, empNo: r.employeeId, name: r.employee.name, department: r.employee.department ?? "-", date: ymd(r.date),
        status: r.status, reason: r.hodReason ?? r.note,
        raisedBy: r.raisedBy ? nameOf.get(r.raisedBy) ?? r.raisedBy : "the employee",
        decidedBy: r.status === "APPROVED" || r.status === "REJECTED" ? (r.approverEmpno ? nameOf.get(r.approverEmpno) ?? "HR" : "HR") : null,
        hrRemark: r.decisionRemark,
    }));

    // ---- open issues ----
    const issues = await prisma.grievance.findMany({
        where: { status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } },
        orderBy: { createdAt: "asc" },
        include: { employee: { select: { name: true, department: true } } },
    });
    const nowMs = Date.now();
    const openIssues = issues.map((g) => ({
        id: g.id, subject: g.subject, category: g.category ?? "General", status: g.status, raisedBy: g.employee.name,
        department: g.employee.department ?? "-", ageDays: Math.floor((nowMs - g.createdAt.getTime()) / 86_400_000),
        overdue: g.slaDeadline.getTime() < nowMs,
    }));

    // ---- recruitment ----
    const [roles, candidates] = await Promise.all([
        prisma.recruitmentRole.findMany({ select: { id: true, title: true, department: true, headcount: true, status: true, createdAt: true } }),
        prisma.recruitmentCandidate.findMany({ select: { id: true, name: true, roleId: true, stage: true, updatedAt: true, positionTitle: true } }),
    ]);
    const stageCounts: Record<string, number> = {};
    for (const c of candidates) stageCounts[c.stage] = (stageCounts[c.stage] ?? 0) + 1;
    const recruitment = {
        openRoles: roles.filter((r) => !["Filled", "Closed"].includes(r.status)).length,
        funnel: ["Applied", "Screening", "Interviewing", "Offer", "Onboarding", "Hired"].map((s) => ({ stage: s, count: stageCounts[s] ?? 0 })),
        roles: roles.filter((r) => !["Filled", "Closed"].includes(r.status)).map((r) => ({
            id: r.id, title: r.title, department: r.department ?? "-", headcount: r.headcount, status: r.status,
            daysOpen: Math.floor((nowMs - r.createdAt.getTime()) / 86_400_000),
            candidates: candidates.filter((c) => c.roleId === r.id).length,
        })),
        stalled: candidates
            .filter((c) => !["Hired", "Rejected", "Withdrawn"].includes(c.stage) && nowMs - c.updatedAt.getTime() > 14 * 86_400_000)
            .map((c) => ({ id: c.id, name: c.name, stage: c.stage, role: c.positionTitle, idleDays: Math.floor((nowMs - c.updatedAt.getTime()) / 86_400_000) })),
    };

    // ---- documents and onboarding ----
    const staff = await prisma.employee.findMany({
        where: { ...measuredStaff, employmentType: { not: "CONTRACTOR_LABOR" } },
        select: { EMPNO: true, name: true, department: true },
    });
    const docs = await prisma.employeeDocument.findMany({ where: { employeeId: { in: staff.map((s) => s.EMPNO) } }, select: { employeeId: true, documentType: true, verification: true } });
    const have = new Map<string, Set<string>>();
    for (const x of docs) { if (x.verification === "REJECTED") continue; if (!have.has(x.employeeId)) have.set(x.employeeId, new Set()); have.get(x.employeeId)!.add(x.documentType); }
    const missing = staff
        .map((s) => ({ empNo: s.EMPNO, name: s.name, department: s.department ?? "-", missing: REQUIRED_DOCUMENTS.filter((k) => !have.get(s.EMPNO)?.has(k)).map((k) => DOC_LABEL[k]) }))
        .filter((s) => s.missing.length > 0);
    const onboarding = await prisma.onboardingSubmission.findMany({ where: { status: "Pending" }, orderBy: { submittedAt: "asc" }, select: { id: true, name: true, department: true, submittedAt: true } });
    const documents = {
        required: REQUIRED_DOCUMENTS.map((k) => DOC_LABEL[k]),
        peopleComplete: staff.length - missing.length,
        peopleTotal: staff.length,
        percentComplete: staff.length ? Math.round(((staff.length - missing.length) / staff.length) * 100) : 100,
        missing,
        onboardingPending: onboarding.map((o) => ({ id: o.id, name: o.name, department: o.department ?? "-", waitingDays: Math.floor((nowMs - o.submittedAt.getTime()) / 86_400_000) })),
    };

    // ---- contractor spend this month ----
    const contractWorkerIds = contractors.flatMap((c) => c.employees.map((e) => e.EMPNO));
    const cRows = await prisma.attendanceRecord.findMany({
        where: { date: { gte: monthStart, lt: nextMonth }, employeeId: { in: contractWorkerIds }, punchIn: { not: null } },
        select: { employeeId: true, overtimeHours: true },
    });
    const contractorSpend = contractors.map((c) => {
        const ids = new Set(c.employees.map((e) => e.EMPNO));
        const mine = cRows.filter((r) => ids.has(r.employeeId));
        const otHours = mine.reduce((s, r) => s + (r.overtimeHours ?? 0), 0);
        return { name: c.name, workers: ids.size, manDays: mine.length, otHours: r1(otHours), billed: Math.round(mine.length * c.ratePerManDay + otHours * c.otRatePerHour) };
    });

    // ---- pending approvals ----
    const [leavePending, regOpen, regWithHr, exits] = await Promise.all([
        prisma.leaveApplication.count({ where: { status: "PENDING" as never } }).catch(() => 0),
        prisma.attendanceRegularisation.count({ where: { status: { in: ["PENDING", "FORWARDED"] } } }),
        prisma.attendanceRegularisation.count({ where: { status: "FORWARDED" } }),
        prisma.exitCase.count().catch(() => 0),
    ]);

    // ---- performance (human reviews only) ----
    const perfPeriod = cur;
    const reviews = await prisma.performanceReview.findMany({ where: { period: { in: monthsList.slice(-6) } } });
    const eligible = staff.length;
    const reviewedNow = new Set(reviews.filter((r) => r.period === perfPeriod).map((r) => r.employeeId)).size;
    const avg = (arr: number[]) => (arr.length ? r1(arr.reduce((s, v) => s + v, 0) / arr.length) : null);
    const perfTrend = monthsList.slice(-6).map((k) => {
        const rs = reviews.filter((r) => r.period === k);
        return { month: k, average: avg(rs.map((r) => (r.quality + r.ownership + r.teamwork + r.initiative) / 4)), reviews: rs.length };
    });
    const empDept = new Map(staff.map((s) => [s.EMPNO, s.department ?? "Unassigned"]));
    const deptPerf = new Map<string, number[]>();
    for (const r of reviews.filter((x) => x.period === perfPeriod)) {
        const dpt = empDept.get(r.employeeId) ?? "Unassigned";
        deptPerf.set(dpt, [...(deptPerf.get(dpt) ?? []), (r.quality + r.ownership + r.teamwork + r.initiative) / 4]);
    }
    const performance = {
        period: perfPeriod,
        reviewed: reviewedNow,
        eligible,
        trend: perfTrend,
        byDepartment: [...deptPerf.entries()].map(([department, v]) => ({ department, average: avg(v), reviews: v.length })),
    };

    const company = headcount.filter((h) => h.employmentType !== "CONTRACTOR_LABOR").reduce((s, h) => s + h._count, 0);
    const contract = headcount.filter((h) => h.employmentType === "CONTRACTOR_LABOR").reduce((s, h) => s + h._count, 0);
    const latest = payrollRows[0];
    const previous = payrollRows[1];

    return {
        asOf: ymd(nowIst),
        headcount: {
            total: company + contract, company, contractWorkers: contract,
            byDepartment: byDept.map((x) => ({ department: x.department ?? "Unassigned", count: x._count })).sort((a, b) => b.count - a.count),
        },
        attendanceToday: { present: n(todayRows[0]?.present), late: n(todayRows[0]?.late) },
        attendanceThisMonth: monthByDept.map((x) => {
            const days = n(x.present_days);
            return { department: x.department ?? "Unassigned", presentDays: days, lateDays: n(x.late), penalisedDays: n(x.penalised), lateRate: days > 0 ? r1((n(x.late) / days) * 100) : 0, avgHours: x.avg_hours != null ? r1(n(x.avg_hours)) : null };
        }),
        lateTrend: lateTrend.map((x) => ({ month: x.ym, lateRate: n(x.present) > 0 ? r1((n(x.late) / n(x.present)) * 100) : 0 })),
        payroll: latest
            ? { month: `${latest.pay_year}-${String(latest.pay_month).padStart(2, "0")}`, people: n(latest.people), gross: Math.round(n(latest.gross)), net: Math.round(n(latest.net)), lossOfPayDays: r1(n(latest.lop)), previousGross: previous ? Math.round(n(previous.gross)) : null }
            : null,
        payrollTrend: [...payrollRows].reverse().map((x) => ({ month: `${x.pay_year}-${String(x.pay_month).padStart(2, "0")}`, gross: Math.round(n(x.gross)) })),
        grace,
        defaulters,
        corrections,
        openIssues,
        recruitment,
        documents,
        performance,
        waitingOnHr: { leaveRequests: leavePending, attendanceCorrections: regOpen, correctionsWithHr: regWithHr, onboardingForms: onboarding.length, exitCases: exits },
        contractors: contractorSpend,
    };
}

/** Who a person looking at the numbers may send a reminder to: HR and department heads. */
export async function listReminderRecipients() {
    const users = await prisma.user.findMany({ where: { role: { in: ["HR", "TEAM_LEADER"] } }, select: { employee_id: true, role: true } });
    const emps = await prisma.employee.findMany({ where: { EMPNO: { in: users.map((u) => u.employee_id) } }, select: { EMPNO: true, name: true, department: true } });
    return emps.map((e) => ({ empNo: e.EMPNO, name: e.name, department: e.department ?? "-", role: users.find((u) => u.employee_id === e.EMPNO)?.role === "HR" ? "HR" : "Department head" }));
}

/** One department: every person's month, for drilling down from a chart or row. */
export async function getDepartmentDetail(department: string) {
    const nowIst = new Date(Date.now() + IST_MS);
    const monthStart = istDayStart(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), 1);
    const nextMonth = istDayStart(nowIst.getUTCFullYear(), nowIst.getUTCMonth() + 1, 1);
    const emps = await prisma.employee.findMany({
        where: { department: { equals: department, mode: "insensitive" }, ...measuredStaff, employmentType: { not: "CONTRACTOR_LABOR" } },
        select: { EMPNO: true, name: true, designation: true },
    });
    const ids = emps.map((e) => e.EMPNO);
    const [rows, regs] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId: { in: ids }, date: { gte: monthStart, lt: nextMonth } }, select: { employeeId: true, punchIn: true, isLate: true, penalty: true, hoursWorked: true } }),
        prisma.attendanceRegularisation.findMany({ where: { employeeId: { in: ids }, date: { gte: monthStart, lt: nextMonth } }, select: { employeeId: true } }),
    ]);
    return emps.map((e) => {
        const mine = rows.filter((r) => r.employeeId === e.EMPNO);
        const hrs = mine.filter((r) => r.hoursWorked != null).map((r) => r.hoursWorked as number);
        return {
            empNo: e.EMPNO, name: e.name, designation: e.designation ?? "-",
            daysPresent: mine.filter((r) => r.punchIn).length, lateDays: mine.filter((r) => r.isLate).length,
            deductionDays: mine.filter((r) => r.penalty !== "NONE").length,
            corrections: regs.filter((r) => r.employeeId === e.EMPNO).length,
            avgHours: hrs.length ? r1(hrs.reduce((s, v) => s + v, 0) / hrs.length) : null,
        };
    });
}

/** One person: late days, corrections and reviews over the last 90 days. */
export async function getEmployeeDetail(empNo: string) {
    const nowIst = new Date(Date.now() + IST_MS);
    const from = istDayStart(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() - 90);
    const [emp, late, regs, reviews] = await Promise.all([
        prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { EMPNO: true, name: true, department: true, designation: true, dateOfJoining: true } }),
        prisma.attendanceRecord.findMany({ where: { employeeId: empNo, date: { gte: from }, OR: [{ isLate: true }, { penalty: { not: "NONE" } }] }, orderBy: { date: "desc" }, select: { date: true, punchIn: true, penalty: true, isLate: true } }),
        prisma.attendanceRegularisation.findMany({ where: { employeeId: empNo, createdAt: { gte: from } }, orderBy: { createdAt: "desc" } }),
        prisma.performanceReview.findMany({ where: { employeeId: empNo }, orderBy: { period: "desc" }, take: 6 }),
    ]);
    if (!emp) return null;
    const [score] = await computePerformance(new Date(Date.now() + IST_MS).toISOString().slice(0, 7), [empNo]);
    return {
        score: score ?? null,
        employee: { empNo: emp.EMPNO, name: emp.name, department: emp.department ?? "-", designation: emp.designation ?? "-" },
        lateDays: late.map((l) => ({ date: ymd(l.date), punchIn: l.punchIn ? new Date(l.punchIn.getTime() + IST_MS).toISOString().slice(11, 16) : null, deduction: l.penalty })),
        corrections: regs.map((r) => ({ date: ymd(r.date), status: r.status, reason: r.hodReason ?? r.note, hrRemark: r.decisionRemark })),
        reviews: reviews.map((r) => ({ period: r.period, quality: r.quality, ownership: r.ownership, teamwork: r.teamwork, initiative: r.initiative, comment: r.comment })),
    };
}
