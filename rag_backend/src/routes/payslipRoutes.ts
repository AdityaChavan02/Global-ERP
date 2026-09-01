import { Router } from "express";
import {
  generatePayslip,
  generateBulkPayslips,
  getPayslipsByMonth,
  getPayslipsByEmployee,
  getPayslip,
  deletePayslip,
} from "../controllers/payslipController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// HR only: generating, bulk-generating, listing-by-month, and deleting
// payslips are all back-office actions, never available to an employee.
router.post("/payslips/generate", ...globalMiddlewares, requireHrDepartment, generatePayslip);
router.post("/payslips/generate-bulk", ...globalMiddlewares, requireHrDepartment, generateBulkPayslips);
router.get("/payslips", ...globalMiddlewares, requireHrDepartment, getPayslipsByMonth);
router.delete("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireHrDepartment, deletePayslip);

// Self, reporting manager, or HR may view a specific employee's payslips.
router.get("/payslips/:empNo", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getPayslipsByEmployee);
router.get("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getPayslip);

export default router;
