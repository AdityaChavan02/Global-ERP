import express from "express";
import {
  getAllAssetAssignments,
  getAssetAssignmentByEmployee,
  createOrUpdateAssetAssignment,
  updateAssetAssignmentStatus,
  deleteAssetAssignment,
  addAssetToAssignment,
  removeAssetFromAssignment,
  updateAssetDetails,
} from "../controllers/assetController";

const router = express.Router();

// Asset Assignment routes
router.get("/assets/assignments", getAllAssetAssignments);
router.get("/assets/assignments/:employeeId", getAssetAssignmentByEmployee);
router.post("/assets/assignments", createOrUpdateAssetAssignment);
router.put("/assets/assignments/:assignmentId/status", updateAssetAssignmentStatus);
router.delete("/assets/assignments/:assignmentId", deleteAssetAssignment);

// Individual Asset routes (within an assignment)
router.post("/assets/assignments/:assignmentId/assets", addAssetToAssignment);
router.delete("/assets/:assetDetailId", removeAssetFromAssignment);
router.put("/assets/:assetDetailId", updateAssetDetails);

export default router;
