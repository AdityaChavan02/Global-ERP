import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole } from "../middleware/rbac";
import { Role } from "@prisma/client";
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
router.post("/exit/clearance", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), submitExitClearance);
router.get("/exit/clearances", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), getAllExitClearances);
router.get("/exit/clearance/:empNo", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), getExitClearance);

// Exit Feedback
router.post("/exit/feedback", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), submitExitFeedback);
router.get("/exit/feedbacks", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), getAllExitFeedbacks);
router.get("/exit/feedback/:empNo", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), getExitFeedback);

export default router;
