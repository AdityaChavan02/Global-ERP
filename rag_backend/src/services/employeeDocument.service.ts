import { EmployeeDocumentType, DocumentClassification } from "@prisma/client";
import prisma from "../prisma/client";
import { uploadToStorage, deleteFromStorage } from "../config/supabase-storage";
import { AuditService } from "./audit.service";

export class EmployeeDocumentError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "EmployeeDocumentError";
    }
}

export async function uploadEmployeeDocument(params: {
    employeeId: string;
    documentType: EmployeeDocumentType;
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number };
    uploadedBy?: string;
    reason?: string;
}) {
    const employee = await prisma.employee.findUnique({ where: { EMPNO: params.employeeId } });
    if (!employee) {
        throw new EmployeeDocumentError("Employee not found.");
    }

    const uploaded = await uploadToStorage(
        params.file.buffer,
        params.file.originalname,
        params.file.mimetype,
        `hrms/employee-documents/${params.employeeId}`
    );

    const record = await prisma.employeeDocument.create({
        data: {
            employeeId: params.employeeId,
            documentType: params.documentType,
            filename: uploaded.filename,
            storagePath: uploaded.storagePath,
            downloadURL: uploaded.downloadURL,
            size: uploaded.size,
            mimeType: params.file.mimetype,
            uploadedBy: params.uploadedBy,
            reason: params.reason?.trim() || null,
        },
    });

    await AuditService.logAction({
        action: "Uploaded Employee Document",
        moduleName: "HRMS.Documents",
        recordId: record.id,
        targetEmpno: params.employeeId,
        entityType: "EmployeeDocument",
        entityId: record.id,
        newValue: { employeeId: params.employeeId, documentType: params.documentType, filename: uploaded.filename },
    });

    return record;
}

export async function listEmployeeDocuments(employeeId: string) {
    return prisma.employeeDocument.findMany({ where: { employeeId }, orderBy: { createdAt: "desc" } });
}

/** Org-wide document list for HR/Admin (spec 5.12): every document across
 * every employee, newest first, with the owning employee's name attached
 * so HR can browse without looking up one EMPNO at a time. */
export async function listAllEmployeeDocuments() {
    return prisma.employeeDocument.findMany({
        orderBy: { createdAt: "desc" },
        include: { employee: { select: { name: true, department: true } } },
    });
}

/** F6: the employee's own Company/Personal tag - their call, even on a
 * document HR assigned to them, ownership-checked against employeeId. */
export async function setDocumentClassification(documentId: string, employeeId: string, classification: DocumentClassification) {
    const doc = await prisma.employeeDocument.findUnique({ where: { id: documentId } });
    if (!doc || doc.employeeId !== employeeId) {
        throw new EmployeeDocumentError("Document not found.");
    }
    return prisma.employeeDocument.update({ where: { id: documentId }, data: { classification } });
}

export async function deleteEmployeeDocument(documentId: string, actor?: string) {
    const doc = await prisma.employeeDocument.findUnique({ where: { id: documentId } });
    if (!doc) {
        throw new EmployeeDocumentError("Document not found.");
    }

    await deleteFromStorage(doc.storagePath);
    await prisma.employeeDocument.delete({ where: { id: documentId } });

    await AuditService.logAction({
        action: "Deleted Employee Document",
        moduleName: "HRMS.Documents",
        recordId: documentId,
        targetEmpno: doc.employeeId,
        entityType: "EmployeeDocument",
        entityId: documentId,
        previousValue: { employeeId: doc.employeeId, documentType: doc.documentType, filename: doc.filename },
        newValue: { deletedBy: actor },
    });

    return doc;
}
