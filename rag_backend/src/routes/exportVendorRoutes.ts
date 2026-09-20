import express from "express";
import {
    submitExportVendorRegistration,
    getAllExportVendorSubmissions,
    getRejectedExportVendorSubmissions,
    getExportVendorSubmission,
    approveExportVendorSubmission,
    rejectExportVendorSubmission,
    requestRevisionExportVendorSubmission,
    getAllExportVendors,
    getExportVendorSubmissionsRevisions,
    getExportVendorSubmissionByEmail,
} from "../controllers/formSubmissionController";

const router = express.Router();

// Vendor submits registration (creates/updates a submission)
router.post("/export/vendor/registration", submitExportVendorRegistration);

// Export head: list submissions pending review
router.get("/export/vendor/submissions", getAllExportVendorSubmissions);

// Export head: list rejected submissions with remarks
router.get("/export/vendor/submissions/rejected", getRejectedExportVendorSubmissions);

// View a single submission
router.get("/export/vendor/submissions/:submissionId", getExportVendorSubmission);

// View a single submission by email
router.get("/export/vendor/submissions/by-email/:email", getExportVendorSubmissionByEmail);

// View revisions of a single submission
router.get("/export/vendor/submissions/:submissionId/revisions", getExportVendorSubmissionsRevisions);

// Approvals, Rejections and Revisions
router.patch("/export/vendor/submissions/:submissionId/approve", approveExportVendorSubmission);
router.patch("/export/vendor/submissions/:submissionId/reject", rejectExportVendorSubmission);
router.patch("/export/vendor/submissions/:submissionId/request-revision", requestRevisionExportVendorSubmission);

// Export vendor master database: approved/active vendors live here.
router.get("/export/vendor", getAllExportVendors);

// Keep legacy endpoint for reading one master vendor by database id.
import prisma from "../prisma/client";

router.get("/export/vendor/:vendorId", async (req, res) => {
    try {
        const { vendorId } = req.params;
        const vendor = await prisma.exportVendor.findUnique({ where: { id: vendorId } });
        if (!vendor) return res.status(404).json({ success: false, message: "Vendor not found" });
        return res.status(200).json({ success: true, data: vendor });
    } catch (error) {
        console.error("Error fetching export vendor:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch vendor" });
    }
});

export default router;
