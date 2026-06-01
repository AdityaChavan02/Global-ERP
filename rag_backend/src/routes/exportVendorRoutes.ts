import express from "express";
import {
    submitExportVendorRegistration,
    getAllExportVendorSubmissions,
    getRejectedExportVendorSubmissions,
    getExportVendorSubmission,
    approveExportVendorSubmission,
    rejectExportVendorSubmission,
    getAllExportVendors,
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

// Approve a submission (Export Head)
router.patch("/export/vendor/submissions/:submissionId/approve", approveExportVendorSubmission);

// Reject a submission (Export Head)
router.patch("/export/vendor/submissions/:submissionId/reject", rejectExportVendorSubmission);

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
