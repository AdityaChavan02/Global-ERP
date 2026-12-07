import express from "express";
import {
    loginUser, logoutUser, refreshUserToken,
    setNewPassword, setMyPhoto, endOtherSessions, forgotPassword, verifyResetCode, resetPassword,
} from "../controllers/authController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";

const router = express.Router();

router.post("/login", loginUser);
router.post("/logout", logoutUser);
router.post("/refresh", refreshUserToken);

// Self-service forgot-password: public, token-in-email is the credential.
router.post("/forgot-password", forgotPassword);
router.post("/verify-reset-code", verifyResetCode);
router.post("/reset-password", resetPassword);

// First-login (or voluntary) password change - requires an active session.
router.post("/set-new-password", authMiddleware, requireAuth, setNewPassword);
router.put("/me/photo", authMiddleware, requireAuth, setMyPhoto);
router.post("/sessions/end-others", authMiddleware, requireAuth, endOtherSessions);

export default router;