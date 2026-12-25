import { getMyAdvanceEmi, chooseMyRepayment, getMyFeatures, markFeatureSeen, listEmiPlans, saveEmi } from "../controllers/advanceEmiController";
import { stampCache } from "../middleware/stampCache";
import { rateLimit } from "../middleware/security";
import { listOvertime, setOvertime } from "../controllers/overtimeController";
import { Router } from "express";
import {
  generatePayslip,
  generateBulkPayslips,
  getPayslipsByMonth,
  getPayslipsByEmployee,
  getPayslip,
  getCurrentPayPeriod,
  deletePayslip,
} from "../controllers/payslipController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { requireArea, ownerOrPayroll } from "../utils/areaAccess";
import { getDiwaliBonus } from "../controllers/bonusController";
import { getAdvanceDeductions, saveAdvanceDeductions, getAdvanceAccount, getMyAdvanceAccount, addAdvanceRepayment } from "../controllers/advanceController";

import {
  getMailPlanController, sendMailController, reviewPayslipController, confirmPayrollController, unconfirmPayrollController, getMailLogController,
  getPayslipPdfController, getPayrollWorkbookController, renderPayslipPdfController, listDepartmentEmailsController, saveDepartmentEmailsController,
} from "../controllers/payslipMailController";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// HR only: generating, bulk-generating, listing-by-month, and deleting
// payslips are all back-office actions, never available to an employee.
router.post("/payslips/generate", ...globalMiddlewares, requireArea("payroll"), generatePayslip);
router.post("/payslips/generate-bulk", ...globalMiddlewares, requireArea("payroll"), generateBulkPayslips);
router.get("/payslips", ...globalMiddlewares, requireArea("payroll"), getPayslipsByMonth);
// Must be registered before the /payslips/:empNo param route below, or
// Express would match "current-period" as an :empNo value.
router.get("/payslips/current-period", ...globalMiddlewares, requireArea("payroll"), stampCache, getCurrentPayPeriod);
router.delete("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireArea("payroll"), deletePayslip);

// Emailing payslips: the plan (who gets what), the send, payroll confirmation, the log, and the department mailboxes.
router.get("/payslips/mail-plan", ...globalMiddlewares, requireArea("payroll"), getMailPlanController);
router.post("/payslips/send-mail", ...globalMiddlewares, requireArea("payroll"), sendMailController);
router.post("/payslips/confirm", ...globalMiddlewares, requireArea("payroll"), confirmPayrollController);
router.post("/payslips/unconfirm", ...globalMiddlewares, requireArea("payroll"), unconfirmPayrollController);
router.post("/payslips/review", ...globalMiddlewares, requireArea("payroll"), rateLimit({ windowMs: 60_000, max: 120 }), reviewPayslipController);
router.get("/payslips/workbook", ...globalMiddlewares, requireArea("payroll"), getPayrollWorkbookController);
router.get("/payslips/mail-log", ...globalMiddlewares, requireArea("payroll"), getMailLogController);
router.post("/payslips/render-pdf", ...globalMiddlewares, renderPayslipPdfController);
router.get("/payslips/department-emails", ...globalMiddlewares, requireArea("payroll"), listDepartmentEmailsController);
router.put("/payslips/department-emails", ...globalMiddlewares, requireArea("payroll"), saveDepartmentEmailsController);
router.get("/payslips/pdf/:empNo/:month/:year", ...globalMiddlewares, ownerOrPayroll("empNo"), getPayslipPdfController);

// Salary advances recovered per month. HR only.
router.get("/payroll/overtime", ...globalMiddlewares, requireArea("payroll"), listOvertime);
router.put("/payroll/overtime/:empNo", ...globalMiddlewares, requireArea("payroll"), setOvertime);

router.get("/payroll/advances", ...globalMiddlewares, requireArea("payroll"), getAdvanceDeductions);
router.put("/payroll/advances", ...globalMiddlewares, requireArea("payroll"), saveAdvanceDeductions);
router.get("/my-advance", ...globalMiddlewares, getMyAdvanceAccount);
router.get("/my-advance-emi", ...globalMiddlewares, getMyAdvanceEmi);
router.post("/my-advance-emi/choose", ...globalMiddlewares, chooseMyRepayment);
router.get("/my-features", ...globalMiddlewares, getMyFeatures);
router.post("/my-features/seen", ...globalMiddlewares, markFeatureSeen);
router.get("/payroll/emi-plans", ...globalMiddlewares, requireArea("payroll"), listEmiPlans);
router.post("/payroll/emi-plans", ...globalMiddlewares, requireArea("payroll"), saveEmi);
router.put("/payroll/emi-plans/:id", ...globalMiddlewares, requireArea("payroll"), saveEmi);
router.get("/payroll/advances/account/:empNo", ...globalMiddlewares, requireArea("payroll"), getAdvanceAccount);
router.post("/payroll/advances/account/:empNo", ...globalMiddlewares, requireArea("payroll"), addAdvanceRepayment);

// Diwali bonus sheet (not on payslips). Finance and senior management only.
router.get("/payroll/diwali-bonus", ...globalMiddlewares, requireArea("payroll"), getDiwaliBonus);

// Money stays private: only the employee themself, HR or senior management may view a payslip.
// A manager - even of that employee's department - never sees salary or payslips.
router.get("/payslips/:empNo", ...globalMiddlewares, ownerOrPayroll("empNo"), getPayslipsByEmployee);
router.get("/payslip/:empNo/:month/:year", ...globalMiddlewares, ownerOrPayroll("empNo"), getPayslip);

export default router;
