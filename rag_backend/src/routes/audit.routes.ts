import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { getAuditLogs, getEmployeeTimeline } from "../controllers/auditController";

const router = Router();

// Protect all audit routes
const globalMiddlewares = [authMiddleware];

// Fetch all audit logs (for Admin Dashboard)
router.get("/", ...globalMiddlewares, getAuditLogs);

// Fetch audit timeline for a specific employee
router.get("/employee/:empId", ...globalMiddlewares, getEmployeeTimeline);

export default router;
