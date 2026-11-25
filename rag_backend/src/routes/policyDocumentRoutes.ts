import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import {
    uploadDocument,
    listDocuments,
    listAllDocuments,
    setActive,
    getMyStatus,
    acknowledge,
    getAuditLog,
    remind,
} from "../controllers/policyDocumentController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Everyone: view active policies, my own acknowledgment status, and sign.
router.get("/policy-documents", ...globalMiddlewares, listDocuments);
router.get("/policy-documents/my-status", ...globalMiddlewares, getMyStatus);
router.post("/policy-documents/:id/acknowledge", ...globalMiddlewares, acknowledge);

// HR only: publish a new/updated policy, retire/reactivate, manage list,
// and the full audit trail.
router.post("/policy-documents/upload", ...globalMiddlewares, requireArea("policies"), uploadDocumentMiddleware, uploadDocument);
router.get("/policy-documents/all", ...globalMiddlewares, requireArea("policies"), listAllDocuments);
router.get("/policy-documents/audit", ...globalMiddlewares, requireArea("policies"), getAuditLog);
router.patch("/policy-documents/:id/active", ...globalMiddlewares, requireArea("policies"), setActive);
router.post("/policy-documents/:id/remind", ...globalMiddlewares, requireArea("policies"), remind);

export default router;
