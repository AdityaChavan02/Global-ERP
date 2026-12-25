import { renderPayrollWorkbook } from "../services/payrollWorkbook.service";
import { payslipOpen, PAYSLIP_HELD_MESSAGE, seesEarly } from "../utils/payslipRelease";
import { payrollLevelFor } from "../utils/areaAccess";
import { Response } from "express";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { HrmsRequest } from "../middleware/rbac";
import { planPayslipMail, sendPayslipMail, confirmPayroll, markReviewed, clearReviews, getConfirmation, buildPdfData, fullEarningsForPdf } from "../services/payslipMail.service";
import { renderPayslipPdf } from "../services/payslipPdf.service";
import { isValidEmail, getMailStatus } from "../services/mailService";

const isOwn = (req: HrmsRequest, empNo: string) => !!empNo && empNo === (req.user?.employee_id ?? req.user?.empno ?? req.employee?.EMPNO);

const monthYear = (src: any) => {
    const month = Number(src?.month), year = Number(src?.year);
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2020 || year > 2100) return null;
    return { month, year };
};

export const getMailPlanController = async (req: HrmsRequest, res: Response) => {
    const my = monthYear(req.query);
    if (!my) return res.status(400).json({ success: false, message: "Choose a month and year." });
    const plan = await planPayslipMail(my.month, my.year);
    return res.json({ success: true, plan, mail: getMailStatus() });
};

export const sendMailController = async (req: HrmsRequest, res: Response) => {
    const my = monthYear(req.body);
    if (!my) return res.status(400).json({ success: false, message: "Choose a month and year." });
    const only = Array.isArray(req.body?.empNos) ? req.body.empNos.map(String).slice(0, 500) : undefined;
    try {
        const report = await sendPayslipMail(my.month, my.year, { onlyEmpNos: only, resend: req.body?.resend === true, sentBy: req.user?.email });
        return res.json({ success: report.message ? false : true, report, message: report.message });
    } catch (e: any) {
        console.error("send payslip mail failed:", e);
        return res.status(500).json({ success: false, message: "We couldn't send the payslips. Nothing further was sent just now. Please try again." });
    }
};

export const confirmPayrollController = async (req: HrmsRequest, res: Response) => {
    const my = monthYear(req.body);
    if (!my) return res.status(400).json({ success: false, message: "Choose a month and year." });
    const c = await getConfirmation(my.month, my.year);
    const me = req.employee?.EMPNO;
    if (!me || me !== c.confirmerEmpno) {
        return res.status(403).json({ success: false, message: "Only the person who confirms payroll (Finance and Compliance) can do this." });
    }
    try {
        await confirmPayroll(my.month, my.year, me);
        return res.json({ success: true, confirmation: await getConfirmation(my.month, my.year) });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e?.message ?? "We couldn't confirm that just now. Please try again." });
    }
};

export const unconfirmPayrollController = async (req: HrmsRequest, res: Response) => {
    const my = monthYear(req.body);
    if (!my) return res.status(400).json({ success: false, message: "Choose a month and year." });
    const c = await getConfirmation(my.month, my.year);
    if (!req.employee?.EMPNO || req.employee.EMPNO !== c.confirmerEmpno) {
        return res.status(403).json({ success: false, message: "Only the person who confirms payroll can withdraw a confirmation." });
    }
    await prisma.payrollConfirmation.deleteMany({ where: { organizationId: DEFAULT_ORG_ID, payMonth: my.month, payYear: my.year } });
    await clearReviews(my.month, my.year);
    return res.json({ success: true, confirmation: await getConfirmation(my.month, my.year) });
};

export const reviewPayslipController = async (req: HrmsRequest, res: Response) => {
    const my = monthYear(req.body);
    const empNo = String(req.body?.empNo ?? "").trim().slice(0, 40);
    if (!my || !empNo) return res.status(400).json({ success: false, message: "Choose a month, year and payslip." });
    try {
        await markReviewed(my.month, my.year, empNo, req.employee?.EMPNO ?? req.user?.email ?? "unknown");
        const plan = await planPayslipMail(my.month, my.year);
        return res.json({ success: true, review: plan.review });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e?.message ?? "Could not mark it checked." });
    }
};

