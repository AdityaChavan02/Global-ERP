import { Router } from "express";
import {
    submitMyGrievance,
    listMyGrievancesController,
    listAllGrievancesController,
    updateGrievanceStatusController,
} from "../controllers/grievanceController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.6): raise an issue, view my own.
router.post("/grievances", ...globalMiddlewares, submitMyGrievance);
router.get("/grievances/my-grievances", ...globalMiddlewares, listMyGrievancesController);

// HR only (spec 5.14): the full triage queue and status transitions.
router.get("/grievances", ...globalMiddlewares, requireHrDepartment, listAllGrievancesController);
router.patch("/grievances/:id/status", ...globalMiddlewares, requireHrDepartment, updateGrievanceStatusController);

export default router;
