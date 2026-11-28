import { requireArea } from "../utils/areaAccess";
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
import { requireAuth, requireHrDepartment } from "../middleware/rbac";

const router = express.Router();

// Route to send general email
// Free-form mail from the company address: only the company administrator, or any signed-in person could phish colleagues.
router.post("/mail/send", authMiddleware, requireAuth, requireArea("company_settings", { needAll: true }), sendGeneralEmail);

// Route to send welcome email
router.post("/mail/welcome", authMiddleware, requireAuth, requireArea("company_settings"), sendWelcome);

// Route to send password reset email
router.post("/mail/password-reset", authMiddleware, requireAuth, requireArea("company_settings"), sendPasswordReset);

// Route to send offer letter email - HRMS spec 5.5: HR only.
router.post("/mail/offer-letter", authMiddleware, requireAuth, requireArea("company_settings"), sendOfferLetter);

// Route to send employee onboarding email
router.post("/mail/onboarding", authMiddleware, requireAuth, requireArea("onboarding"), sendOnboarding);

// Route to send candidate links email (Admin Department)
router.post("/mail/admin/send-candidate-links", authMiddleware, requireAuth, requireArea("onboarding"), sendAdminCandidateLinks);

// Route to send vendor registration link email (Procurement Department)
router.post("/mail/procurement/vendor-registration-link", authMiddleware, requireAuth, requireArea("company_settings"), sendVendorRegistrationLink);

// Route to send export vendor registration links (Export Department)
router.post("/mail/export/send-registration-links", authMiddleware, requireAuth, requireArea("company_settings"), sendExportVendorRegistrationLinks);

export default router;
