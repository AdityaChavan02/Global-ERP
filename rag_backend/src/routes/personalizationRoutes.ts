import express, { Response, NextFunction } from "express";
import type { AuthRequest } from "../middleware/authMiddleware";
import { getPersonalization, updatePersonalization } from "../controllers/personalizationController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";

const router = express.Router();

// Personal settings belong to one person: the database does not enforce that, so it is enforced here.
const ownSettings = (req: AuthRequest, res: Response, next: NextFunction) =>
  String(req.user?.id) === String(req.params.userId) ? next() : res.status(403).json({ message: "You can only open your own settings." });

router.get("/personalization/:userId", authMiddleware, requireAuth, ownSettings, attachRlsDb, getPersonalization);
router.patch("/personalization/:userId", authMiddleware, requireAuth, ownSettings, attachRlsDb, updatePersonalization);

export default router;

