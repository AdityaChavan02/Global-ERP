import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { listRequisitions, createRequisition, decideRequisition, closeRequisition, remindRequisition, netPayEstimate, deleteDraft } from "../controllers/requisitionController";


// Manpower requisitions: heads raise, HR decides, senior management views. Each handler checks who is calling.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
// Senior management decides without needing the module; the handler checks who is calling.
router.post("/:id/decide", decideRequisition);
router.use(requireArea("manpower"));

router.get("/", listRequisitions);
router.get("/net-pay", netPayEstimate);
router.post("/", createRequisition);
router.post("/:id/close", closeRequisition);
router.delete("/:id", deleteDraft);
// A reminder to HR about a waiting requisition: at most three, at least two days apart.
router.post("/:id/remind", remindRequisition);

export default router;
