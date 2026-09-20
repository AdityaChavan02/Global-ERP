import { Router } from "express";
import {
  getTravelClaims,
  createTravelClaim,
  deleteTravelClaim,
  getMasterEmployees,
} from "../controllers/financeController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import {
  invoiceUploadMiddleware,
  uploadInvoice,
  confirmInvoice,
} from "../controllers/financeInvoiceController";

const router = Router();

router.get("/travel-claims", getTravelClaims);
router.post("/travel-claims", createTravelClaim);
router.delete("/travel-claims/:id", deleteTravelClaim);
router.get("/master-employees", getMasterEmployees);

// Invoice OCR pipeline (project-scoped, RLS-enforced via req.db).
const rlsAuthed = [authMiddleware, requireAuth, attachRlsDb];
router.post("/invoice/upload", ...rlsAuthed, invoiceUploadMiddleware, uploadInvoice);
router.post("/invoice/confirm", ...rlsAuthed, confirmInvoice);

export default router;
