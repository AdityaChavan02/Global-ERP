import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { rateLimit } from "../middleware/security";
import * as c from "../controllers/phonePunchController";

const router = Router();
const auth = [authMiddleware, requireAuth];
const perPerson = (windowMs: number, max: number) => rateLimit({ windowMs, max, key: (req) => `${(req as any).user?.id ?? req.ip}`, message: "Too many attempts. Please wait a minute." });

// The person
router.get("/me", ...auth, c.getMine);
router.post("/consent", ...auth, perPerson(60_000, 10), c.postConsent);
router.post("/enrol", ...auth, perPerson(60_000, 6), c.postEnrol);
router.get("/challenge", ...auth, perPerson(60_000, 60), c.getChallenge);
router.post("/precheck", ...auth, perPerson(60_000, 30), c.postPrecheck);
router.post("/punch", ...auth, perPerson(60_000, 30), c.postPunch);
router.post("/presence", ...auth, perPerson(60_000, 20), c.postPresence);
router.post("/attempt", ...auth, perPerson(60_000, 40), c.postAttempt);

// HR
router.get("/admin", ...auth, requireArea("attendance"), c.adminOverview);
router.put("/admin/settings", ...auth, c.adminSaveSettings);
router.post("/admin/sites", ...auth, requireArea("attendance", { needAll: true }), c.adminAddSite);
router.put("/admin/sites/:id", ...auth, requireArea("attendance", { needAll: true }), c.adminUpdateSite);
router.delete("/admin/sites/:id", ...auth, requireArea("attendance", { needAll: true }), c.adminDeleteSite);
router.put("/admin/profile/:empNo", ...auth, requireArea("attendance", { needAll: true }), c.adminSaveProfile);
// Where punches were, and the pictures: HR and finance only (checked inside).
router.get("/proof", ...auth, c.listProof);
router.get("/proof/:id/picture", ...auth, c.getPicture);
router.post("/proof/:id/place", ...auth, perPerson(60_000, 20), c.lookUpPlace);
// HR decides a held punch, or takes back one that was not genuine.
router.post("/admin/log/:id/decide", ...auth, c.decideFlagged);

export default router;
