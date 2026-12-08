import { Router } from "express";
import {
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
import { giveLogin, removeLogin } from "../controllers/employeeLoginController";
import { sendLoginDetailsHandler } from "../controllers/accountAccessController";
import { authMiddleware } from "../middleware/authMiddleware";
import {
  requireAuth,
  requireHrDepartment,
  requireEmployeeMasterListAccess,
  loadEmployeeContext,


} from "../middleware/rbac";
import { createRateLimiter } from "../middleware/rateLimit";
import { requireArea, ownerOrPayroll, selfOrArea, areaLevelFor, takenAway } from "../utils/areaAccess";
import { canAccessEmployeeResource, isAdminDepartmentUser } from "../middleware/rbac";
import { hideMoneyFromNonPayroll } from "../middleware/moneyVisibility";
import { isHeadOf } from "../utils/headScope";

import { seesPrivateDetails } from "../utils/profileVisibility";
import { isHrDepartmentUser } from "../middleware/rbac";
import prisma from "../prisma/client";
import { AuditService } from "../services/audit.service";

const router = Router();

const revealPiiRateLimit = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: "Too many PII reveal attempts. Please wait before trying again.",
});

// Onboarding: candidates submit through /forms/onboarding/submit. The older open endpoint here was unused by the app
// and let anyone who knew a candidate's email overwrite their draft, so it is gone.
router.get("/onboarding/submissions", authMiddleware, requireAuth, requireArea("onboarding"), getOnboardingSubmissions);
// NOTE: kept open (authMiddleware only, no ownership check) so an
// unauthenticated candidate can resume their own draft mid-onboarding.
// This is a known scoping gap (any submission ID is guessable/enumerable)
// tracked for Section 5.4 (Onboarding Forms), which will replace this with
// a proper per-submission resume token rather than a bare sequential/uuid ID.
router.get("/onboarding/submission/:id", authMiddleware, requireAuth, requireArea("onboarding"), getOnboardingSubmissionById);

// Employee Master is shared: Admin can read every row; HR manages it.
router.post("/employee/approve", authMiddleware, requireAuth, requireArea("onboarding"), approveOnboarding);
router.post("/employees/import", authMiddleware, requireAuth, requireArea("employees"), importEmployees);
router.get("/employees", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterListAccess, hideMoneyFromNonPayroll, getEmployees);
router.post("/employees", authMiddleware, requireAuth, requireArea("employees"), createEmployeeManually);
router.get("/employees/next-empno", authMiddleware, requireAuth, requireArea("employees"), getNextEmployeeNumber);
router.get("/employees/filter-options", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterListAccess, getEmployeeFilterOptions);
router.get("/employees/stats", authMiddleware, requireAuth, requireArea("employees"), getEmployeeStats);
router.get("/employees/designations", authMiddleware, requireAuth, requireArea("employees"), getDesignations);
// The export holds every column, so only those who may see private details can take it.
router.get("/employees/export.csv", authMiddleware, requireAuth, requireArea("employees"), async (req: any, res: any, next: any) => {
  if (await seesPrivateDetails(req)) return next();
  return res.status(403).json({ success: false, message: "The full employee export is for HR, Finance and senior management." });
}, exportEmployeesCsv);

// Medical (insurance) policy: seen by the person and HR; written by HR.
// Insurance details are private: looking at Employee Master is not enough, it takes the right to edit it (or being HR).
const ownerOrHr = async (req: any, res: any, next: any) => {
  try {
    if (req.user?.employee_id === req.params.empNo || (await areaLevelFor(req, "employees")) === "edit") return next();
    if (!(await takenAway(req, "employees")) && isHrDepartmentUser(req)) return next();
    if (req.method === "GET" && isHeadOf(req, req.params.empNo)) return next();
    return res.status(403).json({ success: false, message: "Only the person, their department head and HR can see this." });
  } catch (e) { next(e); }
};
router.get("/employee/:empNo/medical", authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, async (req: any, res: any) => {
  const rows = await prisma.$queryRaw<any[]>`select policy_number, insurer, valid_till from hr_medical_policies where employee_id = ${String(req.params.empNo)}`;
  res.json({ success: true, data: rows[0] ?? null });
});
router.put("/employee/:empNo/medical", authMiddleware, requireAuth, requireArea("employees"), async (req: any, res: any) => {
  const empNo = String(req.params.empNo);
  const text = (v: unknown) => String(v ?? "").trim().slice(0, 80);
  const number = text(req.body?.policyNumber), insurer = text(req.body?.insurer), validTill = text(req.body?.validTill);
  await prisma.$executeRaw`insert into hr_medical_policies (employee_id, policy_number, insurer, valid_till) values (${empNo}, ${number}, ${insurer}, ${validTill})
    on conflict (employee_id) do update set policy_number = ${number}, insurer = ${insurer}, valid_till = ${validTill}, updated_at = now()`;
  await AuditService.logAction({ userId: req.user?.id, action: "Medical policy details changed", moduleName: "HRMS.Employee", targetEmpno: empNo, entityType: "MedicalPolicy" });
  res.json({ success: true });
});

router.get("/employee/:empNo", authMiddleware, requireAuth, loadEmployeeContext, selfOrArea("employees", "empNo", { manager: true, elseIf: (req, target) => isHrDepartmentUser(req) || isAdminDepartmentUser(req) || canAccessEmployeeResource(req, target) }), hideMoneyFromNonPayroll, getEmployeeByEmpNo);
router.put("/employee/:empNo", authMiddleware, requireAuth, requireArea("employees"), hideMoneyFromNonPayroll, updateEmployee);
router.delete("/employee/:empNo", authMiddleware, requireAuth, requireArea("employees"), deleteEmployee);
router.post("/employee/:empNo/reveal-pii", authMiddleware, requireAuth, loadEmployeeContext, selfOrArea("employees", "empNo", { elseIf: canAccessEmployeeResource }), revealPiiRateLimit, revealEmployeePiiField);
router.post("/employee/:empNo/login", authMiddleware, requireAuth, requireArea("employees", { needAll: true }), giveLogin);
router.delete("/employee/:empNo/login", authMiddleware, requireAuth, requireArea("employees", { needAll: true }), removeLogin);
router.post("/employee/:empNo/send-login-details", authMiddleware, requireAuth, requireArea("employees"), sendLoginDetailsHandler);

// Salary Structure / CTC Calculator (HRMS spec 5.3 / 6.2). Writes are
// HR-only. Reads are self-or-HR ONLY - deliberately no
// allowManagerOfTarget, since salary is explicitly excluded from the
// "basic fields" a reporting manager may see (RBAC matrix, Section 3.2).
router.post("/employee/:empNo/salary-structure", authMiddleware, requireAuth, requireArea("payroll"), createSalaryStructureForEmployee);
router.get("/employee/:empNo/salary-structure", authMiddleware, requireAuth, loadEmployeeContext, ownerOrPayroll("empNo"), getSalaryStructureForEmployee);

export default router;
