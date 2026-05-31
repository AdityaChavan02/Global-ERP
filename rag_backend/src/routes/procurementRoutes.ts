// src/routes/procurementRoutes.ts
import express from "express";
import { 
  saveDraftRegistration, 
  getOnboardingVendors, 
  submitRegistration,
  getVendorRegistrationByRequestId,
  rejectVendor,
  approveVendor,
  requestCorrectionFromVendor,
  resendVendorLink,
  updateVendorMasterRecord,
} from "../controllers/procurementController";



const router = express.Router();


// PATCH endpoint to save/update draft registration data
router.patch("/registration-data/:requestId/draft", saveDraftRegistration);
// PATCH endpoint to submit registration (finalize draft)
router.patch("/registration-data/:requestId/submit", submitRegistration);

// GET vendor registration (including saved form data + deadline)
router.get("/registration-data/:requestId", getVendorRegistrationByRequestId);

// GET endpoint to fetch onboarding vendors — fronted calls /api/procurement/onboarding-vendors
router.get("/procurement/onboarding-vendors", getOnboardingVendors);

// POST endpoint to reject a vendor
router.post("/procurement/vendors/:requestId/reject", rejectVendor);
// POST endpoint to approve a vendor
router.post("/procurement/vendors/:requestId/approve", approveVendor);
// POST endpoint to request correction from vendor
router.post("/procurement/vendors/:requestId/request-correction", requestCorrectionFromVendor);
// POST endpoint for resending vendor registration link from procurement UI
router.post("/procurement/vendors/resend", resendVendorLink);

// PATCH endpoint for admin to edit an approved vendor master record
router.patch("/vendor-master/:id", updateVendorMasterRecord);

export default router;
