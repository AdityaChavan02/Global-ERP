import express from "express";
import { loginUser, logoutUser, refreshUserToken } from "../controllers/authController";

const router = express.Router();

router.post("/login", loginUser);
router.post("/logout", logoutUser);
router.post("/refresh", refreshUserToken);

export default router;