import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { listRequisitions, createRequisition, decideRequisition, closeRequisition, remindRequisition } from "../controllers/requisitionController";


// Manpower requisitions: heads raise, HR decides, senior management views. Each handler checks who is calling.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext, requireArea("manpower"));

router.get("/", listRequisitions);
router.post("/", createRequisition);
router.post("/:id/decide", decideRequisition);
router.post("/:id/close", closeRequisition);
// A reminder to HR about a waiting requisition: at most three, at least two days apart.
router.post("/:id/remind", remindRequisition);

export default router;