export const getMailLogController = async (req: HrmsRequest, res: Response) => {
    const my = monthYear(req.query);
    if (!my) return res.status(400).json({ success: false, message: "Choose a month and year." });
    const rows = await prisma.payslipMailLog.findMany({ where: { payMonth: my.month, payYear: my.year }, orderBy: { createdAt: "desc" }, take: 200 });
    return res.json({ success: true, data: rows });
};

// GET /payslips/pdf/:empNo/:month/:year : the stored payslip as a PDF (HR, or the person themself via the route guard).
export const getPayslipPdfController = async (req: HrmsRequest, res: Response) => {
    const empNo = String(req.params.empNo);
    const my = monthYear({ month: req.params.month, year: req.params.year });
    if (!my) return res.status(400).json({ success: false, message: "Bad month or year." });
    if (!(await payslipOpen(my.month, my.year)) && !(await seesEarly(req, empNo))) return res.status(403).json({ success: false, message: PAYSLIP_HELD_MESSAGE });
    const data = await buildPdfData(empNo, my.month, my.year, isOwn(req, empNo));
    if (!data) return res.status(404).json({ success: false, message: "We couldn't find payslip. It may have been moved or removed." });
    const pdf = await renderPayslipPdf(data);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="Payslip_${empNo.replace(/[^A-Za-z0-9_-]/g, "")}_${my.month}-${my.year}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(pdf);
};

// POST /payslips/render-pdf : draws a PDF from payslip figures shown on screen (the payroll preview). Nothing is stored.
export const renderPayslipPdfController = async (req: HrmsRequest, res: Response) => {
    const b = req.body ?? {};
    const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const s = (v: unknown, max = 120) => (v == null ? null : String(v).slice(0, max));
    const mask = (v: unknown) => { const t = String(v ?? "").replace(/\s+/g, ""); return t.length <= 4 ? t : "X".repeat(t.length - 4) + t.slice(-4); };
    try {
        // Your own payslip is drawn from the saved record, with your bank and statutory details in full.
        const empNo = String(b.empNo ?? b.employeeCode ?? "");
        const my = monthYear({ month: b.payMonth, year: b.payYear });
        if (my && isOwn(req, empNo) && !(await payslipOpen(my.month, my.year)) && !(await seesEarly(req, empNo))) return res.status(403).json({ success: false, message: PAYSLIP_HELD_MESSAGE });
        const saved = my && isOwn(req, empNo) ? await buildPdfData(empNo, my.month, my.year, true) : null;
        const pdf = await renderPayslipPdf(saved ?? {
            employeeName: s(b.employeeName ?? b.name) ?? "Employee",
            empNo: s(b.empNo ?? b.employeeCode) ?? "-",
            designation: s(b.designation), department: s(b.department), dateOfJoining: s(b.dateOfJoining),
            bankName: s(b.bankName), bankAccount: b.bankAccount && b.bankAccount !== "-" ? mask(b.bankAccount) : null,
            pan: b.pan && b.pan !== "-" ? mask(b.pan) : null, uan: b.uan && b.uan !== "-" ? s(b.uan) : null,
            payMonth: n(b.payMonth) || 1, payYear: n(b.payYear) || new Date().getFullYear(),
            totalDays: n(b.totalDays) || 30, paidDays: n(b.paidDays), lopDays: n(b.lopDays),
            workedDays: n(b.workedDays), holidayDays: n(b.holidayDays), weeklyOffDays: n(b.weeklyOffDays),
            arrearDays: n(b.arrearDays), arrearAdjusted: n(b.arrearAdjusted), arrearBalance: n(b.arrearBalance), leaveAdjusted: n(b.leaveAdjusted),
            clEarned: n(b.clEarned), clTaken: n(b.clTaken), clBalance: n(b.clBalance),
            basicSalary: n(b.basicSalary), hra: n(b.hra), conveyance: n(b.conveyance), medicalAllowance: n(b.medicalAllowance), flexiAllowance: n(b.flexiAllowance),
            overtime: n(b.overtime), otHours: n(b.otHours), grossEarnings: n(b.grossEarnings),
...fullEarningsForPdf({ totalDays: n(b.totalDays) || 30, paidDays: n(b.paidDays), lopDays: n(b.lopDays), basicSalary: n(b.basicSalary), hra: n(b.hra), conveyance: n(b.conveyance), medicalAllowance: n(b.medicalAllowance), flexiAllowance: n(b.flexiAllowance),                fullBasic: b.fullBasic == null ? null : n(b.fullBasic), fullHra: b.fullHra == null ? null : n(b.fullHra), fullConveyance: b.fullConveyance == null ? null : n(b.fullConveyance), fullMedical: b.fullMedical == null ? null : n(b.fullMedical), fullFlexi: b.fullFlexi == null ? null : n(b.fullFlexi), lopAmount: b.lopAmount == null ? null : n(b.lopAmount) }),
            epf: n(b.epf), esi: n(b.esi), pt: n(b.pt), tds: n(b.tds), advance: n(b.advance), emi: n(b.emi), totalDeductions: n(b.totalDeductions), netPayable: n(b.netPayable),
        });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Cache-Control", "no-store");
        return res.send(pdf);
    } catch (e) {
        console.error("render payslip pdf failed:", e);
        return res.status(500).json({ success: false, message: "Could not draw the payslip." });
    }
};

