import express from "express";
import { createVendorRegistration } from "../controllers/vendorController";

const router = express.Router();

router.post("/vendor/registration", createVendorRegistration);

export default router;
