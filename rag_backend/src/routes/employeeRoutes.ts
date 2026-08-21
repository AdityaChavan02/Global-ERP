import { Router } from "express";
import { Role } from "@prisma/client";
import {
  submitOnboarding,
  getOnboardingSubmissions,
  getOnboardingSubmissionById,
  approveOnboarding,
  getEmployees,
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
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";
import { createRateLimiter } from "../middleware/rateLimit";

const router = Router();

const revealPiiRateLimit = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: "Too many PII reveal attempts. Please wait before trying again.",
});

// Onboarding endpoints (Candidate fills; HR/Admin review)
router.post("/onboarding/submit", submitOnboarding);
router.get("/onboarding/submissions", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), getOnboardingSubmissions);
// NOTE: kept open (authMiddleware only, no ownership check) so an
// unauthenticated candidate can resume their own draft mid-onboarding.
// This is a known scoping gap (any submission ID is guessable/enumerable)
// tracked for Section 5.4 (Onboarding Forms), which will replace this with
// a proper per-submission resume token rather than a bare sequential/uuid ID.
router.get("/onboarding/submission/:id", getOnboardingSubmissionById);

// Master Employee endpoints (HR/Admin manage; managers get scoped read access)
router.post("/employee/approve", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), approveOnboarding);
router.get("/employees", authMiddleware, requireAuth, loadEmployeeContext, getEmployees);
router.get("/employees/export.csv", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), exportEmployeesCsv);
router.get("/employee/:empNo", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getEmployeeByEmpNo);
router.put("/employee/:empNo", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), updateEmployee);
router.delete("/employee/:empNo", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), deleteEmployee);
router.post("/employee/:empNo/reveal-pii", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeOwnership("empNo"), revealPiiRateLimit, revealEmployeePiiField);

// Salary Structure / CTC Calculator (HRMS spec 5.3 / 6.2). Writes are
// HR/Admin only. Reads are self-or-HR/Admin ONLY — deliberately no
// allowManagerOfTarget, since salary is explicitly excluded from the
// "basic fields" a reporting manager may see (RBAC matrix, Section 3.2).
router.post("/employee/:empNo/salary-structure", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), createSalaryStructureForEmployee);
router.get("/employee/:empNo/salary-structure", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeOwnership("empNo"), getSalaryStructureForEmployee);

export default router;
