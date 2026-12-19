import { leaveLabel } from "../utils/leaveLabel";
import { notManagement } from "../utils/analyticsStaff";
import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { todayKey, addDays } from "../utils/hrAccess";

/**
 * The HR Dashboard. One call returns every number on the page (people, today's attendance, what is waiting for HR, hiring,
 * development, compliance, what is coming up). Clicking any number asks for its detail: the people or records behind it,
 * each with a link to where it can be handled. No salary figures appear here; payroll has its own module.
 */

const istDay = (key: string) => new Date(`${key}T00:00:00+05:30`);
const keyOf = (d: Date | null | undefined) => (d ? new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(0, 10) : null);
const empLink = (empNo: string) => `/hrms/employees/${encodeURIComponent(empNo)}/edit`;
const planYearOf = (d: string) => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };

export interface DetailRow { id: string; title: string; sub?: string; tag?: string; link?: string }
export interface Detail { title: string; note?: string; moduleLink?: { label: string; path: string }; rows: DetailRow[] }

/** "YYYY-MM-DD" or "DD/MM/YYYY" -> [month, day], else null. */
function monthDayOf(raw: string | null | undefined): [number, number] | null {
    const s = String(raw ?? "").trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return [Number(m[2]), Number(m[3])];
    m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(s);
    if (m) return [Number(m[2]), Number(m[1])];
    return null;
}
const daysUntilAnnual = (today: string, md: [number, number]): number => {
    const y = Number(today.slice(0, 4));
    const mk = (yy: number) => Date.UTC(yy, md[0] - 1, md[1]);
    const t = Date.UTC(y, Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
    const next = mk(y) >= t ? mk(y) : mk(y + 1);
    return Math.round((next - t) / 86400000);
};

async function load() {
    const today = todayKey();
    const monthStart = `${today.slice(0, 8)}01`;
    const dayStart = istDay(today), dayEnd = istDay(addDays(today, 1));
    const [emps, attendance, onLeaveApps, pendingLeave, pendingReg, pendingLate, reqs, grievances, roles, cands, trainings, inductions, issued, cycle, nonCompliance] = await Promise.all([
        prisma.employee.findMany({ where: { deletedAt: null, AND: notManagement }, select: { EMPNO: true, name: true, department: true, designation: true, status: true, employmentType: true, dateOfJoining: true, exitDate: true, probationEndDate: true, dateOfBirth: true } }),
        prisma.attendanceRecord.findMany({ where: { date: dayStart }, select: { employeeId: true, punchIn: true, isLate: true, isShortHours: true } }),
        prisma.leaveApplication.findMany({ where: { status: "APPROVED", startDate: { lt: dayEnd }, endDate: { gte: dayStart } }, select: { employeeId: true, leaveType: true, halfDay: true, startDate: true, endDate: true } }),
        prisma.leaveApplication.findMany({ where: { status: "PENDING" }, select: { id: true, employeeId: true, leaveType: true, startDate: true, endDate: true, halfDay: true, appliedAt: true }, orderBy: { appliedAt: "asc" } }),
        prisma.attendanceRegularisation.findMany({ where: { status: { in: ["PENDING", "FORWARDED"] } }, select: { id: true, employeeId: true, date: true, note: true, status: true }, orderBy: { createdAt: "asc" } }),
        prisma.lateStayGrace.findMany({ where: { status: "PENDING" }, select: { id: true, employeeId: true, workDate: true, stayedMinutes: true, reason: true }, orderBy: { requestedAt: "asc" } }),
        prisma.manpowerRequisition.findMany({ where: { status: { in: ["PENDING_HR", "RECRUITMENT_IN_PROGRESS"] } }, select: { id: true, reqNo: true, department: true, designation: true, vacancies: true, status: true, raisedAt: true }, orderBy: { raisedAt: "asc" } }),
        prisma.grievance.findMany({ where: { status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } }, select: { id: true, employeeId: true, subject: true, status: true, slaDeadline: true }, orderBy: { slaDeadline: "asc" } }),
        prisma.recruitmentRole.findMany({ where: { status: { in: ["Open", "JD Pending", "On Hold"] } }, select: { id: true, title: true, department: true, headcount: true, status: true } }),
        prisma.recruitmentCandidate.findMany({ select: { id: true, name: true, positionTitle: true, stage: true } }),
        prisma.training.findMany({ where: { planYear: planYearOf(today) }, select: { id: true, title: true, status: true, startDate: true } }),
        prisma.induction.findMany({ where: { status: "IN_PROGRESS" }, select: { id: true, employeeId: true, startDate: true, tasks: { select: { doneAt: true } } } }),
        prisma.issuedItem.findMany({ where: { status: "ISSUED", replaceDueOn: { not: null } }, select: { id: true, employeeId: true, itemName: true, replaceDueOn: true } }),
        prisma.reviewCycle.findFirst({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" }, include: { appraisals: { select: { id: true, employeeId: true, status: true } } } }),
        prisma.complianceLog.count({ where: { logDate: { gte: addDays(today, -30) } } }),
    ]);
    // Only measured staff: other people's punches and leave are not counted.
    const ids = new Set(emps.map((e) => e.EMPNO));
    const mine = <T extends { employeeId: string }>(l: T[]) => l.filter((x) => ids.has(x.employeeId));
    return { today, monthStart, emps, attendance: mine(attendance), onLeaveApps: mine(onLeaveApps), pendingLeave: mine(pendingLeave), pendingReg: mine(pendingReg), pendingLate: mine(pendingLate), reqs, grievances: mine(grievances), roles, cands, trainings, inductions: mine(inductions), issued: mine(issued), cycle, nonCompliance };
}
type Snap = Awaited<ReturnType<typeof load>>;

function derive(s: Snap) {
    const live = s.emps.filter((e) => e.status !== "EXITED");
    const onLeaveIds = new Set(s.onLeaveApps.map((a) => a.employeeId));
    const punched = new Set(s.attendance.filter((a) => a.punchIn).map((a) => a.employeeId));
    const lateIds = new Set(s.attendance.filter((a) => a.isLate).map((a) => a.employeeId));
    const notPunched = live.filter((e) => !punched.has(e.EMPNO) && !onLeaveIds.has(e.EMPNO));
    const joined = live.filter((e) => e.dateOfJoining && keyOf(e.dateOfJoining)! >= s.monthStart);
    const exits = s.emps.filter((e) => e.exitDate && keyOf(e.exitDate)! >= s.monthStart && keyOf(e.exitDate)! <= s.today);
    const probation = live.filter((e) => e.probationEndDate && keyOf(e.probationEndDate)! >= s.today && keyOf(e.probationEndDate)! <= addDays(s.today, 30));
    const birthdays = live.map((e) => ({ e, md: monthDayOf(e.dateOfBirth) })).filter((x) => x.md).map((x) => ({ e: x.e, in: daysUntilAnnual(s.today, x.md!) })).filter((x) => x.in <= 7).sort((a, b) => a.in - b.in);
    const overdueItems = s.issued.filter((i) => (i.replaceDueOn as string) < s.today);
    const overdueIssues = s.grievances.filter((g) => g.slaDeadline.getTime() < Date.now());
    return { live, onLeaveIds, punched, lateIds, notPunched, joined, exits, probation, birthdays, overdueItems, overdueIssues };
}

/** GET /api/hr-dashboard/overview */
export const overview = async (_req: HrmsRequest, res: Response) => {
    const s = await load();
    const d = derive(s);
    const dept: Record<string, number> = {}, type: Record<string, number> = {};
    for (const e of d.live) { const k = e.department?.trim() || "Not set"; dept[k] = (dept[k] ?? 0) + 1; type[e.employmentType] = (type[e.employmentType] ?? 0) + 1; }
    const stage: Record<string, number> = {};
    for (const c of s.cands) stage[c.stage] = (stage[c.stage] ?? 0) + 1;
    const appr: Record<string, number> = {};
    for (const a of s.cycle?.appraisals ?? []) appr[a.status] = (appr[a.status] ?? 0) + 1;
    const open = s.reqs.filter((r) => r.status === "PENDING_HR").reduce((t, r) => t + r.vacancies, 0);
    return res.json({
        success: true, asOf: s.today,
        people: {
            total: s.emps.filter((e) => e.status !== "EXITED").length, onLeaveToday: d.onLeaveIds.size, joinedThisMonth: d.joined.length, exitsThisMonth: d.exits.length,
            byDepartment: Object.entries(dept).map(([department, n]) => ({ department, n })).sort((a, b) => b.n - a.n),
            byType: Object.entries(type).map(([type, n]) => ({ type, n })).sort((a, b) => b.n - a.n),
        },
        today: { present: d.punched.size, late: d.lateIds.size, notPunchedYet: d.notPunched.length, onLeave: d.onLeaveIds.size },
        waiting: {
            leave: s.pendingLeave.length, regularisation: s.pendingReg.length, lateStay: s.pendingLate.length,
            requisitions: s.reqs.filter((r) => r.status === "PENDING_HR").length, issues: s.grievances.length, overdueIssues: d.overdueIssues.length,
        },
        hiring: { openRoles: s.roles.length, openPositions: s.roles.reduce((t, r) => t + r.headcount, 0), vacanciesWaitingHr: open, candidatesByStage: Object.entries(stage).map(([stage, n]) => ({ stage, n })).sort((a, b) => b.n - a.n) },
        development: {
            planYear: planYearOf(s.today), trainings: s.trainings.length, trainingsDone: s.trainings.filter((t) => t.status === "COMPLETED").length,
            inductionsInProgress: s.inductions.length, appraisalCycle: s.cycle?.name ?? null, appraisals: Object.entries(appr).map(([status, n]) => ({ status, n })),
        },
        compliance: { replacementOverdue: d.overdueItems.length, nonComplianceDays30: s.nonCompliance },
        upcoming: { probationEnding: d.probation.length, birthdaysThisWeek: d.birthdays.length },
    });
};

const nameOf = (emps: Snap["emps"]) => { const m = new Map(emps.map((e) => [e.EMPNO, e])); return (id: string) => m.get(id)?.name?.trim() ?? id; };
const subOf = (emps: Snap["emps"]) => { const m = new Map(emps.map((e) => [e.EMPNO, e])); return (id: string) => [m.get(id)?.department, m.get(id)?.designation].filter(Boolean).join(" · ") || undefined; };
const peopleRows = (list: Snap["emps"], tag?: (e: Snap["emps"][number]) => string | undefined): DetailRow[] =>
    list.slice().sort((a, b) => a.name.localeCompare(b.name)).map((e) => ({ id: e.EMPNO, title: e.name.trim(), sub: [e.EMPNO, e.department, e.designation].filter(Boolean).join(" · "), tag: tag?.(e), link: empLink(e.EMPNO) }));
const fmtDay = (d: Date | string | null | undefined) => (typeof d === "string" ? d : keyOf(d) ?? "");

/** GET /api/hr-dashboard/detail?kind=...&value=... - what sits behind a number. */
export const detail = async (req: HrmsRequest, res: Response) => {
    const kind = String(req.query.kind ?? "");
    const value = String(req.query.value ?? "");
    const s = await load();
    const d = derive(s);
    const nm = nameOf(s.emps), sub = subOf(s.emps);
    const live = d.live;
    let out: Detail | null = null;

    switch (kind) {
        case "headcount": out = { title: "Everyone on the books", rows: peopleRows(live, (e) => e.employmentType) }; break;
        case "department": out = { title: `${value}`, note: "People in this department", rows: peopleRows(live.filter((e) => (e.department?.trim() || "Not set") === value), (e) => e.employmentType) }; break;
        case "type": out = { title: `${value}`, note: "People of this employment type", rows: peopleRows(live.filter((e) => e.employmentType === value), (e) => e.department ?? undefined) }; break;
        case "joined": out = { title: "Joined this month", rows: peopleRows(d.joined, (e) => fmtDay(e.dateOfJoining)) }; break;
        case "exits": out = { title: "Leaving this month", rows: peopleRows(d.exits, (e) => fmtDay(e.exitDate)), moduleLink: { label: "Open exits", path: "/hrms/exit" } }; break;
        case "present": out = { title: "Punched in today", rows: peopleRows(live.filter((e) => d.punched.has(e.EMPNO))), moduleLink: { label: "Open attendance", path: "/hrms/attendance/compliance" } }; break;
        case "late": out = { title: "Late today", rows: peopleRows(live.filter((e) => d.lateIds.has(e.EMPNO))), moduleLink: { label: "Open attendance", path: "/hrms/attendance/compliance" } }; break;
        case "notpunched": out = { title: "Not punched in yet", note: "Not on approved leave and no punch so far today.", rows: peopleRows(d.notPunched), moduleLink: { label: "Open attendance", path: "/hrms/attendance/compliance" } }; break;
        case "onleave": out = {
            title: "On leave today", moduleLink: { label: "Open leave", path: "/hrms/leave" },
            rows: s.onLeaveApps.map((a) => ({ id: a.employeeId, title: nm(a.employeeId), sub: sub(a.employeeId), tag: `${leaveLabel(a.leaveType)}${a.halfDay ? " (half day)" : ""} · ${fmtDay(a.startDate)} to ${fmtDay(a.endDate)}`, link: empLink(a.employeeId) })),
        }; break;
        case "leave": out = {
            title: "Leave waiting for approval", moduleLink: { label: "Open leave", path: "/hrms/leave" },
            rows: s.pendingLeave.map((a) => ({ id: a.id, title: nm(a.employeeId), sub: `${leaveLabel(a.leaveType)}${a.halfDay ? " (half day)" : ""} · ${fmtDay(a.startDate)} to ${fmtDay(a.endDate)}`, tag: `applied ${fmtDay(a.appliedAt)}`, link: "/hrms/leave" })),
        }; break;
        case "regularisation": out = {
            title: "Attendance corrections waiting", moduleLink: { label: "Open leave", path: "/hrms/leave" },
            rows: s.pendingReg.map((r) => ({ id: r.id, title: nm(r.employeeId), sub: `${fmtDay(r.date)} · ${r.note}`.slice(0, 140), tag: r.status === "FORWARDED" ? "sent by department head" : "new", link: "/hrms/leave" })),
        }; break;
        case "latestay": out = {
            title: "Late-stay requests waiting", moduleLink: { label: "Open late-stay approvals", path: "/hrms/late-stay" },
            rows: s.pendingLate.map((r) => ({ id: r.id, title: nm(r.employeeId), sub: `${r.workDate} · stayed ${r.stayedMinutes} min · ${r.reason}`.slice(0, 140), link: "/hrms/late-stay" })),
        }; break;
        case "requisitions": out = {
            title: "Requisitions waiting for HR", moduleLink: { label: "Open manpower requisitions", path: "/hrms/manpower" },
            rows: s.reqs.filter((r) => r.status === "PENDING_HR").map((r) => ({ id: r.id, title: `${r.reqNo} · ${r.designation}`, sub: `${r.department} · ${r.vacancies} vacanc${r.vacancies === 1 ? "y" : "ies"}`, tag: `raised ${fmtDay(r.raisedAt)}`, link: "/hrms/manpower" })),
        }; break;
        case "issues": out = {
            title: "Open issues", moduleLink: { label: "Open issue management", path: "/hrms/grievance" },
            rows: s.grievances.map((g) => ({ id: g.id, title: g.subject, sub: nm(g.employeeId), tag: g.slaDeadline.getTime() < Date.now() ? "overdue" : `answer by ${fmtDay(g.slaDeadline)}`, link: "/hrms/grievance" })),
        }; break;
        case "overdueissues": out = {
            title: "Issues past their answer date", moduleLink: { label: "Open issue management", path: "/hrms/grievance" },
            rows: d.overdueIssues.map((g) => ({ id: g.id, title: g.subject, sub: nm(g.employeeId), tag: `was due ${fmtDay(g.slaDeadline)}`, link: "/hrms/grievance" })),
        }; break;
        case "roles": out = {
            title: "Open roles", moduleLink: { label: "Open recruitment", path: "/hrms/recruitment" },
            rows: s.roles.map((r) => ({ id: r.id, title: r.title, sub: `${r.department ?? "-"} · ${r.headcount} position${r.headcount === 1 ? "" : "s"}`, tag: r.status, link: "/hrms/recruitment" })),
        }; break;
        case "stage": out = {
            title: `Candidates: ${value}`, moduleLink: { label: "Open recruitment", path: "/hrms/recruitment" },
            rows: s.cands.filter((c) => c.stage === value).map((c) => ({ id: c.id, title: c.name, sub: c.positionTitle, link: "/hrms/recruitment" })),
        }; break;
        case "trainings": out = {
            title: "Trainings this year", moduleLink: { label: "Open training", path: "/hrms/training" },
            rows: s.trainings.map((t) => ({ id: t.id, title: t.title, sub: t.startDate ?? undefined, tag: t.status, link: "/hrms/training" })),
        }; break;
        case "inductions": out = {
            title: "Inductions in progress", moduleLink: { label: "Open induction", path: "/hrms/induction" },
            rows: s.inductions.map((i) => { const done = i.tasks.filter((t) => t.doneAt).length; return { id: i.id, title: nm(i.employeeId), sub: sub(i.employeeId), tag: `${done} of ${i.tasks.length} done`, link: "/hrms/induction" }; }),
        }; break;
        case "appraisals": out = {
            title: value ? `Appraisals: ${value}` : "Appraisals", moduleLink: { label: "Open performance reviews", path: "/hrms/performance" },
            rows: (s.cycle?.appraisals ?? []).filter((a) => !value || a.status === value).map((a) => ({ id: a.id, title: nm(a.employeeId), sub: sub(a.employeeId), tag: a.status, link: "/hrms/performance" })),
        }; break;
        case "overdueitems": out = {
            title: "Uniform, shoes and ID replacements past its date.", moduleLink: { label: "Open records", path: "/hrms/employee-records" },
            rows: d.overdueItems.map((i) => ({ id: i.id, title: nm(i.employeeId), sub: i.itemName, tag: `was due ${i.replaceDueOn}`, link: "/hrms/employee-records" })),
        }; break;
        case "probation": out = {
            title: "Probation ending within 30 days",
            rows: peopleRows(d.probation, (e) => fmtDay(e.probationEndDate)),
        }; break;
        case "birthdays": out = {
            title: "Birthdays this week",
            rows: d.birthdays.map((b) => ({ id: b.e.EMPNO, title: b.e.name.trim(), sub: [b.e.department, b.e.designation].filter(Boolean).join(" · "), tag: b.in === 0 ? "today" : b.in === 1 ? "tomorrow" : `in ${b.in} days`, link: empLink(b.e.EMPNO) })),
        }; break;
        default: return res.status(400).json({ success: false, message: "Unknown item." });
    }
    return res.json({ success: true, ...out, count: out.rows.length });
};
