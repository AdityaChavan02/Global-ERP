import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { deleteProposal, listProposals, createProposal, updateProposal, submitProposal, directorDecision, financeDecision, proposalLetter, salaryHistory } from "../controllers/salaryProposalController";

// Salary decisions. Every handler checks who is calling and strips figures the caller may not see.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/", listProposals);
router.post("/", createProposal);
router.get("/history/:empNo", salaryHistory);
router.patch("/:id", updateProposal);
router.delete("/:id", deleteProposal);
router.post("/:id/submit", submitProposal);
router.post("/:id/director", directorDecision);
router.post("/:id/finance", financeDecision);
router.get("/:id/letter", proposalLetter);
export default router;
