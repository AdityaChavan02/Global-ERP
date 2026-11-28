import { Router } from "express";
import { requireArea } from "../utils/areaAccess";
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

const financeStaff = [authMiddleware, requireAuth, requireArea("payroll")];
router.get("/travel-claims", ...financeStaff, getTravelClaims);
router.post("/travel-claims", ...financeStaff, createTravelClaim);
router.delete("/travel-claims/:id", ...financeStaff, deleteTravelClaim);
router.get("/master-employees", ...financeStaff, getMasterEmployees);

// Invoice OCR pipeline (project-scoped, RLS-enforced via req.db).
const rlsAuthed = [authMiddleware, requireAuth, attachRlsDb];
router.post("/invoice/upload", ...rlsAuthed, invoiceUploadMiddleware, uploadInvoice);
router.post("/invoice/confirm", ...rlsAuthed, confirmInvoice);

export default router;
