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

const router = Router();

// Onboarding endpoints (Candidate fills and Admin views)
router.post("/onboarding/submit", submitOnboarding);
router.get("/onboarding/submissions", getOnboardingSubmissions);
router.get("/onboarding/submission/:id", getOnboardingSubmissionById);

// Master Employee endpoints (Admin approves & manages)
router.post("/employee/approve", approveOnboarding);
router.get("/employees", getEmployees);
router.get("/employee/:empNo", getEmployeeByEmpNo);
router.put("/employee/:empNo", updateEmployee);
router.delete("/employee/:empNo", deleteEmployee);

export default router;
