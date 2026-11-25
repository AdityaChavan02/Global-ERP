import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import {
    submitMyGrievance,
    listMyGrievancesController,
    listAllGrievancesController,
    listAssignedToMeController,
    assignGrievanceController,
    updateGrievanceStatusController,
} from "../controllers/grievanceController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.6): raise an issue, view my own.
router.post("/grievances", ...globalMiddlewares, submitMyGrievance);
router.get("/grievances/my-grievances", ...globalMiddlewares, listMyGrievancesController);

// F7: any employee, HR or not, can be assigned an issue to work.
router.get("/grievances/assigned-to-me", ...globalMiddlewares, listAssignedToMeController);
// F7: HR-only assignment; status updates are shared with the assignee -
// ownership/permission is enforced inside the controller/service since
// the caller may be a non-HR assignee, not gated by requireHrDepartment.
router.patch("/grievances/:id/assign", ...globalMiddlewares, requireArea("grievance"), assignGrievanceController);
router.patch("/grievances/:id/status", ...globalMiddlewares, updateGrievanceStatusController);

// HR only (spec 5.14): the full triage queue.
router.get("/grievances", ...globalMiddlewares, requireArea("grievance"), listAllGrievancesController);

export default router;
