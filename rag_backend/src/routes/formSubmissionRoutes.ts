import express from "express";
import { candidateOrStaff, onboardingStaff } from "../middleware/candidateAccess";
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
router.post("/forms/onboarding/submit", candidateOrStaff, submitOnboardingForm);
router.get("/forms/onboarding/:candidateId", candidateOrStaff, getOnboardingSubmission);
router.get("/forms/onboarding", ...onboardingStaff, getAllOnboardingSubmissions);
router.patch("/forms/onboarding/:candidateId/status", ...onboardingStaff, updateOnboardingSubmissionStatus);
router.patch("/forms/onboarding/:candidateId/documents", candidateOrStaff, uploadCandidateDocuments);

// ─────────────────────────────────────────────────────────────────
// ESI FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/esi/submit", candidateOrStaff, submitESIForm);
router.get("/forms/esi/:candidateId", candidateOrStaff, getESISubmission);
router.get("/forms/esi", ...onboardingStaff, getAllESISubmissions);
router.patch("/forms/esi/:submissionId/status", ...onboardingStaff, updateESISubmissionStatus);

// ─────────────────────────────────────────────────────────────────
// EPF FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/epf/submit", candidateOrStaff, submitEPFForm);
router.get("/forms/epf/:candidateId", candidateOrStaff, getEPFSubmission);
router.get("/forms/epf", ...onboardingStaff, getAllEPFSubmissions);
router.patch("/forms/epf/:submissionId/status", ...onboardingStaff, updateEPFSubmissionStatus);

// ─────────────────────────────────────────────────────────────────
// NOMINATION FORM ROUTES
// ─────────────────────────────────────────────────────────────────
router.post("/forms/nomination/submit", candidateOrStaff, submitNominationForm);
router.get("/forms/nomination/:candidateId", candidateOrStaff, getNominationSubmission);
router.get("/forms/nomination", ...onboardingStaff, getAllNominationSubmissions);
router.patch("/forms/nomination/:submissionId/status", ...onboardingStaff, updateNominationSubmissionStatus);

// ─────────────────────────────────────────────────────────────────
// EXPORT INQUIRY FORM ROUTES
// ─────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────
// GET ALL CANDIDATE SUBMISSIONS
// ─────────────────────────────────────────────────────────────────
router.get("/forms/candidate/:candidateId/all", candidateOrStaff, getCandidateAllSubmissions);

// -----------------------------------------------------------------
// STORE COMPANY-FORMAT PDF ON A SUBMISSION (F9)
// -----------------------------------------------------------------
router.patch("/forms/:formType/:candidateId/pdf", candidateOrStaff, setFormPdfUrl);

export default router;
