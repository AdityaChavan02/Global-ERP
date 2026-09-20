import express from "express";
import { getPersonalization, updatePersonalization } from "../controllers/personalizationController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";

const router = express.Router();

router.get("/personalization/:userId", authMiddleware, requireAuth, attachRlsDb, getPersonalization);
router.patch("/personalization/:userId", authMiddleware, requireAuth, attachRlsDb, updatePersonalization);

export default router;

