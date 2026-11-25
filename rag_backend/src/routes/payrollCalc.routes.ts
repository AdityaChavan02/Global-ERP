import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import * as P from "../controllers/payrollCalcController";

const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/policy", P.getPolicy);
router.post("/structure-preview", P.structurePreview);
router.post("/sample-payslip", P.samplePayslip);
export default router;
