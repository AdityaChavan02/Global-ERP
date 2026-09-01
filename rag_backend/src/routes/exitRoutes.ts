import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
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
router.post("/exit/clearance", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, submitExitClearance);
router.get("/exit/clearances", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getAllExitClearances);
router.get("/exit/clearance/:empNo", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getExitClearance);

// Exit Feedback
router.post("/exit/feedback", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, submitExitFeedback);
router.get("/exit/feedbacks", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getAllExitFeedbacks);
router.get("/exit/feedback/:empNo", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getExitFeedback);

export default router;
