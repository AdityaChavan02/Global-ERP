import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import {
  myRecruitmentRequests,
  submitJd,
  getApplicationForReview,
  decideApplication,
} from "../controllers/recruitmentRequestsController";

import { hodOverview, hodCreateRole, hodSetJd, hodAddCandidate } from "../controllers/hodHiringController";

// The requester side of recruitment - any signed-in employee. Not HR-guarded
// and not RLS-bound: the controller scopes every query to the caller's EMPNO.
const router = Router();
router.use(authMiddleware, requireAuth);

router.get("/", myRecruitmentRequests);
router.get("/hod", hodOverview);
router.post("/hod/roles", hodCreateRole);
router.post("/hod/roles/:id/jd", hodSetJd);
router.post("/hod/roles/:id/candidates", hodAddCandidate);
router.post("/roles/:id/jd", submitJd);
router.get("/candidates/:id", getApplicationForReview);
router.post("/candidates/:id/decision", decideApplication);

export default router;
