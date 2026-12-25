import { Router, Response } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, HrmsRequest } from "../middleware/rbac";
import { requireArea, usersHolding } from "../utils/areaAccess";
import { NotificationService } from "../services/notification.service";
import * as L from "../services/salaryLedger.service";

const router = Router();
const self = [authMiddleware, requireAuth, loadEmployeeContext];
const payroll = [...self, requireArea("payroll", { needAll: true })];
const me = (req: HrmsRequest) => String(req.user?.employee_id ?? req.user?.empno ?? "");
const text = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);
const run = (what: string, fn: (req: HrmsRequest, res: Response) => Promise<unknown>) => async (req: HrmsRequest, res: Response) => {
    try {
        await fn(req, res);
    } catch (e) {
        console.error(`[salary-ledger] ${what}:`, e);
        res.status(500).json({ success: false, message: `We couldn't ${what} just now. Please try again in a moment.` });
    }
};

router.get("/salary-ledger/export", ...payroll, run("make the salary ledger", async (_req, res) => {
    const buffer = await L.ledgerWorkbook();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="salary-ledger.xlsx"');
    res.send(buffer);
}));

router.get("/salary-ledger/queries", ...payroll, run("load the questions", async (_req, res) => res.json({ success: true, data: await L.openQueries() })));

router.put("/salary-ledger/queries/:id", ...payroll, run("save the reply", async (req, res) => {
    const reply = text(req.body?.reply);
    if (!reply) return res.status(400).json({ success: false, message: "Write a reply first." });
    const q = await L.resolveQuery(String(req.params.id), reply, me(req));
    if (!q) return res.status(404).json({ success: false, message: "That question was already answered." });
    await NotificationService.send({ recipientEmployeeId: q.emp_no, type: "salary_query", title: "Your salary question was answered", body: reply, relatedEntityType: "SalaryPreview", relatedEntityId: "me", dedupeKey: `salary_query:${req.params.id}` }).catch((e) => console.warn("[salary-ledger] notify:", e));
    res.json({ success: true });
}));

router.get("/salary-ledger/:empNo", ...payroll, run("load the salary ledger", async (req, res) => {
    const empNo = String(req.params.empNo);
    const [ledger, queries] = await Promise.all([L.ledgersFor([empNo]), L.queriesFor(empNo)]);
    res.json({ success: true, data: { rows: ledger.get(empNo) ?? [], queries } });
}));

router.put("/salary-ledger/:empNo/:year/:month", ...payroll, run("save the entry", async (req, res) => {
    const year = Number(req.params.year), month = Number(req.params.month);
    const raw = req.body?.paid;
    const paid = raw === null || raw === undefined || raw === "" ? null : Number(raw);
    if (!(month >= 1 && month <= 12 && year >= 2000 && year <= 2100) || (paid !== null && !(paid >= 0 && paid < 1e9))) return res.status(400).json({ success: false, message: "Check the amount and the month." });
    await L.saveEntry(String(req.params.empNo), year, month, paid, text(req.body?.reason), me(req));
    res.json({ success: true });
}));

router.get("/salary-preview", ...self, run("load your salary details", async (req, res) => res.json({ success: true, data: await L.previewFor(me(req)) })));
router.get("/salary-preview/current", ...self, run("load your salary details", async (req, res) => res.json({ success: true, data: await L.currentFor(me(req)) })));

router.post("/salary-preview/query", ...self, run("send your question", async (req, res) => {
    const message = text(req.body?.message);
    if (!message) return res.status(400).json({ success: false, message: "Write your question first." });
    if (Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata", day: "numeric" })) > L.QUERY_LAST_DAY) return res.status(400).json({ success: false, message: `Questions can be raised up to the ${L.QUERY_LAST_DAY}th of the month. Please speak to HR.` });
    const q = await L.raiseQuery(me(req), message);
    for (const { employee_id } of await usersHolding("payroll")) {
        await NotificationService.send({ recipientEmployeeId: employee_id, type: "salary_query", title: `Salary question for ${L.monthLabel(q.month, q.year)}`, body: `${me(req)}: ${message}`, relatedEntityType: "SalaryQuery", relatedEntityId: q.id, requiresAction: true, dedupeKey: `salary_query:${q.id}:${employee_id}` }).catch((e) => console.warn("[salary-ledger] notify:", e));
    }
    res.json({ success: true });
}));

export default router;
