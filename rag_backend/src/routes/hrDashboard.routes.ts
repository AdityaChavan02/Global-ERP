import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { overview, detail } from "../controllers/hrDashboardController";

// The HR Dashboard: the numbers, and what sits behind each number. Needs the Dashboard module.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/overview", requireArea("dashboard"), overview);
router.get("/detail", requireArea("dashboard"), detail);
export default router;
