import { Response } from "express";
import { EmployeeDocumentType } from "@prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import {
    createHrDocument,
    listHrDocuments,
    getHrDocumentDetail,
    deleteHrDocument,
    HrDocumentError,
} from "../services/hrDocument.service";

function isValidDocumentType(value: unknown): value is EmployeeDocumentType {
    return typeof value === "string" && value in EmployeeDocumentType;
}

// HR only (route guard): upload a file and assign it to specific
// employees or everyone.
export const uploadHrDocument = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded." });
        }
        const documentType = isValidDocumentType(req.body.documentType) ? req.body.documentType : EmployeeDocumentType.OTHER;
        const assignedToAll = req.body.assignedToAll === "true" || req.body.assignedToAll === true;
        let assignedTo: string[] = [];
        if (!assignedToAll) {
            try {
                const parsed = JSON.parse(req.body.assignedTo || "[]");
                if (Array.isArray(parsed)) assignedTo = parsed.filter((x) => typeof x === "string");
            } catch {
                assignedTo = [];
            }
        }
        const record = await createHrDocument({
            documentType,
            file: req.file,
            assignedToAll,
            assignedTo,
            uploadedBy: req.user?.email,
        });
        return res.status(201).json({ success: true, data: record });
    } catch (error) {
        if (error instanceof HrDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Upload HR document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listHrDocumentsController = async (_req: HrmsRequest, res: Response) => {
    const docs = await listHrDocuments();
    return res.status(200).json({ success: true, data: docs });
};

export const getHrDocumentDetailController = async (req: HrmsRequest, res: Response) => {
    const detail = await getHrDocumentDetail(req.params.id as string);
    if (!detail) {
        return res.status(404).json({ success: false, message: "Document not found." });
    }
    return res.status(200).json({ success: true, data: detail });
};

export const deleteHrDocumentController = async (req: HrmsRequest, res: Response) => {
    try {
        await deleteHrDocument(req.params.id as string, req.user?.email);
        return res.status(200).json({ success: true });
    } catch (error) {
        if (error instanceof HrDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Delete HR document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
