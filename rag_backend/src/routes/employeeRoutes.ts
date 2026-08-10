import { Router } from "express";
import {
  submitOnboarding,
  getOnboardingSubmissions,
  getOnboardingSubmissionById,
  approveOnboarding,
  getEmployees,
  getEmployeeByEmpNo,
  updateEmployee,
  deleteEmployee
} from "../controllers/employeeController";
import { authMiddleware } from "../middleware/authMiddleware";

const router = Router();

// Onboarding endpoints (Candidate fills and Admin views)
router.post("/onboarding/submit", submitOnboarding);
router.get("/onboarding/submissions", getOnboardingSubmissions);
router.get("/onboarding/submission/:id", getOnboardingSubmissionById);

// Master Employee endpoints (Admin approves & manages)
router.post("/employee/approve", authMiddleware, approveOnboarding);
router.get("/employees", authMiddleware, getEmployees);
router.get("/employee/:empNo", authMiddleware, getEmployeeByEmpNo);
router.put("/employee/:empNo", authMiddleware, updateEmployee);
router.delete("/employee/:empNo", authMiddleware, deleteEmployee);

export default router;
