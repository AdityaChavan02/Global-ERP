import { isHeadOf } from "../utils/headScope";
import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { hrWho, todayKey, addDays } from "../utils/hrAccess";
import { issueLetter, LETTER_SERIES } from "../services/letterNumber.service";

/**
 * HR reports: the vacancy report, the one-page HR summary, training effectiveness, a person's training history,
 * the salary history list (finance and director only) and numbering of relieving / termination letters.
 * Every report can be downloaded as CSV with ?format=csv.
 */

const csvCell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function sendCsv(res: Response, name: string, headers: string[], rows: (string | number | null | undefined)[][]) {
    const body = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${name}.csv"`);
    return res.send("﻿" + body);
}
const planYearOf = (d: string) => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const deny = (res: Response, msg = "Only HR and senior management can open these reports.") => res.status(403).json({ success: false, message: msg });

/** GET /api/hr-reports/vacancies - per department: what was asked for, what is with HR, in recruitment, filled and still open. */
export const vacancyReport = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    if (!who.canRead && !who.isDirector) return deny(res);
    const reqs = await prisma.manpowerRequisition.findMany({ where: { status: { not: "DRAFT" } }, orderBy: { raisedAt: "asc" } });
    const roleIds = reqs.map((r) => r.roleId).filter(Boolean) as string[];
    const hired = roleIds.length ? await prisma.recruitmentCandidate.groupBy({ by: ["roleId"], where: { roleId: { in: roleIds }, stage: "Hired" }, _count: true }) : [];
    const hiredByRole = new Map(hired.map((h) => [h.roleId as string, h._count]));
    const today = todayKey();
    const days = (iso: Date) => Math.max(0, Math.round((Date.parse(today) - Date.parse(iso.toISOString().slice(0, 10))) / 86400000));
    const byDept = new Map<string, { department: string; raised: number; asked: number; waitingHr: number; inRecruitment: number; filled: number; open: number; rejected: number; oldestOpenDays: number }>();
    for (const r of reqs) {
        const d = byDept.get(r.department) ?? { department: r.department, raised: 0, asked: 0, waitingHr: 0, inRecruitment: 0, filled: 0, open: 0, rejected: 0, oldestOpenDays: 0 };
        d.raised += 1;
        if (r.status === "REJECTED") d.rejected += r.vacancies;
        else {
            d.asked += r.vacancies;
            if (r.status === "PENDING_HR") { d.waitingHr += r.vacancies; d.oldestOpenDays = Math.max(d.oldestOpenDays, days(r.raisedAt)); }
            if (r.status === "RECRUITMENT_IN_PROGRESS" || r.status === "CLOSED" || r.status === "APPROVED") {
                const filled = Math.min(r.vacancies, r.roleId ? hiredByRole.get(r.roleId) ?? 0 : 0);
                d.filled += filled;
                if (r.status !== "CLOSED") { d.inRecruitment += r.vacancies - filled; d.oldestOpenDays = Math.max(d.oldestOpenDays, days(r.decidedAt ?? r.raisedAt)); }
            }
        }
        d.open = d.waitingHr + d.inRecruitment;
        byDept.set(r.department, d);
    }
    const data = [...byDept.values()].sort((a, b) => b.open - a.open || a.department.localeCompare(b.department));
    const total = data.reduce((t, d) => ({ raised: t.raised + d.raised, asked: t.asked + d.asked, waitingHr: t.waitingHr + d.waitingHr, inRecruitment: t.inRecruitment + d.inRecruitment, filled: t.filled + d.filled, open: t.open + d.open, rejected: t.rejected + d.rejected }), { raised: 0, asked: 0, waitingHr: 0, inRecruitment: 0, filled: 0, open: 0, rejected: 0 });
    if (req.query.format === "csv") return sendCsv(res, "vacancy-report", ["Department", "Requisitions", "Vacancies asked", "Waiting for HR", "In recruitment", "Filled", "Open now", "Rejected", "Oldest open (days)"], [...data, { department: "Total", ...total, oldestOpenDays: 0 }].map((d) => [d.department, d.raised, d.asked, d.waitingHr, d.inRecruitment, d.filled, d.open, d.rejected, d.oldestOpenDays || ""]));
    return res.json({ success: true, data, total });
};

