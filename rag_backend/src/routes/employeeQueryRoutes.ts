import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { handleEmployeeQuery } from "../controllers/employeeQueryController";

const router = Router();

router.post("/employee-query", authMiddleware, requireAuth, handleEmployeeQuery);

export default router;
