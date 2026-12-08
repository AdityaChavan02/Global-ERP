import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import { getAuditLogs, exportAuditLogsCsv, getEmployeeTimeline, listAuditArchive, downloadAuditArchive } from "../controllers/auditController";

const router = Router();

// Protect all audit routes. attachRlsDb binds req.db to the RLS-scoped
// client so the audit_logs_select policy (bottom-to-top visibility, F0.5)
// applies - every handler here must read via req.db, not the bare prisma
// import, or it silently bypasses that policy.
const globalMiddlewares = [authMiddleware, requireAuth, attachRlsDb];

// Fetch audit logs, filtered + paginated (the /audit screen)
router.get("/", ...globalMiddlewares, getAuditLogs);

// Same filters, as a CSV download
router.get("/export.csv", ...globalMiddlewares, exportAuditLogsCsv);

router.get("/archive", ...globalMiddlewares, listAuditArchive);
router.get("/archive/:month", ...globalMiddlewares, downloadAuditArchive);

// Fetch audit timeline for a specific employee
router.get("/employee/:empId", ...globalMiddlewares, getEmployeeTimeline);

export default router;
