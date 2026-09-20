import { Response } from "express";
import { GrievanceStatus } from "@prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import {
    submitGrievance,
    listMyGrievances,
    listAllGrievances,
    listGrievancesAssignedToMe,
    assignGrievance,
    updateGrievanceStatus,
    GrievanceValidationError,
} from "../services/grievance.service";

export const submitMyGrievance = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { subject, description, category, attachmentUrls } = req.body as {
            subject?: string; description?: string; category?: string; attachmentUrls?: unknown;
        };
        if (!subject || !description) {
            return res.status(400).json({ success: false, message: "subject and description are required." });
        }
        const grievance = await submitGrievance({
            employeeId: req.employee.EMPNO,
            subject,
            description,
            category: typeof category === "string" ? category : null,
            attachmentUrls: Array.isArray(attachmentUrls) ? attachmentUrls.filter((u): u is string => typeof u === "string") : [],
        });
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

// HR only: the full queue, optionally filtered by status.
export const listAllGrievancesController = async (req: HrmsRequest, res: Response) => {
    const { status } = req.query as { status?: string };
    const filter = isValidStatus(status) ? status : undefined;
    const grievances = await listAllGrievances(filter);
    return res.status(200).json({ success: true, data: grievances });
};

// F7: HR assigns/reassigns the issue to whoever owns fixing it.
export const assignGrievanceController = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { assigneeEmpno } = req.body as { assigneeEmpno?: string };
        if (!assigneeEmpno) {
            return res.status(400).json({ success: false, message: "assigneeEmpno is required." });
        }
        const updated = await assignGrievance({ grievanceId: id as string, assigneeEmpno });
        return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
        if (error instanceof GrievanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Assign grievance error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// F7: issues assigned to the current employee, regardless of department.
export const listAssignedToMeController = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(200).json({ success: true, data: [] });
    }
    const grievances = await listGrievancesAssignedToMe(req.employee.EMPNO);
    return res.status(200).json({ success: true, data: grievances });
};

// HR gets unrestricted transitions; the assignee gets a narrower set
// (IN_PROGRESS/RESOLVED only - see ASSIGNEE_ALLOWED_TRANSITIONS) enforced
// by the service layer, not this route - both HR and a non-HR assignee
// hit this one endpoint.
export const updateGrievanceStatusController = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { status, resolution } = req.body as { status?: string; resolution?: string };
        if (!isValidStatus(status)) {
            return res.status(400).json({ success: false, message: "A valid status is required." });
        }
        const actingAsAssigneeEmpno = isHrDepartmentUser(req) ? undefined : req.employee?.EMPNO;
        const updated = await updateGrievanceStatus({ grievanceId: id as string, status, resolution, actingAsAssigneeEmpno });
        return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
        if (error instanceof GrievanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Update grievance status error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
