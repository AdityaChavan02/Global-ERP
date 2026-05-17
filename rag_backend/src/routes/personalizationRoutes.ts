import express from "express";
import { getPersonalization, updatePersonalization } from "../controllers/personalizationController";
import { authMiddleware } from "../middleware/authMiddleware";

const router = express.Router();

router.get("/personalization/:userId", authMiddleware, getPersonalization);
router.patch("/personalization/:userId", authMiddleware, updatePersonalization);

export default router;

