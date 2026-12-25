import { Router, Response, NextFunction } from "express";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, HrmsRequest } from "../middleware/rbac";
import { grantsFor, requireArea } from "../utils/areaAccess";

/** The organisation chart and the HR monthly figures. Counts and names only: no pay, no identity numbers. */
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext, requireArea("hr_preview"));

/** Open to whoever sees one of these areas for the whole company. */
const anyOf = (...areas: string[]) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
    try {
        const g = await grantsFor(req);
        if (areas.some((a) => g[a]?.scope === "ALL")) return next();
        res.status(403).json({ success: false, message: "You do not have access to this page." });
    } catch (e) { next(e); }
};

router.get("/org", anyOf("employees", "dashboard", "insights", "hr_reports"), async (_req: HrmsRequest, res: Response) => {
    const rows = await prisma.employee.findMany({ where: { deletedAt: null, status: { not: "EXITED" } }, select: { EMPNO: true, name: true, designation: true, department: true, reportingManagerId: true }, orderBy: { name: "asc" } });
    res.json({ success: true, people: rows.map((e) => ({ id: e.EMPNO, name: e.name.trim(), designation: e.designation, department: e.department, managerId: e.reportingManagerId })) });
});

const count = (values: (string | null | undefined)[]) => {
    const m = new Map<string, number>();
    for (const v of values) { const k = v?.trim() || "Not set"; m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

router.get("/reports", anyOf("hr_reports", "dashboard", "insights"), async (_req: HrmsRequest, res: Response) => {
    const now = new Date();
    const yearAgo = new Date(now.getTime() - 365 * 864e5);
    const soon = new Date(now.getTime() + 60 * 864e5);
    const [emps, docs, reqs, cands, trainings, assignments, forms, sheets] = await Promise.all([
        prisma.employee.findMany({ where: { deletedAt: null }, select: { EMPNO: true, name: true, department: true, designation: true, status: true, reportingManagerId: true, dateOfJoining: true, probationEndDate: true, exitDate: true, panNo: true, aadhaar: true, bankAccountNumber: true } }),
        prisma.employeeDocument.groupBy({ by: ["employeeId"], _count: { _all: true } }),
        prisma.manpowerRequisition.findMany({ where: { status: { not: "DRAFT" } }, select: { reqNo: true, designation: true, status: true, vacancies: true, roleId: true }, orderBy: { raisedAt: "desc" } }),
        prisma.recruitmentCandidate.findMany({ select: { stage: true, source: true, roleId: true, offeredCtc: true, rounds: { select: { status: true } } } }),
        prisma.training.findMany({ select: { status: true, cost: true } }),
        prisma.trainingAssignment.findMany({ select: { status: true, score: true } }),
        prisma.hrForm.findMany({ where: { status: { not: "CANCELLED" } }, select: { kind: true, status: true } }),
        prisma.hrForm.findMany({ where: { kind: "training_attendance", status: "DONE" }, select: { data: true } }),
    ]);
    const current = emps.filter((e) => e.status !== "EXITED");
    const nameOf = new Map(emps.map((e) => [e.EMPNO, e.name.trim()]));
    const withDocs = new Set(docs.map((d) => d.employeeId));
    const pending = current.map((e) => ({ e, missing: [!e.panNo && "PAN", !e.aadhaar && "Aadhaar", !e.bankAccountNumber && "Bank account", !e.dateOfJoining && "Joining date", !withDocs.has(e.EMPNO) && "Documents"].filter(Boolean) as string[] })).filter((x) => x.missing.length);
    const due = current.filter((e) => e.probationEndDate && e.probationEndDate <= soon).sort((a, b) => a.probationEndDate!.getTime() - b.probationEndDate!.getTime());
    const exits = emps.filter((e) => e.exitDate && e.exitDate >= yearAgo && e.exitDate <= now);
    const pairs = (title: string, head: string, rows: (string | number)[][]) => ({ title, columns: [head, "Count"], rows });
    const vacancy = reqs.map((r) => {
        const c = r.roleId ? cands.filter((x) => x.roleId === r.roleId) : [];
        const joined = c.filter((x) => x.stage === "Hired").length;
        return [r.reqNo, r.designation, r.status, r.vacancies, c.length,
            c.filter((x) => x.stage === "Hired" || x.rounds.some((o) => ["Cleared", "Completed", "Rejected"].includes(o.status))).length,
            c.filter((x) => x.stage === "Hired" || x.offeredCtc).length, joined, joined >= r.vacancies ? "Closed" : "Open"];
    });
    const history = sheets.flatMap((s) => {
        const d = s.data as { topic?: string; date?: string; trainer?: string; participants?: { person?: string; attendance?: string }[] };
        return (d.participants ?? []).filter((p) => p.person).map((p) => [nameOf.get(p.person!) ?? p.person!, p.person!, d.topic ?? "", d.date ?? "", d.trainer ?? "", p.attendance ?? ""]);
    }).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(b[3]).localeCompare(String(a[3])));
    res.set("Cache-Control", "no-store");
    res.json({
        success: true,
        tables: [
            { title: "Vacancy summary", columns: ["Requisition", "Designation", "Status", "Posts", "Screened", "Interviewed", "Offered", "Joined", "Vacancy"], rows: vacancy },
            { title: "Training history by employee (approved sheets)", columns: ["Employee", "ID", "Training", "Date", "Trainer", "Attendance"], rows: history },
            pairs(`Employee strength (${current.length})`, "Department", count(current.map((e) => e.department))),
            pairs("Strength by designation", "Designation", count(current.map((e) => e.designation))),
            { title: `Joining details and documents pending (${pending.length})`, columns: ["Employee", "ID", "Department", "Pending"], rows: pending.map(({ e, missing }) => [e.name.trim(), e.EMPNO, e.department ?? "", missing.join(", ")]) },
            { title: `Probation due in 60 days or overdue (${due.length})`, columns: ["Employee", "ID", "Manager", "Ends on"], rows: due.map((e) => [e.name.trim(), e.EMPNO, nameOf.get(e.reportingManagerId ?? "") ?? "", day(e.probationEndDate)]) },
            pairs("Manpower requisitions", "Status", count(reqs.map((r) => r.status))),
            pairs(`Recruitment funnel (${cands.length} candidates)`, "Stage", count(cands.map((c) => c.stage))),
            pairs("Candidates by source", "Source", count(cands.map((c) => c.source))),
            pairs(`Trainings (cost Rs ${trainings.reduce((s, t) => s + (t.cost ?? 0), 0).toLocaleString("en-IN")})`, "Status", count(trainings.map((t) => t.status))),
            pairs("Training attendance and assessment", "Result per person", count(assignments.map((a) => a.status))),
            { title: "HR and training forms", columns: ["Form", "In progress", "Completed", "Rejected"], rows: count(forms.map((f) => f.kind)).map(([k]) => [k.replace(/_/g, " "), ...["IN_PROGRESS", "DONE", "REJECTED"].map((s) => forms.filter((f) => f.kind === k && f.status === s).length)]) },
            { title: `Exits in the last 12 months (${exits.length})`, columns: ["Employee", "ID", "Department", "Left on"], rows: exits.map((e) => [e.name.trim(), e.EMPNO, e.department ?? "", day(e.exitDate)]) },
        ],
    });
});

export default router;
