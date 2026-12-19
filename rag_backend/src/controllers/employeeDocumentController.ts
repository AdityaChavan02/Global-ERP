import { REQUIRED_DOCUMENTS, DOC_LABEL } from "../services/managementInsights.service";
import { Response } from "express";
import { NotificationService } from "../services/notification.service";
import { AuditService } from "../services/audit.service";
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
            return res.status(404).json({ success: false, message: "We couldn't find document. It may have been moved or removed." });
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

/** GET /api/documents/pending - who still owes which required document, and joining forms waiting to be checked. Names only, no file contents. */
export const pendingDocuments = async (_req: HrmsRequest, res: Response) => {
    const staff = await prisma.employee.findMany({
        where: { deletedAt: null, status: { not: "EXITED" }, employmentType: { not: "CONTRACTOR_LABOR" } },
        select: { EMPNO: true, name: true, department: true }, orderBy: { name: "asc" },
    });
    const docs = await prisma.employeeDocument.findMany({ where: { employeeId: { in: staff.map((s) => s.EMPNO) } }, select: { employeeId: true, documentType: true, verification: true } });
    // A rejected file does not count as on record.
    const have = new Set(docs.filter((d) => d.verification !== "REJECTED").map((d) => `${d.employeeId}:${d.documentType}`));
    const required = new Set<string>(REQUIRED_DOCUMENTS);
    const toCheck = staff
        .map((s) => ({ empNo: s.EMPNO, name: s.name.trim(), count: docs.filter((d) => d.employeeId === s.EMPNO && required.has(d.documentType) && !d.verification).length }))
        .filter((s) => s.count);
    const people = staff
        .map((s) => ({ empNo: s.EMPNO, name: s.name.trim(), department: s.department, missing: REQUIRED_DOCUMENTS.filter((k) => !have.has(`${s.EMPNO}:${k}`)).map((k) => DOC_LABEL[k]) }))
        .filter((s) => s.missing.length);
    const joining = (await prisma.onboardingSubmission.findMany({ where: { status: "Pending" }, orderBy: { submittedAt: "asc" }, select: { id: true, name: true, department: true, submittedAt: true } }))
        .map((o) => ({ id: o.id, name: o.name, department: o.department, since: o.submittedAt }));
    return res.json({ success: true, required: REQUIRED_DOCUMENTS.map((k) => DOC_LABEL[k]), total: staff.length, people, joining, toCheck });
};

/** PATCH /api/documents/:id/verify  { result: "VERIFIED" | "REJECTED" | "", note? } - someone else checks the file; never one's own. */
export const verifyDocument = async (req: HrmsRequest, res: Response) => {
    const doc = await prisma.employeeDocument.findUnique({ where: { id: String(req.params.id) } });
    if (!doc) return res.status(404).json({ success: false, message: "We couldn't find document. It may have been moved or removed." });
    const me = req.employee?.EMPNO ?? "";
    if (doc.employeeId === me) return res.status(403).json({ success: false, message: "Someone else has to check your own document." });
    const result = ["VERIFIED", "REJECTED"].includes(String(req.body?.result)) ? String(req.body.result) : null;
    const note = String(req.body?.note ?? "").trim().slice(0, 300) || null;
    if (result === "REJECTED" && !note) return res.status(400).json({ success: false, message: "Say why it is rejected." });
    const row = await prisma.employeeDocument.update({
        where: { id: doc.id },
        data: { verification: result, verifyNote: result ? note : null, verifiedBy: result ? me : null, verifiedAt: result ? new Date() : null },
    });
    await AuditService.logAction({ userId: req.user?.id, action: result ? `Document ${result.toLowerCase()}` : "Document check cleared", moduleName: "Documents", recordId: doc.id, newValue: { employeeId: doc.employeeId, note } });
    if (result === "REJECTED") {
        await NotificationService.send({ recipientEmployeeId: doc.employeeId, type: "document_rejected", title: "A document needs to be uploaded again", body: `${doc.filename}: ${note}`, relatedEntityType: "EmployeeDocument", relatedEntityId: doc.id, dedupeKey: `docrej:${doc.id}:${row.verifiedAt?.getTime()}` }).catch(() => undefined);
    }
    return res.json({ success: true, data: row });
};
