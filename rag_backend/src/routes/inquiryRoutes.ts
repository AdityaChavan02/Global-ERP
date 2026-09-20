import express, { Response, NextFunction } from "express";
import * as inquiryController from "../controllers/inquiryController";
import { AuthRequest, authMiddleware } from "../middleware/authMiddleware";
import { attachRlsDb } from "../middleware/rlsContext";

const router = express.Router();

// Middleware to check if user is authenticated as EXIM
const isEXIM = (req: AuthRequest, res: Response, next: NextFunction) => {
  const department = req.user?.department_id;
  if (department !== "dept-export") {
    return res.status(403).json({
      success: false,
      message: "You don't have permission to access this resource",
    });
  }
  next();
};

// EXIM Routes (Protected - auth first, then department check)
router.post("/inquiry", authMiddleware, isEXIM, attachRlsDb, inquiryController.createInquiry);
router.get("/inquiry", authMiddleware, isEXIM, attachRlsDb, inquiryController.listInquiries);
router.post("/inquiry/send", authMiddleware, isEXIM, attachRlsDb, inquiryController.sendInquiry);
router.get("/inquiry/archives/approved", authMiddleware, isEXIM, attachRlsDb, inquiryController.listApprovedInquiryArchives);
router.get("/inquiry/archives/approved/:archiveId/compare", authMiddleware, isEXIM, attachRlsDb, inquiryController.compareApprovedInquiry);
router.delete("/inquiry/:inquiryId", authMiddleware, isEXIM, attachRlsDb, inquiryController.deleteInquiry);
router.get("/inquiry/submissions/rejected", authMiddleware, isEXIM, attachRlsDb, inquiryController.listRejectedInquirySubmissions);
router.get("/inquiry/submissions/:inquiryId", authMiddleware, isEXIM, attachRlsDb, inquiryController.getInquirySubmissions);
router.patch("/inquiry/submissions/:submissionId/approve", authMiddleware, isEXIM, attachRlsDb, inquiryController.approveSubmission);
router.patch("/inquiry/submissions/:submissionId/reject", authMiddleware, isEXIM, attachRlsDb, inquiryController.rejectSubmission);

// Vendor Routes (Token-based access)
router.get("/inquiry/:token", inquiryController.getInquiryByToken);
router.post("/inquiry/:token/submit", inquiryController.submitInquiryResponse);
router.get("/my-submissions", inquiryController.getVendorSubmissions);

export default router;
