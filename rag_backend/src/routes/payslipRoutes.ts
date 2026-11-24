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
import { requireAuth, requireHrDepartment, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";
import { canSeeFinancials } from "../middleware/accessScope";
import { getDiwaliBonus } from "../controllers/bonusController";
import { getAdvanceDeductions, saveAdvanceDeductions } from "../controllers/advanceController";

import {
  getMailPlanController, sendMailController, confirmPayrollController, unconfirmPayrollController, getMailLogController,
  getPayslipPdfController, renderPayslipPdfController, listDepartmentEmailsController, saveDepartmentEmailsController,
} from "../controllers/payslipMailController";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// HR only: generating, bulk-generating, listing-by-month, and deleting
// payslips are all back-office actions, never available to an employee.
router.post("/payslips/generate", ...globalMiddlewares, requireHrDepartment, generatePayslip);
router.post("/payslips/generate-bulk", ...globalMiddlewares, requireHrDepartment, generateBulkPayslips);
router.get("/payslips", ...globalMiddlewares, requireHrDepartment, getPayslipsByMonth);
// Must be registered before the /payslips/:empNo param route below, or
// Express would match "current-period" as an :empNo value.
router.get("/payslips/current-period", ...globalMiddlewares, requireHrDepartment, getCurrentPayPeriod);
router.delete("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireHrDepartment, deletePayslip);

// Emailing payslips: the plan (who gets what), the send, payroll confirmation, the log, and the department mailboxes.
router.get("/payslips/mail-plan", ...globalMiddlewares, requireHrDepartment, getMailPlanController);
router.post("/payslips/send-mail", ...globalMiddlewares, requireHrDepartment, sendMailController);
router.post("/payslips/confirm", ...globalMiddlewares, requireHrDepartment, confirmPayrollController);
router.post("/payslips/unconfirm", ...globalMiddlewares, requireHrDepartment, unconfirmPayrollController);
router.get("/payslips/mail-log", ...globalMiddlewares, requireHrDepartment, getMailLogController);
router.post("/payslips/render-pdf", ...globalMiddlewares, renderPayslipPdfController);
router.get("/payslips/department-emails", ...globalMiddlewares, requireHrDepartment, listDepartmentEmailsController);
router.put("/payslips/department-emails", ...globalMiddlewares, requireHrDepartment, saveDepartmentEmailsController);
router.get("/payslips/pdf/:empNo/:month/:year", ...globalMiddlewares, requireEmployeeOwnership("empNo"), getPayslipPdfController);

// Salary advances recovered per month. HR only.
router.get("/payroll/advances", ...globalMiddlewares, requireHrDepartment, getAdvanceDeductions);
router.put("/payroll/advances", ...globalMiddlewares, requireHrDepartment, saveAdvanceDeductions);

// Diwali bonus sheet (not on payslips). HR and Senior only.
router.get("/payroll/diwali-bonus", ...globalMiddlewares, (req: any, res, next) =>
  canSeeFinancials(req) ? next() : res.status(403).json({ success: false, message: "Available to HR and senior management only" }), getDiwaliBonus);

// Money stays private: only the employee themself, HR or senior management may view a payslip.
// A manager - even of that employee's department - never sees salary or payslips.
router.get("/payslips/:empNo", ...globalMiddlewares, requireEmployeeOwnership("empNo"), getPayslipsByEmployee);
router.get("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireEmployeeOwnership("empNo"), getPayslip);

export default router;
