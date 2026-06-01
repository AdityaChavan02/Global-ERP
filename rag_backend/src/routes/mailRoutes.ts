import express from "express";
import {
    sendGeneralEmail,
    sendWelcome,
    sendPasswordReset,
    sendOfferLetter,
    sendOnboarding,
    sendAdminCandidateLinks,
    sendExportInquiryLinks,
    sendExportVendorRegistrationLinks,
} from "../controllers/mailController";

const router = express.Router();

// Route to send general email
router.post("/mail/send", sendGeneralEmail);

// Route to send welcome email
router.post("/mail/welcome", sendWelcome);

// Route to send password reset email
router.post("/mail/password-reset", sendPasswordReset);

// Route to send offer letter email
router.post("/mail/offer-letter", sendOfferLetter);

// Route to send employee onboarding email
router.post("/mail/onboarding", sendOnboarding);

// Route to send candidate links email (Admin Department)
router.post("/mail/admin/send-candidate-links", sendAdminCandidateLinks);

// Route to send export inquiry links (Export Department)
router.post("/mail/export/send-inquiry-links", sendExportInquiryLinks);

// Route to send export vendor registration links (Export Department)
router.post("/mail/export/send-registration-links", sendExportVendorRegistrationLinks);

export default router;
