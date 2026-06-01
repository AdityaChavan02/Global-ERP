import express from "express";
import {
    getAllExportInquirySubmissions,
    getAllExportInquiryPackages,
    getExportInquirySubmission,
    createExportInquiryPackage,
    submitExportInquiryForm,
    updateExportInquirySubmissionStatus,
} from "../controllers/formSubmissionController";

const router = express.Router();

router.post("/export/inquiry", submitExportInquiryForm);
router.get("/export/inquiry", getAllExportInquirySubmissions);
router.post("/export/inquiry-packages", createExportInquiryPackage);
router.get("/export/inquiry-packages", getAllExportInquiryPackages);
router.get("/export/inquiry/:inquiryId", getExportInquirySubmission);
router.patch("/export/inquiry/:submissionId/status", updateExportInquirySubmissionStatus);

export default router;
