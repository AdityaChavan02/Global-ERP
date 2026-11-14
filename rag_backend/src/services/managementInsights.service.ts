import prisma from "../prisma/client";

const IST_MS = 5.5 * 3_600_000;

/** Start (UTC instant) of an IST calendar day. Attendance dates are stored at IST midnight. */
const istDayStart = (y: number, m0: number, d: number) => new Date(Date.UTC(y, m0, d) - IST_MS);

const n = (v: unknown) => Number(v ?? 0);

/**
 * Read-only numbers for decision makers: who is here, how attendance is behaving, what the payroll costs,
 * and what HR still has waiting. Everything is derived from the same records HR works on, nothing is stored.
 */
export async function getManagementInsights() {
    const nowIst = new Date(Date.now() + IST_MS);
    const y = nowIst.getUTCFullYear();
    const m = nowIst.getUTCMonth();
    const d = nowIst.getUTCDate();
    const today = istDayStart(y, m, d);
    const tomorrow = istDayStart(y, m, d + 1);
    const monthStart = istDayStart(y, m, 1);
    const nextMonth = istDayStart(y, m + 1, 1);

    const [headcount, byDept, todayRows, monthByDept, pending, payroll, contractors] = await Promise.all([
        prisma.employee.groupBy({ by: ["employmentType"], where: { status: { not: "EXITED" } }, _count: true }),
        prisma.employee.groupBy({ by: ["department"], where: { status: { not: "EXITED" } }, _count: true }),
        prisma.$queryRaw<{ present: bigint; late: bigint }[]>`
            select count(*) filter (where punch_in is not null) as present,
                   count(*) filter (where is_late) as late
            from hr_attendance_records where date >= ${today} and date < ${tomorrow}`,
        prisma.$queryRaw<{ department: string | null; present_days: bigint; late: bigint; penalised: bigint }[]>`
            select e.department,
                   count(*) filter (where a.punch_in is not null) as present_days,
                   count(*) filter (where a.is_late) as late,
                   count(*) filter (where a.penalty::text <> 'NONE') as penalised
            from hr_attendance_records a join "Employee" e on e."EMPNO" = a.employee_id
            where a.date >= ${monthStart} and a.date < ${nextMonth} and e."employmentType"::text <> 'CONTRACTOR_LABOR'
            group by e.department order by e.department`,
        Promise.all([
            prisma.leaveApplication.count({ where: { status: "PENDING" as never } }).catch(() => 0),
            prisma.attendanceRegularisation.count({ where: { status: { in: ["PENDING", "FORWARDED"] } } }),
            prisma.attendanceRegularisation.count({ where: { status: "FORWARDED" } }),
            prisma.onboardingSubmission.count({ where: { status: "Pending" } }).catch(() => 0),
            prisma.recruitmentRole.count().catch(() => 0),
            prisma.exitCase.count().catch(() => 0),
        ]),
        prisma.$queryRaw<{ pay_year: number; pay_month: number; people: bigint; gross: number; net: number; lop: number }[]>`
            select "payYear" as pay_year, "payMonth" as pay_month, count(*) as people,
                   sum("grossEarnings") as gross, sum("netPayable") as net, sum("lopDays") as lop
            from payslips group by 1, 2 order by 1 desc, 2 desc limit 2`,
        prisma.contractor.findMany({
            where: { deletedAt: null, isActive: true },
            select: { name: true, _count: { select: { employees: { where: { status: { not: "EXITED" } } } } } },
        }),
    ]);

    const company = headcount.filter((h) => h.employmentType !== "CONTRACTOR_LABOR").reduce((s, h) => s + h._count, 0);
    const contract = headcount.filter((h) => h.employmentType === "CONTRACTOR_LABOR").reduce((s, h) => s + h._count, 0);
    const [leavePending, regOpen, regWithHr, onboardingPending, roles, exits] = pending;
    const [latest, previous] = payroll;

    return {
        asOf: nowIst.toISOString().slice(0, 10),
        headcount: {
            total: company + contract,
            company,
            contractWorkers: contract,
            byDepartment: byDept
                .map((r) => ({ department: r.department ?? "Unassigned", count: r._count }))
                .sort((a, b) => b.count - a.count),
        },
        attendanceToday: { present: n(todayRows[0]?.present), late: n(todayRows[0]?.late) },
        attendanceThisMonth: monthByDept.map((r) => {
            const days = n(r.present_days);
            return {
                department: r.department ?? "Unassigned",
                presentDays: days,
                lateDays: n(r.late),
                penalisedDays: n(r.penalised),
                lateRate: days > 0 ? Math.round((n(r.late) / days) * 1000) / 10 : 0,
            };
        }),
        payroll: latest
            ? {
                  month: `${latest.pay_year}-${String(latest.pay_month).padStart(2, "0")}`,
                  people: n(latest.people),
                  gross: Math.round(n(latest.gross)),
                  net: Math.round(n(latest.net)),
                  lossOfPayDays: Math.round(n(latest.lop) * 10) / 10,
                  previousGross: previous ? Math.round(n(previous.gross)) : null,
              }
            : null,
        waitingOnHr: {
            leaveRequests: leavePending,
            attendanceCorrections: regOpen,
            correctionsWithHr: regWithHr,
            onboardingForms: onboardingPending,
            recruitmentRoles: roles,
            exitCases: exits,
        },
        contractors: contractors.map((c) => ({ name: c.name, workers: c._count.employees })),
    };
}