/** GET /api/hr-reports/summary - the numbers a director or HR head looks at first. */
export const hrSummary = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    if (!who.canRead && !who.isDirector) return deny(res);
    const today = todayKey();
    const [emps, reqs, roles, cands, proposals, trainings, assignments, inductions, items, compliance, cycles] = await Promise.all([
        prisma.employee.findMany({ where: { status: "ACTIVE" }, select: { department: true, employmentType: true } }),
        prisma.manpowerRequisition.groupBy({ by: ["status"], _count: true, where: { status: { not: "DRAFT" } } }),
        prisma.recruitmentRole.findMany({ where: { status: { in: ["Open", "JD Pending", "On Hold"] } }, select: { headcount: true } }),
        prisma.recruitmentCandidate.groupBy({ by: ["stage"], _count: true }),
        prisma.salaryProposal.groupBy({ by: ["status"], _count: true }),
        prisma.training.findMany({ where: { planYear: planYearOf(today) }, select: { id: true, status: true, cost: true } }),
        prisma.trainingAssignment.findMany({ where: { training: { planYear: planYearOf(today) } }, select: { status: true } }),
        prisma.induction.groupBy({ by: ["status"], _count: true }),
        prisma.issuedItem.findMany({ where: { status: "ISSUED", replaceDueOn: { not: null } }, select: { replaceDueOn: true } }),
        prisma.complianceLog.count({ where: { logDate: { gte: addDays(today, -30) } } }),
        prisma.reviewCycle.findFirst({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" }, include: { appraisals: { select: { status: true } } } }),
    ]);
    const count = (rows: { _count: number; status?: string; stage?: string }[], key: string) => rows.find((r) => (r.status ?? r.stage) === key)?._count ?? 0;
    const dept: Record<string, number> = {}, type: Record<string, number> = {};
    for (const e of emps) { const d = e.department?.trim() || "Not set"; dept[d] = (dept[d] ?? 0) + 1; type[e.employmentType] = (type[e.employmentType] ?? 0) + 1; }
    const apprStatus: Record<string, number> = {};
    for (const a of cycles?.appraisals ?? []) apprStatus[a.status] = (apprStatus[a.status] ?? 0) + 1;
    return res.json({
        success: true, asOf: today,
        headcount: { total: emps.length, byDepartment: Object.entries(dept).map(([department, n]) => ({ department, n })).sort((a, b) => b.n - a.n), byType: type },
        requisitions: { waitingHr: count(reqs, "PENDING_HR"), inRecruitment: count(reqs, "RECRUITMENT_IN_PROGRESS"), closed: count(reqs, "CLOSED"), rejected: count(reqs, "REJECTED") },
        recruitment: { openRoles: roles.length, openPositions: roles.reduce((s, r) => s + r.headcount, 0), candidatesByStage: Object.fromEntries(cands.map((c) => [c.stage, c._count])) },
        salaryDecisions: { draft: count(proposals, "DRAFT"), withDirector: count(proposals, "PENDING_DIRECTOR"), withFinance: count(proposals, "PENDING_FINANCE"), fixed: count(proposals, "FIXED") },
        training: { planYear: planYearOf(today), trainings: trainings.length, completedTrainings: trainings.filter((t) => t.status === "COMPLETED").length, assigned: assignments.length, completedAssignments: assignments.filter((a) => a.status === "COMPLETED").length, cost: trainings.reduce((s, t) => s + (t.cost ?? 0), 0) },
        induction: { inProgress: count(inductions, "IN_PROGRESS"), complete: count(inductions, "COMPLETE") },
        uniformAndShoes: { replacementOverdue: items.filter((i) => (i.replaceDueOn as string) < today).length, nonComplianceDaysLast30: compliance },
        appraisal: cycles ? { cycle: cycles.name, byStatus: apprStatus, total: cycles.appraisals.length } : null,
    });
};

/** GET /api/hr-reports/training-effectiveness?year=2026-27 - per training and per department. */
export const trainingEffectiveness = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    if (!who.canRead && !who.isDirector) return deny(res);
    const year = /^\d{4}-\d{2}$/.test(String(req.query.year ?? "")) ? String(req.query.year) : planYearOf(todayKey());
    const trainings = await prisma.training.findMany({ where: { planYear: year }, include: { assignments: true }, orderBy: { startDate: "asc" } });
    const empIds = [...new Set(trainings.flatMap((t) => t.assignments.map((a) => a.employeeId)))];
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: empIds } }, select: { EMPNO: true, department: true } })).map((e) => [e.EMPNO, e.department?.trim() || "Not set"]));
    const rows = trainings.map((t) => {
        const a = t.assignments;
        const done = a.filter((x) => x.status === "COMPLETED");
        return {
            id: t.id, title: t.title, kind: t.kind, status: t.status, startDate: t.startDate, trainer: t.trainer ?? t.vendor ?? "",
            participants: a.length, completed: done.length, completionPct: a.length ? Math.round((done.length / a.length) * 100) : 0,
            noShow: a.filter((x) => x.status === "NO_SHOW").length,
            avgScore: avg(done.map((x) => x.score).filter((x): x is number => typeof x === "number")),
            avgFeedback: avg(a.map((x) => x.feedbackRating).filter((x): x is number => typeof x === "number")),
            reviewed: a.filter((x) => !!x.effectivenessNote).length, cost: t.cost ?? 0,
            costPerHead: t.cost && a.length ? Math.round(t.cost / a.length) : null,
        };
    });
    const dept = new Map<string, { department: string; assigned: number; completed: number; fb: number[] }>();
    for (const t of trainings) for (const a of t.assignments) {
        const d = emps.get(a.employeeId) ?? "Not set";
        const row = dept.get(d) ?? { department: d, assigned: 0, completed: 0, fb: [] };
        row.assigned++; if (a.status === "COMPLETED") row.completed++; if (typeof a.feedbackRating === "number") row.fb.push(a.feedbackRating);
        dept.set(d, row);
    }
    const byDepartment = [...dept.values()].map((d) => ({ department: d.department, assigned: d.assigned, completed: d.completed, completionPct: d.assigned ? Math.round((d.completed / d.assigned) * 100) : 0, avgFeedback: avg(d.fb) })).sort((a, b) => b.assigned - a.assigned);
    if (req.query.format === "csv") return sendCsv(res, `training-effectiveness-${year}`, ["Training", "Kind", "Status", "Start", "Trainer or vendor", "Participants", "Completed", "Completion %", "No show", "Average score", "Average feedback (1-5)", "Reviewed for effectiveness", "Cost (INR)", "Cost per head (INR)"], rows.map((r) => [r.title, r.kind, r.status, r.startDate, r.trainer, r.participants, r.completed, r.completionPct, r.noShow, r.avgScore, r.avgFeedback, r.reviewed, r.cost, r.costPerHead]));
    return res.json({ success: true, year, data: rows, byDepartment });
};

