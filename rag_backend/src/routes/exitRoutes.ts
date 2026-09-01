import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import {
    submitExitClearance,
    getExitClearance,
    getAllExitClearances,
    submitExitFeedback,
    getExitFeedback,
    getAllExitFeedbacks,
} from "../controllers/exitController";

const router = express.Router();

// Exit Clearance
router.post("/exit/clearance", authMiddleware, requireAuth, requireHrDepartment, submitExitClearance);
router.get("/exit/clearances", authMiddleware, requireAuth, requireHrDepartment, getAllExitClearances);
router.get("/exit/clearance/:empNo", authMiddleware, requireAuth, requireHrDepartment, getExitClearance);

// Exit Feedback
router.post("/exit/feedback", authMiddleware, requireAuth, requireHrDepartment, submitExitFeedback);
router.get("/exit/feedbacks", authMiddleware, requireAuth, requireHrDepartment, getAllExitFeedbacks);
router.get("/exit/feedback/:empNo", authMiddleware, requireAuth, requireHrDepartment, getExitFeedback);

export default router;
