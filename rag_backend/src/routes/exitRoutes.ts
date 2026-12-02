import { hideSettlement } from "../middleware/moneyVisibility";
import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { exitCaseAccess } from "../middleware/exitCaseAccess";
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
router.post("/exit/clearance", authMiddleware, requireAuth, requireArea("exit_nodues"), attachRlsDb, submitExitClearance);
router.get("/exit/clearances", authMiddleware, requireAuth, requireArea("exit_nodues"), attachRlsDb, getAllExitClearances);
router.get("/exit/clearance/:empNo", authMiddleware, requireAuth, requireArea("exit_nodues"), attachRlsDb, getExitClearance);

// Exit Feedback
router.post("/exit/feedback", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, submitExitFeedback);
router.get("/exit/feedbacks", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, getAllExitFeedbacks);
router.get("/exit/feedback/:empNo", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, getExitFeedback);

// Exit Case (umbrella: checklist / handover / no-dues / settlement / interview)
router.get("/exit/cases", authMiddleware, requireAuth, exitCaseAccess, hideSettlement, attachRlsDb, getAllExitCases);
router.get("/exit/case/:empNo", authMiddleware, requireAuth, exitCaseAccess, hideSettlement, attachRlsDb, getExitCase);
router.get("/exit/case/:empNo/settlement-suggestion", authMiddleware, requireAuth, requireArea("exit_settlement"), attachRlsDb, getSettlementSuggestionController);
router.put("/exit/case/:empNo", authMiddleware, requireAuth, exitCaseAccess, hideSettlement, attachRlsDb, upsertExitCase);
router.post("/exit/case/:empNo/interview-token", authMiddleware, requireAuth, requireArea("separation"), attachRlsDb, createExitInterviewToken);

export default router;