/** GET /api/hr-reports/training-of/:empNo - one person's training history. HR, senior management or the person. */
export const trainingOf = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    const empNo = String(req.params.empNo);
    if (!who.canRead && !who.isDirector && who.empno !== empNo && !isHeadOf(req, empNo)) return deny(res, "You can only see your own training history.");
    const rows = await prisma.trainingAssignment.findMany({ where: { employeeId: empNo }, include: { training: true }, orderBy: { assignedAt: "desc" } });
    const data = rows.map((a) => ({
        id: a.id, title: a.training.title, kind: a.training.kind, trainer: a.training.trainer ?? a.training.vendor ?? "", startDate: a.training.startDate, endDate: a.training.endDate,
        durationHours: a.training.durationHours, status: a.status, score: a.score, certificateNo: a.certificateNo, completedAt: a.completedAt, feedbackRating: a.feedbackRating,
    }));
    const hours = rows.filter((a) => a.status === "COMPLETED").reduce((s, a) => s + (a.training.durationHours ?? 0), 0);
    return res.json({ success: true, data, completed: rows.filter((a) => a.status === "COMPLETED").length, hours });
};

/** GET /api/hr-reports/salary-history - every fixed salary decision. Finance and the director only. */
export const salaryHistoryAll = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    if (!who.isFinance && !who.isDirector) return deny(res, "Only finance and the director can see salary history.");
    const rows = await prisma.salaryProposal.findMany({ where: { status: "FIXED", employeeId: { not: null } }, orderBy: { financeAt: "desc" }, take: 2000 });
    const data = rows.map((r) => ({
        id: r.id, employeeId: r.employeeId, name: r.subjectName, department: r.department, kind: r.kind, previousCtc: r.previousCtc, newCtc: r.financeAmount,
        changePct: r.previousCtc && r.financeAmount ? Math.round(((r.financeAmount - r.previousCtc) / r.previousCtc) * 1000) / 10 : null,
        designationFrom: r.designationFrom, designationTo: r.designationTo, effectiveDate: r.effectiveDate, fixedAt: r.financeAt, letterNo: r.letterNo,
    }));
    if (req.query.format === "csv") return sendCsv(res, "salary-history", ["Employee", "Department", "Kind", "Previous CTC", "New CTC", "Change %", "From designation", "To designation", "Effective", "Letter no."], data.map((d) => [d.name, d.department, d.kind, d.previousCtc, d.newCtc, d.changePct, d.designationFrom, d.designationTo, d.effectiveDate, d.letterNo]));
    return res.json({ success: true, data });
};

