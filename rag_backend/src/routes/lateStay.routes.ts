import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { previewStay, createRequest, myRequests, listRequests, decideRequest } from "../controllers/lateStayController";

// Late-stay grace: any signed-in employee asks; HR decides.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/preview", previewStay);
router.get("/mine", myRequests);
router.post("/", createRequest);
router.get("/", listRequests);
router.post("/:id/decide", decideRequest);
export default router;
