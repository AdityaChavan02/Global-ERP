import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { attachRlsDb } from "../middleware/rlsContext";
import {
    submitExitClearance,
    getExitClearance,
    getAllExitClearances,
    submitExitFeedback,
    getExitFeedback,
    getAllExitFeedbacks,
    getAllExitCases,
    getExitCase,
    upsertExitCase,
    createExitInterviewToken,
    getSettlementSuggestionController,
} from "../controllers/exitController";

const router = express.Router();

// Exit Clearance
router.post("/exit/clearance", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, submitExitClearance);
router.get("/exit/clearances", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getAllExitClearances);
router.get("/exit/clearance/:empNo", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getExitClearance);

// Exit Feedback
router.post("/exit/feedback", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, submitExitFeedback);
router.get("/exit/feedbacks", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, getAllExitFeedbacks);
router.get("/exit/feedback/:empNo", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, getExitFeedback);

// Exit Case (umbrella: checklist / handover / no-dues / settlement / interview)
router.get("/exit/cases", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, getAllExitCases);
router.get("/exit/case/:empNo", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, getExitCase);
router.get("/exit/case/:empNo/settlement-suggestion", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb, getSettlementSuggestionController);
router.put("/exit/case/:empNo", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, upsertExitCase);
router.post("/exit/case/:empNo/interview-token", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, createExitInterviewToken);

export default router;