// Department mailboxes ---------------------------------------------------------
export const listDepartmentEmailsController = async (_req: HrmsRequest, res: Response) => {
    const rows = await prisma.departmentEmail.findMany({ where: { organizationId: DEFAULT_ORG_ID }, orderBy: { department: "asc" } });
    const depts = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { department: true }, distinct: ["department"] });
    return res.json({ success: true, data: rows.map((r) => ({ department: r.department, email: r.email })), knownDepartments: depts.map((d) => d.department).filter(Boolean) });
};

export const saveDepartmentEmailsController = async (req: HrmsRequest, res: Response) => {
    const items = (req.body?.items ?? []) as { department?: string; email?: string }[];
    if (!Array.isArray(items) || items.length > 100) return res.status(400).json({ success: false, message: "Send a list of departments and emails." });
    const clean = items.map((i) => ({ department: String(i.department ?? "").trim().replace(/\s+/g, " ").slice(0, 80), email: String(i.email ?? "").trim().toLowerCase() }));
    const bad = clean.find((i) => !i.department || !isValidEmail(i.email));
    if (bad) return res.status(400).json({ success: false, message: `Check the department and email for "${bad.department || "(blank)"}".` });
    await prisma.$transaction([
        prisma.departmentEmail.deleteMany({ where: { organizationId: DEFAULT_ORG_ID, department: { notIn: clean.map((c) => c.department) } } }),
        ...clean.map((c) => prisma.departmentEmail.upsert({
            where: { organizationId_department: { organizationId: DEFAULT_ORG_ID, department: c.department } },
            create: { department: c.department, email: c.email, updatedBy: req.user?.email, organizationId: DEFAULT_ORG_ID },
            update: { email: c.email, updatedBy: req.user?.email },
        })),
    ]);
    return res.json({ success: true, saved: clean.length });
};

/** GET /api/payslips/workbook?month=YYYY-MM - one Excel file: register, leave and arrears, punch record, OT & advance, payroll. */
export const getPayrollWorkbookController = async (req: HrmsRequest, res: Response) => {
    const m = /^(\d{4})-(\d{2})$/.exec(String(req.query.month ?? ""));
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return res.status(400).json({ success: false, message: "month must be YYYY-MM" });
    try {
        const buffer = await renderPayrollWorkbook(Number(m[1]), Number(m[2]));
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="Payroll-${m[1]}-${m[2]}.xlsx"`);
        res.setHeader("Content-Length", String(buffer.length));
        return res.status(200).send(buffer);
    } catch (error) {
        console.error("Payroll workbook error:", error);
        return res.status(500).json({ success: false, message: "We couldn't build the payroll workbook just now. Please try again." });
    }
};
