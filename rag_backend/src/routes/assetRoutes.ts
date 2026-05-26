import express from "express";
import {
  getAllAssetAssignments,
  getAllVendorAssetRecords,
  getVendorAssetRecordById,
  getAssetAssignmentByEmployee,
  createOrUpdateAssetAssignment,
  createVendorAssetRecord,
  updateAssetAssignmentStatus,
  deleteAssetAssignment,
} from "../controllers/assetController";

const router = express.Router();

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

export default router;
