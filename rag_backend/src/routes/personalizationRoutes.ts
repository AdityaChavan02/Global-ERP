import express from "express";
import { getPersonalization, updatePersonalization } from "../controllers/personalizationController";

const router = express.Router();

router.get("/personalization/:userId", getPersonalization);
router.patch("/personalization/:userId", updatePersonalization);

export default router;
