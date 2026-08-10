import { Router } from "express";
import {
  getTravelClaims,
  createTravelClaim,
  deleteTravelClaim,
  getMasterEmployees,
} from "../controllers/financeController";

const router = Router();

router.get("/travel-claims", getTravelClaims);
router.post("/travel-claims", createTravelClaim);
router.delete("/travel-claims/:id", deleteTravelClaim);
router.get("/master-employees", getMasterEmployees);

export default router;
