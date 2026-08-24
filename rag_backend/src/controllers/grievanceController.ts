import { Response } from "express";
import { GrievanceStatus } from "@prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { submitGrievance, listMyGrievances, listAllGrievances, updateGrievanceStatus, GrievanceValidationError } from "../services/grievance.service";

export const submitMyGrievance = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { subject, description } = req.body as { subject?: string; description?: string };
        if (!subject || !description) {
            return res.status(400).json({ success: false, message: "subject and description are required." });
        }
        const grievance = await submitGrievance({ employeeId: req.employee.EMPNO, subject, description });
        return res.status(201).json({ success: true, data: grievance });
    } catch (error: any) {
        if (error instanceof GrievanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Submit grievance error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listMyGrievancesController = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const grievances = await listMyGrievances(req.employee.EMPNO);
    return res.status(200).json({ success: true, data: grievances });
};

function isValidStatus(value: unknown): value is GrievanceStatus {
    return typeof value === "string" && value in GrievanceStatus;
}

// HR/Admin only: the full queue, optionally filtered by status.
export const listAllGrievancesController = async (req: HrmsRequest, res: Response) => {
    const { status } = req.query as { status?: string };
    const filter = isValidStatus(status) ? status : undefined;
    const grievances = await listAllGrievances(filter);
    return res.status(200).json({ success: true, data: grievances });
};

export const updateGrievanceStatusController = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { status, resolution } = req.body as { status?: string; resolution?: string };
        if (!isValidStatus(status)) {
            return res.status(400).json({ success: false, message: "A valid status is required." });
        }
        const updated = await updateGrievanceStatus({ grievanceId: id as string, status, resolution });
        return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
        if (error instanceof GrievanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Update grievance status error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
