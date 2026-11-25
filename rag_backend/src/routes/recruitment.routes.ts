import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { attachRlsDb } from "../middleware/rlsContext";
import {
  listRoles,
  listRoleTitles,
  addRoleTitle,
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

import { listRescissionReasons, recordRescission, listRescissions } from "../controllers/offerRescissionController";
import { sendRoleBrief } from "../controllers/roleBriefController";
import { previewAppointmentLetter } from "../controllers/appointmentLetterController";
import { listInterviewers, addRound, removeRound, updateRound, addCandidateNote, deleteCandidateNote } from "../controllers/recruitmentRoundsController";

// Recruitment / Interview Tracker. HR department only; every query runs
// through the RLS-bound req.db client (rls.is_hr() policy).
const router = Router();
router.use(authMiddleware, requireAuth, requireArea("recruitment"), attachRlsDb);

router.get("/stats", getRecruitmentStats);
router.get("/role-titles", listRoleTitles);
router.post("/role-titles", addRoleTitle);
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
router.get("/interviewers", listInterviewers);
router.get("/rescission-reasons", listRescissionReasons);
router.get("/rescissions", listRescissions);
router.post("/candidates/:id/offer-rescinded", recordRescission);
router.post("/candidates/:id/rounds", addRound);
router.delete("/candidates/:id/rounds/:n", removeRound);
router.patch("/candidates/:id/rounds/:n", updateRound);
router.post("/candidates/:id/notes", addCandidateNote);
router.delete("/candidates/:id/notes/:noteId", deleteCandidateNote);
router.post("/candidates/:id/rounds/:n/schedule", scheduleRound);
router.post("/candidates/:id/rounds/:n/outcome", setRoundOutcome);
router.post("/candidates/:id/rounds/:n/feedback-form", sendFeedbackForm);
router.post("/candidates/:id/final-approval", requestFinalApproval);
router.post("/candidates/:id/decide-final-approval", decideFinalApproval);
router.post("/candidates/:id/appointment-letter/preview", previewAppointmentLetter);
router.post("/candidates/:id/role-brief", sendRoleBrief);
router.post("/candidates/:id/start-onboarding", startOnboarding);

export default router;
