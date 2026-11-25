import { Router } from "express";
import {
  getRecruitmentFormByToken,
  submitRecruitmentFormByToken,
} from "../controllers/publicRecruitmentFormController";

// Public: candidate / interviewer fill the emailed interview forms by token.
// No auth; the token is the credential (same pattern as the vendor and
// candidate onboarding token routes).
const router = Router();

import { getRoleBrief, answerRoleBrief } from "../controllers/roleBriefController";
router.get("/public/role-brief/:token", getRoleBrief);
router.post("/public/role-brief/:token", answerRoleBrief);
router.get("/public/recruitment-form/:token", getRecruitmentFormByToken);
router.post("/public/recruitment-form/:token", submitRecruitmentFormByToken);

export default router;
