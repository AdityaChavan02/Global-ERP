import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import {
  listRoles,
  createRole,
  getRole,
  updateRole,
  requestJd,
  listCandidates,
  createCandidate,
  getCandidate,
  updateCandidate,
  sendApplicationForm,
  scheduleRound,
  setRoundOutcome,
  sendFeedbackForm,
  startOnboarding,
  getRecruitmentStats,
  listFormSubmissions,
  getFormSubmission,
  saveHrReview,
  requestFinalApproval,
  decideFinalApproval,
} from "../controllers/recruitmentController";

// Recruitment / Interview Tracker. HR department only; every query runs
// through the RLS-bound req.db client (rls.is_hr() policy).
const router = Router();
router.use(authMiddleware, requireAuth, requireHrDepartment, attachRlsDb);

router.get("/stats", getRecruitmentStats);
router.get("/roles", listRoles);
router.post("/roles", createRole);
router.get("/roles/:id", getRole);
router.patch("/roles/:id", updateRole);
router.post("/roles/:id/request-jd", requestJd);
router.get("/submissions", listFormSubmissions);
router.get("/submissions/:id", getFormSubmission);
router.patch("/submissions/:id/hr-review", saveHrReview);
router.get("/candidates", listCandidates);
router.post("/candidates", createCandidate);
router.post("/candidates/application-form", sendApplicationForm);
router.get("/candidates/:id", getCandidate);
router.patch("/candidates/:id", updateCandidate);
router.post("/candidates/:id/rounds/:n/schedule", scheduleRound);
router.post("/candidates/:id/rounds/:n/outcome", setRoundOutcome);
router.post("/candidates/:id/rounds/:n/feedback-form", sendFeedbackForm);
router.post("/candidates/:id/final-approval", requestFinalApproval);
router.post("/candidates/:id/decide-final-approval", decideFinalApproval);
router.post("/candidates/:id/start-onboarding", startOnboarding);

export default router;