/** POST /api/hr-reports/letters/issue  { series: "RELIEVING" | "TERMINATION", employeeId, name } - numbers the letter once per person. */
export const issueExitLetter = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    if (!who.isHr) return deny(res, "Issue letters is done by HR. Please ask them if you need a hand.");
    const series = String(req.body?.series ?? "").toUpperCase();
    if (series !== "RELIEVING" && series !== "TERMINATION") return res.status(400).json({ success: false, message: "Choose relieving or termination." });
    const name = String(req.body?.name ?? "").trim().slice(0, 150) || null;
    const employeeId = String(req.body?.employeeId ?? "").trim().slice(0, 40) || null;
    if (!name && !employeeId) return res.status(400).json({ success: false, message: "Choose the employee." });
    const seriesKey = series === "RELIEVING" ? LETTER_SERIES.RELIEVING : LETTER_SERIES.TERMINATION;
    // The same person keeps the same number when the letter is opened again.
    const existing = await prisma.hrLetter.findFirst({ where: { series: seriesKey, ...(employeeId ? { employeeId } : { subjectName: name }) }, orderBy: { issuedAt: "desc" } });
    const letter = existing ?? await issueLetter({ series: seriesKey, subjectName: name, employeeId, issuedBy: who.empno, details: { lastWorkingDay: req.body?.lastWorkingDay ?? null } });
    return res.json({ success: true, letterNo: letter.letterNo, issuedAt: letter.issuedAt, reused: !!existing });
};

/** GET /api/hr-reports/letters - the register of numbered letters. */
export const letterRegister = async (req: HrmsRequest, res: Response) => {
    const who = await hrWho(req, "hr_reports");
    if (!who.canRead && !who.isDirector) return deny(res);
    const series = String(req.query.series ?? "");
    const rows = await prisma.hrLetter.findMany({ where: series ? { series } : {}, orderBy: { issuedAt: "desc" }, take: 500 });
    if (req.query.format === "csv") return sendCsv(res, "letter-register", ["Letter no.", "Kind", "Person", "Issued on"], rows.map((r) => [r.letterNo, r.series, r.subjectName, r.issuedAt.toISOString().slice(0, 10)]));
    return res.json({ success: true, data: rows.map((r) => ({ id: r.id, letterNo: r.letterNo, series: r.series, subjectName: r.subjectName, issuedAt: r.issuedAt })) });
};
