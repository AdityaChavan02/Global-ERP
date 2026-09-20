import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import {
    uploadPolicyDocument,
    listActivePolicyDocuments,
    listAllPolicyDocuments,
    setPolicyDocumentActive,
    acknowledgePolicyDocument,
    getMyAcknowledgmentStatus,
    listAcknowledgmentAudit,
    remindPolicyDocument,
    PolicyDocumentError,
} from "../services/policyDocument.service";

export const uploadDocument = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded." });
        }
        const { title, effectiveDate } = req.body as { title?: string; effectiveDate?: string };
        if (!title) {
            return res.status(400).json({ success: false, message: "title is required." });
        }
        const doc = await uploadPolicyDocument({ title, file: req.file, effectiveDate: effectiveDate || null, uploadedBy: req.user?.email });
        return res.status(201).json({ success: true, data: doc });
    } catch (error: any) {
        if (error instanceof PolicyDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Upload policy document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listDocuments = async (_req: HrmsRequest, res: Response) => {
    const docs = await listActivePolicyDocuments();
    return res.status(200).json({ success: true, data: docs });
};

export const listAllDocuments = async (_req: HrmsRequest, res: Response) => {
    const docs = await listAllPolicyDocuments();
    return res.status(200).json({ success: true, data: docs });
};

export const setActive = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { isActive } = req.body as { isActive?: boolean };
        if (typeof isActive !== "boolean") {
            return res.status(400).json({ success: false, message: "isActive (boolean) is required." });
        }
        const doc = await setPolicyDocumentActive({ id: id as string, isActive, actor: req.user?.email });
        return res.status(200).json({ success: true, data: doc });
    } catch (error: any) {
        if (error instanceof PolicyDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Set policy document active error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const getMyStatus = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const status = await getMyAcknowledgmentStatus(req.employee.EMPNO);
    return res.status(200).json({ success: true, data: status });
};

export const acknowledge = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { id } = req.params;
        const { signatureName } = req.body as { signatureName?: string };
        const ack = await acknowledgePolicyDocument({
            policyDocumentId: id as string,
            employeeId: req.employee.EMPNO,
            signatureName: signatureName ?? "",
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
        });
        return res.status(201).json({ success: true, data: ack });
    } catch (error: any) {
        if (error instanceof PolicyDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Acknowledge policy document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const remind = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const result = await remindPolicyDocument({ policyDocumentId: id as string, actor: req.user?.email });
        return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
        if (error instanceof PolicyDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Remind policy document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// HR/Admin only: full audit trail, kept in its own section from the
// ordinary document list per the requirement that logs be visible to the
// user, HR, and admin separately from day-to-day document management.
export const getAuditLog = async (_req: HrmsRequest, res: Response) => {
    const audit = await listAcknowledgmentAudit();
    return res.status(200).json({ success: true, data: audit });
};
