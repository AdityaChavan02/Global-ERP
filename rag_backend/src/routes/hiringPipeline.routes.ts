import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { attachRlsDb } from "../middleware/rlsContext";
import {
    sendOffer,
    startOnboarding,
    getPipeline,
    createAgreement,
    listAgreements,
    ceoSignAgreement,
    setCeo,
    ceoOverview,
} from "../controllers/hiringPipelineController";

const router = Router();

// HR-department manages the pipeline. The CEO-sign route is authenticated
// (any login) and the CEO check happens in the service against User.is_ceo,
// so a CEO who is not in dept-hr can still sign.
const hr = [authMiddleware, requireAuth, requireArea("recruitment"), attachRlsDb];
const authed = [authMiddleware, requireAuth, attachRlsDb];

router.get("/hiring/pipeline", ...hr, getPipeline);
router.post("/hiring/candidates/:id/send-offer", ...hr, sendOffer);
router.post("/hiring/onboarding/:id/start", ...hr, startOnboarding);
router.post("/hiring/agreements", ...hr, createAgreement);
router.get("/hiring/agreements", ...authed, listAgreements);
router.post("/hiring/agreements/:id/ceo-sign", ...authed, ceoSignAgreement);
router.post("/hiring/ceo", ...authed, setCeo);
router.get("/ceo/overview", ...authed, ceoOverview);

export default router;
