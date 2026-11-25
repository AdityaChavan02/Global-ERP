import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import {
    uploadHrDocument,
    listHrDocumentsController,
    getHrDocumentDetailController,
    deleteHrDocumentController,
} from "../controllers/hrDocumentController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";

const router = Router();

// F6 Document Center - HR only: upload + assign, browse every upload as
// cards, preview one, delete (retracts the fanned-out per-employee copies
// too).
const hrOnly = [authMiddleware, requireAuth, loadEmployeeContext, requireArea("documents")];

router.post("/hr-documents/upload", ...hrOnly, uploadDocumentMiddleware, uploadHrDocument);
router.get("/hr-documents", ...hrOnly, listHrDocumentsController);
router.get("/hr-documents/:id", ...hrOnly, getHrDocumentDetailController);
router.delete("/hr-documents/:id", ...hrOnly, deleteHrDocumentController);

export default router;
