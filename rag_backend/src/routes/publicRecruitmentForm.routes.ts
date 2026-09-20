import { Router } from "express";
import {
  getRecruitmentFormByToken,
  submitRecruitmentFormByToken,
} from "../controllers/publicRecruitmentFormController";

// Public: candidate / interviewer fill the emailed interview forms by token.
// No auth; the token is the credential (same pattern as the vendor and
// candidate onboarding token routes).
const router = Router();

router.get("/public/recruitment-form/:token", getRecruitmentFormByToken);
router.post("/public/recruitment-form/:token", submitRecruitmentFormByToken);

export default router;
