import express from "express";
import {
    // Onboarding
    submitOnboardingForm,
    getOnboardingSubmission,
    getAllOnboardingSubmissions,
    updateOnboardingSubmissionStatus,
    uploadCandidateDocuments,
    // ESI
    submitESIForm,
    getESISubmission,
    getAllESISubmissions,
    updateESISubmissionStatus,
    // EPF
    submitEPFForm,
    getEPFSubmission,
    getAllEPFSubmissions,
    updateEPFSubmissionStatus,
    // Nomination
    submitNominationForm,
    getNominationSubmission,
    getAllNominationSubmissions,
    updateNominationSubmissionStatus,
    // All submissions
    getCandidateAllSubmissions,
    // PDF
    setFormPdfUrl,
} from "../controllers/formSubmissionController";

const router = express.Router();

// ─────────────────────────────────────────────────────────────────
// ONBOARDING FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/onboarding/submit", submitOnboardingForm);
router.get("/forms/onboarding/:candidateId", getOnboardingSubmission);
router.get("/forms/onboarding", getAllOnboardingSubmissions);
router.patch("/forms/onboarding/:candidateId/status", updateOnboardingSubmissionStatus);
router.patch("/forms/onboarding/:candidateId/documents", uploadCandidateDocuments);

// ─────────────────────────────────────────────────────────────────
// ESI FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/esi/submit", submitESIForm);
router.get("/forms/esi/:candidateId", getESISubmission);
router.get("/forms/esi", getAllESISubmissions);
router.patch("/forms/esi/:submissionId/status", updateESISubmissionStatus);

// ─────────────────────────────────────────────────────────────────
// EPF FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/epf/submit", submitEPFForm);
router.get("/forms/epf/:candidateId", getEPFSubmission);
router.get("/forms/epf", getAllEPFSubmissions);
router.patch("/forms/epf/:submissionId/status", updateEPFSubmissionStatus);

// ─────────────────────────────────────────────────────────────────
// NOMINATION FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/nomination/submit", submitNominationForm);
router.get("/forms/nomination/:candidateId", getNominationSubmission);
router.get("/forms/nomination", getAllNominationSubmissions);
router.patch("/forms/nomination/:submissionId/status", updateNominationSubmissionStatus);

// ─────────────────────────────────────────────────────────────────
// EXPORT INQUIRY FORM ROUTES
// ─────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────
// GET ALL CANDIDATE SUBMISSIONS
// ─────────────────────────────────────────────────────────────────
router.get("/forms/candidate/:candidateId/all", getCandidateAllSubmissions);

// -----------------------------------------------------------------
// STORE COMPANY-FORMAT PDF ON A SUBMISSION (F9)
// -----------------------------------------------------------------
router.patch("/forms/:formType/:candidateId/pdf", setFormPdfUrl);

export default router;
