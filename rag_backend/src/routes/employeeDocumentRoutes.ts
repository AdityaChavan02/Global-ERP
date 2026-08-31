import { Router } from "express";
import { Role } from "@prisma/client";
import {
    uploadMyDocument,
    listMyDocuments,
    listDocumentsForEmployee,
    uploadDocumentForEmployee,
    deleteDocument,
    listAllDocuments,
} from "../controllers/employeeDocumentController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole, loadEmployeeContext } from "../middleware/rbac";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.5): my own documents only.
router.post("/documents/upload", ...globalMiddlewares, uploadDocumentMiddleware, uploadMyDocument);
router.get("/documents/my-documents", ...globalMiddlewares, listMyDocuments);

// Self or HR/Admin (ownership checked inside the controller against the
// document's own employeeId, since the URL only carries the document id).
router.delete("/documents/:id", ...globalMiddlewares, deleteDocument);

// HR/Admin only (spec 5.12): view or upload on behalf of any employee.
router.get("/employee/:empNo/documents", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), listDocumentsForEmployee);
router.post("/employee/:empNo/documents/upload", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), uploadDocumentMiddleware, uploadDocumentForEmployee);

// HR/Admin only: org-wide document list (browse view).
router.get("/documents/all", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), listAllDocuments);

export default router;
