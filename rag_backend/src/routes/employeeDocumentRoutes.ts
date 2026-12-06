import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import {
    uploadMyDocument,
    listMyDocuments,
    listDocumentsForEmployee,
    uploadDocumentForEmployee,
    classifyMyDocument,
    deleteDocument,
    listAllDocuments,
    pendingDocuments,
    verifyDocument,
} from "../controllers/employeeDocumentController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.5): my own documents only.
router.post("/documents/upload", ...globalMiddlewares, uploadDocumentMiddleware, uploadMyDocument);
router.get("/documents/my-documents", ...globalMiddlewares, listMyDocuments);
// F6: the employee's own Company/Personal tag on a document.
router.patch("/documents/:id/classify", ...globalMiddlewares, classifyMyDocument);

// Self or HR (ownership checked inside the controller against the
// document's own employeeId, since the URL only carries the document id).
router.delete("/documents/:id", ...globalMiddlewares, deleteDocument);

// HR only (spec 5.12): view or upload on behalf of any employee.
router.get("/employee/:empNo/documents", ...globalMiddlewares, requireArea("documents"), listDocumentsForEmployee);
router.post("/employee/:empNo/documents/upload", ...globalMiddlewares, requireArea("documents"), uploadDocumentMiddleware, uploadDocumentForEmployee);

// HR only: org-wide document list (browse view).
router.patch("/documents/:id/verify", ...globalMiddlewares, requireArea("documents"), verifyDocument);
router.get("/documents/pending", ...globalMiddlewares, requireArea("documents"), pendingDocuments);
router.get("/documents/all", ...globalMiddlewares, requireArea("documents"), listAllDocuments);

export default router;
