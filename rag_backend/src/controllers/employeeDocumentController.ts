import { Response } from "express";
import { EmployeeDocumentType, DocumentClassification } from "@prisma/client";
import { HrmsRequest, canAccessEmployeeResource } from "../middleware/rbac";
import { areaLevelFor, takenAway } from "../utils/areaAccess";
import prisma from "../prisma/client";
import {
    uploadEmployeeDocument,
    listEmployeeDocuments,
    listAllEmployeeDocuments,
    setDocumentClassification,
    deleteEmployeeDocument,
    EmployeeDocumentError,
} from "../services/employeeDocument.service";

function isValidDocumentType(value: unknown): value is EmployeeDocumentType {
    return typeof value === "string" && value in EmployeeDocumentType;
}

export const uploadMyDocument = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded." });
        }
        const documentType = isValidDocumentType(req.body.documentType) ? req.body.documentType : EmployeeDocumentType.OTHER;
        const record = await uploadEmployeeDocument({
            employeeId: req.employee.EMPNO,
            documentType,
            file: req.file,
            uploadedBy: req.user?.email,
            reason: typeof req.body.reason === "string" ? req.body.reason : undefined,
        });
        return res.status(201).json({ success: true, data: record });
    } catch (error: any) {
        if (error instanceof EmployeeDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Upload employee document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listMyDocuments = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const docs = await listEmployeeDocuments(req.employee.EMPNO);
    return res.status(200).json({ success: true, data: docs });
};

// HR only: view or upload on behalf of any employee (spec 5.12 -
// personal ID/statutory documents, not manager-visible like leave/attendance).
export const listDocumentsForEmployee = async (req: HrmsRequest, res: Response) => {
    const { empNo } = req.params;
    const docs = await listEmployeeDocuments(empNo as string);
    return res.status(200).json({ success: true, data: docs });
};

export const uploadDocumentForEmployee = async (req: HrmsRequest, res: Response) => {
    try {
        const { empNo } = req.params;
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded." });
        }
        const documentType = isValidDocumentType(req.body.documentType) ? req.body.documentType : EmployeeDocumentType.OTHER;
        const record = await uploadEmployeeDocument({
            employeeId: empNo as string,
            documentType,
            file: req.file,
            uploadedBy: req.user?.email,
            reason: typeof req.body.reason === "string" ? req.body.reason : undefined,
        });
        return res.status(201).json({ success: true, data: record });
    } catch (error: any) {
        if (error instanceof EmployeeDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Upload employee document (HR) error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// F6: the employee tags their own copy Company vs Personal.
export const classifyMyDocument = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { classification } = req.body as { classification?: string };
        if (!classification || !(classification in DocumentClassification)) {
            return res.status(400).json({ success: false, message: "classification must be COMPANY or PERSONAL." });
        }
        const updated = await setDocumentClassification(req.params.id as string, req.employee.EMPNO, classification as DocumentClassification);
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        if (error instanceof EmployeeDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Classify document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// Delete is allowed for the document's own owner or HR - the target
// EMPNO isn't in the URL (only the document id is), so ownership is checked
// against the document's own employeeId once it's loaded, not via the usual
// requireEmployeeOwnership route-param middleware.
export const deleteDocument = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const doc = await prisma.employeeDocument.findUnique({ where: { id: id as string } });
        if (!doc) {
            return res.status(404).json({ success: false, message: "Document not found." });
        }
        const own = doc.employeeId === req.user?.employee_id;
        const allowed = own || (await areaLevelFor(req, "documents")) === "edit" || (!(await takenAway(req, "documents")) && canAccessEmployeeResource(req, doc.employeeId));
        if (!allowed) {
            return res.status(403).json({ success: false, message: "You do not have permission to access this resource" });
        }
        await deleteEmployeeDocument(id as string, req.user?.email);
        return res.status(200).json({ success: true });
    } catch (error: any) {
        if (error instanceof EmployeeDocumentError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Delete employee document error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// HR only: org-wide document list (browse view, not one EMPNO at a time).
export const listAllDocuments = async (_req: HrmsRequest, res: Response) => {
    const docs = await listAllEmployeeDocuments();
    return res.status(200).json({ success: true, data: docs });
};
