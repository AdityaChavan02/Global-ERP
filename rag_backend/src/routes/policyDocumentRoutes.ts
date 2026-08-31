import { Router } from "express";
import { Role } from "@prisma/client";
import {
    uploadDocument,
    listDocuments,
    getMyStatus,
    acknowledge,
    getAuditLog,
} from "../controllers/policyDocumentController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole, loadEmployeeContext } from "../middleware/rbac";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Everyone: view active policies, my own acknowledgment status, and sign.
router.get("/policy-documents", ...globalMiddlewares, listDocuments);
router.get("/policy-documents/my-status", ...globalMiddlewares, getMyStatus);
router.post("/policy-documents/:id/acknowledge", ...globalMiddlewares, acknowledge);

// HR/Admin only: publish a new/updated policy, and the full audit trail.
router.post("/policy-documents/upload", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), uploadDocumentMiddleware, uploadDocument);
router.get("/policy-documents/audit", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), getAuditLog);

export default router;
