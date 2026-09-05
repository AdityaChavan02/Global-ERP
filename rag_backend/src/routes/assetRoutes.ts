import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";
import {
  getAllAssetAssignments,
  getAllVendorAssetRecords,
  getVendorAssetRecordById,
  getAssetAssignmentByEmployee,
  createOrUpdateAssetAssignment,
  createVendorAssetRecord,
  updateAssetAssignmentStatus,
  deleteAssetAssignment,
  getAssetIssuance,
  upsertAssetIssuance,
  uploadAssetImage,
  getAssetImageUrl,
} from "../controllers/assetController";

const router = express.Router();

// IT Asset Issuance form (COMPANY laptop + mobile issuance). HR department only.
const hrOnly = [authMiddleware, requireAuth, requireHrDepartment, attachRlsDb];
router.get("/assets/issuance/:empNo", ...hrOnly, getAssetIssuance);
router.put("/assets/issuance/:empNo", ...hrOnly, upsertAssetIssuance);

// Asset Assignment routes
router.get("/assets/assignments", getAllAssetAssignments);
router.get("/assets/assignments/:employeeId", getAssetAssignmentByEmployee);
router.post("/assets/assignments", createOrUpdateAssetAssignment);
router.put("/assets/assignments/:assignmentId/status", updateAssetAssignmentStatus);
router.delete("/assets/assignments/:assignmentId", deleteAssetAssignment);

// Vendor Asset routes
router.get("/assets/vendor-assets", getAllVendorAssetRecords);
router.get("/assets/vendor-assets/:recordId", getVendorAssetRecordById);
router.post("/assets/vendor-assets", createVendorAssetRecord);

// F0.8: asset photo / serial-plate image storage (private bucket, signed
// read). Any authenticated employee, not HR-only - F8 lets an employee
// attach a photo when raising an asset health issue, not just HR at
// issuance time.
const authOnly = [authMiddleware, requireAuth];
router.post("/assets/storage/upload", ...authOnly, uploadDocumentMiddleware, uploadAssetImage);
router.get("/assets/storage/signed-url", ...authOnly, getAssetImageUrl);

export default router;
