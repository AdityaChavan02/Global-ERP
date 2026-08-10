import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { getAuditLogs, getEmployeeTimeline } from "../controllers/auditController";

const router = Router();

// Protect all audit routes
router.use(authMiddleware);

// Fetch all audit logs (for Admin Dashboard)
router.get("/", getAuditLogs);

// Fetch audit timeline for a specific employee
router.get("/employee/:empId", getEmployeeTimeline);

export default router;
