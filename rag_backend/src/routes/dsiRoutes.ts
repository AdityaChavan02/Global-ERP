import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { getDsi, postDsi, putDsi, getDsiSummary } from "../controllers/dsiController";

const router = Router();
const g = [authMiddleware, requireAuth, loadEmployeeContext];
// Everyone signed in may read and post; the summary for approvals is for HR, management and admins.
router.get("/dsi", ...g, getDsi);
router.post("/dsi", ...g, postDsi);
router.put("/dsi/:id", ...g, putDsi);
router.get("/dsi/summary", ...g, getDsiSummary);

export default router;
