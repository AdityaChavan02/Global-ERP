import { Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import {
    createSalaryStructure,
    getCurrentSalaryStructure,
    getSalaryStructureHistory,
} from "../services/salaryStructure.service";
import prisma from "../prisma/client";

// HR only (enforced at route level): create a new salary structure
// version for an employee. Requires a "reason" whenever a prior structure
// already exists (HRMS spec 5.3: "require a reason field" when editing).
export const createSalaryStructureForEmployee = async (req: AuthRequest, res: Response) => {
    try {
        const { empNo } = req.params;
        const { ctcAnnual, reason } = req.body as { ctcAnnual?: number; reason?: string };

        if (typeof ctcAnnual !== "number" || !Number.isFinite(ctcAnnual) || ctcAnnual <= 0) {
            return res.status(400).json({ success: false, message: "ctcAnnual must be a positive number." });
        }

        const employee = await prisma.employee.findUnique({ where: { EMPNO: empNo as string }, select: { EMPNO: true } });
        if (!employee) {
            return res.status(404).json({ success: false, message: "Employee not found." });
        }

        const existing = await getCurrentSalaryStructure(empNo as string);
        if (existing && !reason?.trim()) {
            return res.status(400).json({ success: false, message: "A reason is needed when revising an existing salary structure." });
        }

        const created = await createSalaryStructure(
            empNo as string,
            ctcAnnual,
            { userId: req.user?.id, actorLabel: req.user?.email },
            reason?.trim()
        );

        return res.status(201).json({ success: true, data: created });
    } catch (error: any) {
        console.error("Create salary structure error:", error);
        return res.status(400).json({ success: false, message: error?.message ?? "We couldn't create salary structure just now. Please try again." });
    }
};

// HR (any employee) or the employee themself (own record only) - see
// route-level requireEmployeeOwnership. Never manager-visible, per the
// RBAC matrix: salary/statutory data is not a "basic field."
export const getSalaryStructureForEmployee = async (req: AuthRequest, res: Response) => {
    try {
        const { empNo } = req.params;
        const { history } = req.query as { history?: string };

        if (history === "true") {
            const rows = await getSalaryStructureHistory(empNo as string);
            return res.status(200).json({ success: true, data: rows });
        }

        const current = await getCurrentSalaryStructure(empNo as string);
        if (!current) {
            return res.status(404).json({ success: false, message: "No salary structure found for this employee." });
        }
        return res.status(200).json({ success: true, data: current });
    } catch (error) {
        console.error("Get salary structure error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
