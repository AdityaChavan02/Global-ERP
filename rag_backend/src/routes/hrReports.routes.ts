import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import * as R from "../controllers/hrReportsController";

// HR reports. Each handler checks who is calling.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/summary", requireArea("hr_reports"), R.hrSummary);
router.get("/vacancies", requireArea("hr_reports"), R.vacancyReport);
router.get("/training-effectiveness", requireArea("hr_reports"), R.trainingEffectiveness);
router.get("/training-of/:empNo", R.trainingOf);
router.get("/salary-history", R.salaryHistoryAll);
router.get("/letters", requireArea("hr_reports"), R.letterRegister);
router.post("/letters/issue", R.issueExitLetter);
export default router;
