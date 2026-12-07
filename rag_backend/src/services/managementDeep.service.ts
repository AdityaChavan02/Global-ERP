import prisma from "../prisma/client";
import { measuredStaff } from "../utils/analyticsStaff";
import { REQUIRED_DOCUMENTS, DOC_LABEL } from "./managementInsights.service";

/**
 * The deeper numbers behind each topic on the Management Insights overview: what a director needs to decide, not just to see.
 * Everything here is a count, a total or an average across people. No single person's pay is shown.
 */
const IST_MS = 5.5 * 3_600_000;
const n = (v: unknown) => Number(v ?? 0);
const r1 = (v: number) => Math.round(v * 10) / 10;
const ymd = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const monthKey = (d: Date) => ymd(d).slice(0, 7);
const istDayStart = (y: number, m0: number, d: number) => new Date(Date.UTC(y, m0, d) - IST_MS);
const DAY = 86_400_000;

export async function getManagementDeep() {
    const nowIst = new Date(Date.now() + IST_MS);
    const y = nowIst.getUTCFullYear();
    const m = nowIst.getUTCMonth();
    const d = nowIst.getUTCDate();
    const monthStart = istDayStart(y, m, 1);
    const nextMonth = istDayStart(y, m + 1, 1);
    const sixAgo = istDayStart(y, m - 5, 1);
    const prevStart = istDayStart(y, m - 1, 1);
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const nowMs = Date.now();

    // ---------------- payroll ----------------
    const months = await prisma.$queryRaw<{ y: number; m: number; people: bigint; gross: number; net: number; ded: number; eepf: number; eesi: number; ot: number; adv: number; lopamt: number; lop: number; tds: number; epf: number; pt: number; esi: number }[]>`
        select "payYear" as y, "payMonth" as m, count(*) as people, sum("grossEarnings") as gross, sum("netPayable") as net,
               sum("totalDeductions") as ded, sum("employerEpf") as eepf, sum("employerEsi") as eesi,
               sum(coalesce(overtime,0)) as ot, sum(coalesce(advance,0)) as adv, sum(coalesce("lopAmount",0)) as lopamt, sum("lopDays") as lop,
               sum(tds) as tds, sum(epf) as epf, sum(pt) as pt, sum(esi) as esi
        from payslips group by 1, 2 order by 1 desc, 2 desc limit 12`;
    const latest = months[0];
    const payMonths = [...months].reverse().map((x) => ({
        month: `${x.y}-${String(x.m).padStart(2, "0")}`, people: n(x.people), gross: Math.round(n(x.gross)), net: Math.round(n(x.net)),
        deductions: Math.round(n(x.ded)), employerCost: Math.round(n(x.gross) + n(x.eepf) + n(x.eesi)), overtime: Math.round(n(x.ot)),
        advances: Math.round(n(x.adv)), lopAmount: Math.round(n(x.lopamt)), lopDays: r1(n(x.lop)),
    }));
    let payroll: null | {
        month: string; byDepartment: { department: string; people: number; gross: number; net: number; avg: number; share: number; changePct: number | null }[];
        bands: { band: string; people: number }[]; deductionsSplit: { name: string; value: number }[];
        staffOnRoll: number; paidThisRun: number; unpaidOnRoll: number; employerStatutory: number; annualRunRate: number;
    } = null;
    if (latest) {
        const [dept, prevDept, bands, staffOnRoll] = await Promise.all([
            prisma.$queryRaw<{ department: string | null; people: bigint; gross: number; net: number }[]>`
                select department, count(*) as people, sum("grossEarnings") as gross, sum("netPayable") as net
                from payslips where "payYear" = ${latest.y} and "payMonth" = ${latest.m} and coalesce(department,'') not ilike 'management' group by 1 order by 3 desc`,
            prisma.$queryRaw<{ department: string | null; gross: number }[]>`
                select department, sum("grossEarnings") as gross from payslips
                where ("payYear" * 12 + "payMonth") = ${latest.y * 12 + latest.m - 1} and coalesce(department,'') not ilike 'management' group by 1`,
            prisma.$queryRaw<{ band: string; people: bigint }[]>`
                select case when "grossEarnings" < 15000 then '1' when "grossEarnings" < 25000 then '2' when "grossEarnings" < 40000 then '3' when "grossEarnings" < 60000 then '4' else '5' end as band,
                       count(*) as people from payslips where "payYear" = ${latest.y} and "payMonth" = ${latest.m} and coalesce(department,'') not ilike 'management' group by 1 order by 1`,
            prisma.employee.count({ where: { ...measuredStaff, employmentType: { not: "CONTRACTOR_LABOR" } } }),
        ]);
        const prevOf = new Map(prevDept.map((p) => [p.department ?? "Unassigned", n(p.gross)]));
        const totalGross = n(latest.gross) || 1;
        const label: Record<string, string> = { "1": "Under 15k", "2": "15k to 25k", "3": "25k to 40k", "4": "40k to 60k", "5": "60k and above" };
        payroll = {
            month: `${latest.y}-${String(latest.m).padStart(2, "0")}`,
            byDepartment: dept.map((x) => {
                const k = x.department ?? "Unassigned"; const prev = prevOf.get(k);
                return { department: k, people: n(x.people), gross: Math.round(n(x.gross)), net: Math.round(n(x.net)), avg: Math.round(n(x.gross) / Math.max(1, n(x.people))), share: r1((n(x.gross) / totalGross) * 100), changePct: prev ? r1(((n(x.gross) - prev) / prev) * 100) : null };
            }),
            bands: bands.map((b) => ({ band: label[b.band] ?? b.band, people: n(b.people) })),
            deductionsSplit: [
                { name: "Provident fund", value: Math.round(n(latest.epf)) }, { name: "Professional tax", value: Math.round(n(latest.pt)) },
                { name: "ESI", value: Math.round(n(latest.esi)) }, { name: "Income tax (TDS)", value: Math.round(n(latest.tds)) },
                { name: "Advances recovered", value: Math.round(n(latest.adv)) },
            ].filter((x) => x.value > 0),
            staffOnRoll, paidThisRun: n(latest.people), unpaidOnRoll: Math.max(0, staffOnRoll - n(latest.people)),
            employerStatutory: Math.round(n(latest.eepf) + n(latest.eesi)),
            annualRunRate: Math.round((n(latest.gross) + n(latest.eepf) + n(latest.eesi)) * 12),
        };
    }

    // ---------------- corrections ----------------
    const regs = await prisma.attendanceRegularisation.findMany({
        where: { createdAt: { gte: sixAgo } },
        select: { status: true, createdAt: true, decidedAt: true, employee: { select: { department: true } } },
    });
    const corrByMonth = new Map<string, { month: string; approved: number; rejected: number; open: number }>();
    for (let i = 5; i >= 0; i--) { const k = monthKey(istDayStart(y, m - i, 1)); corrByMonth.set(k, { month: k, approved: 0, rejected: 0, open: 0 }); }
    const turnaround: number[] = [];
    const corrDept = new Map<string, number>();
    let oldestOpenDays = 0;
    for (const r of regs) {
        const row = corrByMonth.get(monthKey(r.createdAt));
        if (row) { if (r.status === "APPROVED") row.approved++; else if (r.status === "REJECTED") row.rejected++; else row.open++; }
        if (r.decidedAt && (r.status === "APPROVED" || r.status === "REJECTED")) turnaround.push((r.decidedAt.getTime() - r.createdAt.getTime()) / DAY);
        if (r.createdAt >= monthStart) corrDept.set(r.employee.department ?? "Unassigned", (corrDept.get(r.employee.department ?? "Unassigned") ?? 0) + 1);
        if (r.status === "PENDING" || r.status === "FORWARDED") oldestOpenDays = Math.max(oldestOpenDays, Math.floor((nowMs - r.createdAt.getTime()) / DAY));
    }
    const decided = regs.filter((r) => r.status === "APPROVED" || r.status === "REJECTED");
    const corrections = {
        byMonth: [...corrByMonth.values()],
        byDepartment: [...corrDept.entries()].map(([department, count]) => ({ department, count })).sort((a, b) => b.count - a.count),
        avgDecisionDays: turnaround.length ? r1(turnaround.reduce((s, v) => s + v, 0) / turnaround.length) : null,
        approvalRate: decided.length ? Math.round((decided.filter((r) => r.status === "APPROVED").length / decided.length) * 100) : null,
        oldestOpenDays,
        openNow: regs.filter((r) => r.status === "PENDING" || r.status === "FORWARDED").length,
    };

    // ---------------- documents ----------------
    const staff = await prisma.employee.findMany({ where: { ...measuredStaff, employmentType: { not: "CONTRACTOR_LABOR" } }, select: { EMPNO: true, department: true } });
    const docs = await prisma.employeeDocument.findMany({ where: { employeeId: { in: staff.map((s) => s.EMPNO) } }, select: { employeeId: true, documentType: true } });
    const have = new Map<string, Set<string>>();
    for (const x of docs) { if (!have.has(x.employeeId)) have.set(x.employeeId, new Set()); have.get(x.employeeId)!.add(x.documentType); }
    const byType = REQUIRED_DOCUMENTS.map((k) => ({ name: DOC_LABEL[k], have: staff.filter((s) => have.get(s.EMPNO)?.has(k)).length, total: staff.length }));
    const deptDoc = new Map<string, { total: number; complete: number }>();
    for (const s of staff) {
        const k = s.department ?? "Unassigned"; const x = deptDoc.get(k) ?? { total: 0, complete: 0 };
        x.total++; if (REQUIRED_DOCUMENTS.every((r) => have.get(s.EMPNO)?.has(r))) x.complete++; deptDoc.set(k, x);
    }
    const documents = {
        byType,
        byDepartment: [...deptDoc.entries()].map(([department, v]) => ({ department, ...v, percent: v.total ? Math.round((v.complete / v.total) * 100) : 100 })).sort((a, b) => a.percent - b.percent),
    };

    // ---------------- recruitment ----------------
    const [roles, cands] = await Promise.all([
        prisma.recruitmentRole.findMany({ select: { title: true, department: true, headcount: true, status: true, createdAt: true, updatedAt: true } }),
        prisma.recruitmentCandidate.findMany({ select: { stage: true, source: true, updatedAt: true, createdAt: true } }),
    ]);
    const openRoles = roles.filter((r) => !["Filled", "Closed"].includes(r.status));
    const filled = roles.filter((r) => r.status === "Filled");
    const funnelOrder = ["Applied", "Screening", "Interviewing", "Offer", "Onboarding", "Hired"];
    const reached = (i: number) => cands.filter((c) => funnelOrder.indexOf(c.stage) >= i).length;
    const srcCount = new Map<string, number>();
    for (const c of cands) srcCount.set(c.source ?? "Not recorded", (srcCount.get(c.source ?? "Not recorded") ?? 0) + 1);
    const deptOpen = new Map<string, number>();
    for (const r of openRoles) deptOpen.set(r.department ?? "Unassigned", (deptOpen.get(r.department ?? "Unassigned") ?? 0) + r.headcount);
    const recruitment = {
        conversion: funnelOrder.slice(1).map((s, i) => ({ stage: s, reachedPct: reached(0) ? Math.round((reached(i + 1) / reached(0)) * 100) : 0, reached: reached(i + 1) })),
        avgDaysOpen: openRoles.length ? Math.round(openRoles.reduce((s, r) => s + (nowMs - r.createdAt.getTime()) / DAY, 0) / openRoles.length) : null,
        avgDaysToFill: filled.length ? Math.round(filled.reduce((s, r) => s + (r.updatedAt.getTime() - r.createdAt.getTime()) / DAY, 0) / filled.length) : null,
        hiredLast90: cands.filter((c) => c.stage === "Hired" && nowMs - c.updatedAt.getTime() < 90 * DAY).length,
        offersWaiting: cands.filter((c) => c.stage === "Offer").length,
        rejectedOrLeft: cands.filter((c) => c.stage === "Rejected" || c.stage === "Withdrawn").length,
        rolesWithNobody: 0,
        openOver30: openRoles.filter((r) => nowMs - r.createdAt.getTime() > 30 * DAY).length,
        bySource: [...srcCount.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
        openPositionsByDepartment: [...deptOpen.entries()].map(([department, positions]) => ({ department, positions })).sort((a, b) => b.positions - a.positions),
    };

    // ---------------- performance ----------------
    const periods = Array.from({ length: 3 }, (_, i) => monthKey(istDayStart(y, m - i, 1)));
    const revs = await prisma.performanceReview.findMany({ where: { period: { in: periods } } });
    const usePeriod = periods.find((p) => revs.some((r) => r.period === p)) ?? periods[0];
    const cur = revs.filter((r) => r.period === usePeriod);
    const avgOf = (f: (r: (typeof cur)[number]) => number) => (cur.length ? r1(cur.reduce((s, r) => s + f(r), 0) / cur.length) : null);
    const dist = [1, 2, 3, 4, 5].map((s) => ({ rating: s, count: cur.filter((r) => Math.round((r.quality + r.ownership + r.teamwork + r.initiative) / 4) === s).length }));
    const reviewed = new Set(cur.map((r) => r.employeeId));
    const deptCover = new Map<string, { total: number; reviewed: number }>();
    for (const s of staff) {
        const k = s.department ?? "Unassigned"; const x = deptCover.get(k) ?? { total: 0, reviewed: 0 };
        x.total++; if (reviewed.has(s.EMPNO)) x.reviewed++; deptCover.set(k, x);
    }
    const performance = {
        period: usePeriod,
        dimensions: [
            { name: "Quality", value: avgOf((r) => r.quality) }, { name: "Ownership", value: avgOf((r) => r.ownership) },
            { name: "Teamwork", value: avgOf((r) => r.teamwork) }, { name: "Initiative", value: avgOf((r) => r.initiative) },
        ],
        distribution: dist,
        coverage: [...deptCover.entries()].map(([department, v]) => ({ department, ...v, percent: v.total ? Math.round((v.reviewed / v.total) * 100) : 0 })).sort((a, b) => a.percent - b.percent),
    };

    // ---------------- contractors ----------------
    const contractors = await prisma.contractor.findMany({
        where: { deletedAt: null, isActive: true },
        select: { name: true, ratePerManDay: true, otRatePerHour: true, employees: { where: { status: { not: "EXITED" } }, select: { EMPNO: true } } },
    });
    const ids = contractors.flatMap((c) => c.employees.map((e) => e.EMPNO));
    const att = await prisma.attendanceRecord.findMany({ where: { date: { gte: sixAgo, lt: nextMonth }, employeeId: { in: ids }, punchIn: { not: null } }, select: { employeeId: true, date: true, overtimeHours: true } });
    const trend = new Map<string, number>();
    for (let i = 5; i >= 0; i--) trend.set(monthKey(istDayStart(y, m - i, 1)), 0);
    const perContractor = contractors.map((c) => {
        const mine = new Set(c.employees.map((e) => e.EMPNO));
        const rows = att.filter((a) => mine.has(a.employeeId));
        const billOf = (list: typeof rows) => list.length * c.ratePerManDay + list.reduce((s, a) => s + (a.overtimeHours ?? 0), 0) * c.otRatePerHour;
        for (const a of rows) trend.set(monthKey(a.date), (trend.get(monthKey(a.date)) ?? 0) + c.ratePerManDay + (a.overtimeHours ?? 0) * c.otRatePerHour);
        const thisM = rows.filter((a) => a.date >= monthStart);
        const lastM = rows.filter((a) => a.date >= prevStart && a.date < monthStart);
        const billed = billOf(thisM);
        const otHours = thisM.reduce((s, a) => s + (a.overtimeHours ?? 0), 0);
        const otCost = otHours * c.otRatePerHour;
        return {
            name: c.name, workers: mine.size, manDays: thisM.length, billed: Math.round(billed), lastMonthBilled: Math.round(billOf(lastM)),
            projected: Math.round(d > 0 ? (billed / d) * daysInMonth : billed), costPerManDay: thisM.length ? Math.round(billed / thisM.length) : 0,
            otSharePct: billed > 0 ? Math.round((otCost / billed) * 100) : 0, daysPerWorker: mine.size ? r1(thisM.length / mine.size) : 0,
            otHours: r1(otHours),
        };
    });
    const contractorsDeep = { daysElapsed: d, daysInMonth, perContractor, trend: [...trend.entries()].map(([month, billed]) => ({ month, billed: Math.round(billed) })) };

    return { asOf: ymd(nowIst), payMonths, payroll, corrections, documents, recruitment, performance, contractors: contractorsDeep };
}
