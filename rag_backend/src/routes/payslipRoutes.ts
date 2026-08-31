import { Router } from "express";
import { Role } from "@prisma/client";
import {
  generatePayslip,
  generateBulkPayslips,
  getPayslipsByMonth,
  getPayslipsByEmployee,
  getPayslip,
  deletePayslip,
} from "../controllers/payslipController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// HR/Admin only: generating, bulk-generating, listing-by-month, and deleting
// payslips are all back-office actions, never available to an employee.
router.post("/payslips/generate", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), generatePayslip);
router.post("/payslips/generate-bulk", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), generateBulkPayslips);
router.get("/payslips", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), getPayslipsByMonth);
router.delete("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), deletePayslip);

// Self, reporting manager, or HR/Admin may view a specific employee's payslips.
router.get("/payslips/:empNo", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getPayslipsByEmployee);
router.get("/payslip/:empNo/:month/:year", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getPayslip);

export default router;
