// src/routes/procurementRoutes.ts
import express from "express";
import { 
  saveDraftRegistration, 
  getOnboardingVendors, 
  submitRegistration,
  getVendorRegistrationByRequestId,
  rejectVendor,
  approveVendor,
  blacklistVendor,
  requestCorrectionFromVendor,
  resendVendorLink,
  updateVendorMasterRecord,
  getVendorMasters,
  getBlacklistedVendors,
  sweepExpiredForms,
  reapproveVendor,
  getVendorAuditLogs,
  getAllVendorAuditLogs,
} from "../controllers/procurementController";
import {
  startGSTVerification,
  verifyCaptcha,
} from "../controllers/gstVerificationController";
import { authMiddleware } from "../middleware/authMiddleware";



const router = express.Router();


// PATCH endpoint to save/update draft registration data
router.patch("/registration-data/:requestId/draft", saveDraftRegistration);
// PATCH endpoint to submit registration (finalize draft)
router.patch("/registration-data/:requestId/submit", submitRegistration);

// GET vendor registration (including saved form data + deadline)
router.get("/registration-data/:requestId", getVendorRegistrationByRequestId);

// GET endpoint to fetch onboarding vendors — fronted calls /api/procurement/onboarding-vendors
router.get("/procurement/onboarding-vendors", authMiddleware, getOnboardingVendors);

// POST endpoint to sweep and auto-submit expired forms
router.post("/procurement/sweep-expired", authMiddleware, sweepExpiredForms);

// POST endpoint to reject a vendor
router.post("/procurement/vendors/:requestId/reject", authMiddleware, rejectVendor);
router.post("/procurement/vendors/:requestId/reapprove", authMiddleware, reapproveVendor);
// POST endpoint to approve a vendor
router.post("/procurement/vendors/:requestId/approve", authMiddleware, approveVendor);
// POST endpoint to blacklist a vendor permanently
router.post("/procurement/vendors/:requestId/blacklist", authMiddleware, blacklistVendor);
// POST endpoint to request correction from vendor
router.post("/procurement/vendors/:requestId/request-correction", authMiddleware, requestCorrectionFromVendor);
// POST endpoint for resending vendor registration link from procurement UI
router.post("/procurement/vendors/resend", authMiddleware, resendVendorLink);

// PATCH endpoint for admin to edit an approved vendor master record
router.patch("/procurement/vendors/master/:requestId", authMiddleware, updateVendorMasterRecord);

// GET all vendor master records (from the Vendor table)
router.get("/procurement/vendors/master", authMiddleware, getVendorMasters);

// GET all blacklisted vendor registrations
router.get("/procurement/vendors/blacklisted", authMiddleware, getBlacklistedVendors);

// GET vendor audit logs
router.get("/procurement/vendors/:requestId/audit-logs", authMiddleware, getVendorAuditLogs);

// GET all audit logs globally
router.get("/procurement/audit-logs", authMiddleware, getAllVendorAuditLogs);

// ─────────────────────────────────────────
// GST VERIFICATION ROUTES
// ─────────────────────────────────────────

// POST endpoint to start GST verification (initialize session and get captcha)
router.post("/gst/verify/start", authMiddleware, startGSTVerification);

// POST endpoint to verify captcha and fetch GST details
router.post("/gst/verify/captcha", authMiddleware, verifyCaptcha);

export default router;
