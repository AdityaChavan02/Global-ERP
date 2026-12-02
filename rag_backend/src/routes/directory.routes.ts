import { Router, Request, Response } from "express";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";

/** Names and departments of active employees, for the people pickers. Anyone signed in; nothing else about a person. */
const router = Router();

router.get("/tasks/directory", authMiddleware, requireAuth, async (_req: Request, res: Response) => {
    try {
        const rows = await prisma.employee.findMany({
            where: { status: "ACTIVE" },
            select: { EMPNO: true, name: true, department: true },
            orderBy: { name: "asc" },
        });
        return res.json({ success: true, employees: rows });
    } catch (error) {
        console.error("[directory] failed:", error);
        return res.status(500).json({ success: false, message: "Could not load the list of people." });
    }
});

export default router;
