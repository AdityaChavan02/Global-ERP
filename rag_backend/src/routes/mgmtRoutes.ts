import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { getTasks, postTask, putTask, removeTask, getNotes, postNote, getGratuity, postGratuityPayment, getGratuityForm, postGratuityForm } from "../controllers/mgmtController";

const router = Router();
const g = [authMiddleware, requireAuth, loadEmployeeContext];
router.get("/mgmt-tasks", ...g, getTasks);
router.post("/mgmt-tasks", ...g, postTask);
router.put("/mgmt-tasks/:id", ...g, putTask);
router.delete("/mgmt-tasks/:id", ...g, removeTask);
router.get("/mgmt-tasks/:id/notes", ...g, getNotes);
router.post("/mgmt-tasks/:id/notes", ...g, postNote);
router.get("/gratuity", ...g, getGratuity);
router.post("/gratuity/payments", ...g, postGratuityPayment);
router.get("/gratuity/forms/:empNo", ...g, getGratuityForm);
router.post("/gratuity/forms/:empNo", ...g, postGratuityForm);
export default router;
