import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { handleEmployeeQuery } from "../controllers/employeeQueryController";

const router = Router();

router.post("/employee-query", authMiddleware, handleEmployeeQuery);

export default router;
