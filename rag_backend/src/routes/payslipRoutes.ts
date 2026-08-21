import { Router } from "express";
import {
  generatePayslip,
  generateBulkPayslips,
  getPayslipsByMonth,
  getPayslipsByEmployee,
  getPayslip,
  deletePayslip,
} from "../controllers/payslipController";
import { authMiddleware } from "../middleware/authMiddleware";

const router = Router();

router.post("/payslips/generate", authMiddleware, generatePayslip);
router.post("/payslips/generate-bulk", authMiddleware, generateBulkPayslips);
router.get("/payslips", authMiddleware, getPayslipsByMonth);
router.get("/payslips/:empNo", authMiddleware, getPayslipsByEmployee);
router.get("/payslip/:empNo/:month/:year", authMiddleware, getPayslip);
router.delete("/payslip/:empNo/:month/:year", authMiddleware, deletePayslip);

export default router;
