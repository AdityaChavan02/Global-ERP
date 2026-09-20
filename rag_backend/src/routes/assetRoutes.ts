import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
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
  listMyAssetsController,
  reportAssetHealthController,
  uploadAssetDetailPhoto,
  getAssetRegisterController,
  getAssetDetailController,
} from "../controllers/assetController";

const router = express.Router();

// IT Asset Issuance form ({{ORGANIZATION_NAME}} laptop + mobile issuance). HR department only.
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

// F8: My IT Assets self-service - the asset's holder reports its own
// health (HR doesn't set this) and can attach a photo of the unit or its
// serial plate.
const selfService = [authMiddleware, requireAuth, loadEmployeeContext];
router.get("/assets/my-assets", ...selfService, listMyAssetsController);
router.patch("/assets/detail/:id/health", ...selfService, reportAssetHealthController);
router.post("/assets/detail/:id/photo", ...selfService, uploadDocumentMiddleware, uploadAssetDetailPhoto);
// Ownership (owner or HR/Admin) is checked inside the controller, since
// both the asset's holder and HR/Admin browsing the register use this.
router.get("/assets/detail/:id", ...selfService, getAssetDetailController);

// F8: HR asset register - every issued asset, to whom, when, status.
router.get("/assets/register", ...selfService, requireHrDepartment, getAssetRegisterController);

export default router;
