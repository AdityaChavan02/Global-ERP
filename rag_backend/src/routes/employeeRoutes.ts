import { Router } from "express";
import {
  submitOnboarding,
  getOnboardingSubmissions,
  getOnboardingSubmissionById,
  approveOnboarding,
  getEmployees,
  getDesignations,
  getEmployeeStats,
  getEmployeeByEmpNo,
  updateEmployee,
  deleteEmployee,
  exportEmployeesCsv,
  revealEmployeePiiField,
} from "../controllers/employeeController";
import {
  createSalaryStructureForEmployee,
  getSalaryStructureForEmployee,
} from "../controllers/salaryStructureController";
import { importEmployees } from "../controllers/employeeImportController";
import { createEmployeeManually, getNextEmployeeNumber, getEmployeeFilterOptions } from "../controllers/employeeCreateController";
import { sendLoginDetailsHandler } from "../controllers/accountAccessController";
import { authMiddleware } from "../middleware/authMiddleware";
import {
  requireAuth,
  requireHrDepartment,
  requireEmployeeMasterListAccess,
  loadEmployeeContext,
  requireEmployeeOwnership,
  requireEmployeeMasterRecordReadAccess,
} from "../middleware/rbac";
import { createRateLimiter } from "../middleware/rateLimit";
import { requireArea, ownerOrPayroll } from "../utils/areaAccess";
import { hideMoneyFromNonPayroll } from "../middleware/moneyVisibility";

const router = Router();

const revealPiiRateLimit = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: "Too many PII reveal attempts. Please wait before trying again.",
});

// Onboarding endpoints (Candidate fills; HR reviews)
router.post("/onboarding/submit", submitOnboarding);
router.get("/onboarding/submissions", authMiddleware, requireAuth, requireArea("onboarding"), getOnboardingSubmissions);
// NOTE: kept open (authMiddleware only, no ownership check) so an
// unauthenticated candidate can resume their own draft mid-onboarding.
// This is a known scoping gap (any submission ID is guessable/enumerable)
// tracked for Section 5.4 (Onboarding Forms), which will replace this with
// a proper per-submission resume token rather than a bare sequential/uuid ID.
router.get("/onboarding/submission/:id", getOnboardingSubmissionById);

// Employee Master is shared: Admin can read every row; HR manages it.
router.post("/employee/approve", authMiddleware, requireAuth, requireArea("onboarding"), approveOnboarding);
router.post("/employees/import", authMiddleware, requireAuth, requireArea("employees"), importEmployees);
router.get("/employees", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterListAccess, hideMoneyFromNonPayroll, getEmployees);
router.post("/employees", authMiddleware, requireAuth, requireArea("employees"), createEmployeeManually);
router.get("/employees/next-empno", authMiddleware, requireAuth, requireArea("employees"), getNextEmployeeNumber);
router.get("/employees/filter-options", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterListAccess, getEmployeeFilterOptions);
router.get("/employees/stats", authMiddleware, requireAuth, requireArea("employees"), getEmployeeStats);
router.get("/employees/designations", authMiddleware, requireAuth, requireArea("employees"), getDesignations);
router.get("/employees/export.csv", authMiddleware, requireAuth, requireArea("employees"), exportEmployeesCsv);
router.get("/employee/:empNo", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterRecordReadAccess("empNo", { allowManagerOfTarget: true }), hideMoneyFromNonPayroll, getEmployeeByEmpNo);
router.put("/employee/:empNo", authMiddleware, requireAuth, requireArea("employees"), hideMoneyFromNonPayroll, updateEmployee);
router.delete("/employee/:empNo", authMiddleware, requireAuth, requireArea("employees"), deleteEmployee);
router.post("/employee/:empNo/reveal-pii", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeOwnership("empNo"), revealPiiRateLimit, revealEmployeePiiField);
router.post("/employee/:empNo/send-login-details", authMiddleware, requireAuth, requireArea("employees"), sendLoginDetailsHandler);

// Salary Structure / CTC Calculator (HRMS spec 5.3 / 6.2). Writes are
// HR-only. Reads are self-or-HR ONLY - deliberately no
// allowManagerOfTarget, since salary is explicitly excluded from the
// "basic fields" a reporting manager may see (RBAC matrix, Section 3.2).
router.post("/employee/:empNo/salary-structure", authMiddleware, requireAuth, requireArea("payroll"), createSalaryStructureForEmployee);
router.get("/employee/:empNo/salary-structure", authMiddleware, requireAuth, loadEmployeeContext, ownerOrPayroll("empNo"), getSalaryStructureForEmployee);

export default router;
