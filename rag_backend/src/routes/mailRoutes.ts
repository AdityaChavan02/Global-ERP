import express from "express";
import {
    sendGeneralEmail,
    sendWelcome,
    sendPasswordReset,
    sendOfferLetter,
    sendOnboarding,
    sendAdminCandidateLinks,
    sendExportVendorRegistrationLinks,
    sendVendorRegistrationLink,} from "../controllers/mailController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole } from "../middleware/rbac";
import { Role } from "@prisma/client";

const router = express.Router();

// Route to send general email
router.post("/mail/send", sendGeneralEmail);

// Route to send welcome email
router.post("/mail/welcome", sendWelcome);

// Route to send password reset email
router.post("/mail/password-reset", sendPasswordReset);

// Route to send offer letter email — HRMS spec 5.5: HR/Admin only.
router.post("/mail/offer-letter", authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN), sendOfferLetter);

// Route to send employee onboarding email
router.post("/mail/onboarding", sendOnboarding);

// Route to send candidate links email (Admin Department)
router.post("/mail/admin/send-candidate-links", authMiddleware, sendAdminCandidateLinks);

// Route to send vendor registration link email (Procurement Department)
router.post("/mail/procurement/vendor-registration-link", authMiddleware, sendVendorRegistrationLink);

// Route to send export vendor registration links (Export Department)
router.post("/mail/export/send-registration-links", sendExportVendorRegistrationLinks);

export default router;
