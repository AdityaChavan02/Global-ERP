import { Router } from "express";
import { getOffer, acceptOffer, declineOffer, declineReasons, getAgreement, signAgreement } from "../controllers/publicHiringController";
import {
    getExitInterviewByToken,
    submitExitInterviewByToken,
} from "../controllers/publicExitInterviewController";

// Public, unauthenticated token pages: the candidate accepts an offer and
// signs the agreement; a departing employee fills the exit interview.
const router = Router();

router.get("/public/offer/:token", getOffer);
router.post("/public/offer/:token/accept", acceptOffer);
router.post("/public/offer/:token/decline", declineOffer);
router.get("/public/offer-decline-reasons", declineReasons);
router.get("/public/agreement/:token", getAgreement);
router.post("/public/agreement/:token/sign", signAgreement);
router.get("/public/exit-interview/:token", getExitInterviewByToken);
router.post("/public/exit-interview/:token", submitExitInterviewByToken);

export default router;
