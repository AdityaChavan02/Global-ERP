import { EmployeeDocumentType } from "@prisma/client";
import prisma from "../prisma/client";
import { uploadToStorage, deleteFromStorage } from "../config/supabase-storage";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";

export class HrDocumentError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "HrDocumentError";
    }
}

/**
 * F6: HR uploads one file and assigns it to a person, a list of people, or
 * everyone. One HrDocument row is the "master" - the thing HR's card view
 * lists and can delete - and it fans out one EmployeeDocument copy per
 * target so each employee's own My Documents stays a simple query by their
 * own employeeId (no special-casing broadcasts at read time). Copies share
 * the same storagePath/downloadURL - the file itself is uploaded once.
 */
export async function createHrDocument(params: {
    documentType: EmployeeDocumentType;
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number };
    assignedToAll: boolean;
    assignedTo: string[];
    uploadedBy?: string;
}) {
    if (!params.assignedToAll && params.assignedTo.length === 0) {
        throw new HrDocumentError("Select at least one employee, or assign it to everyone.");
    }

    const targets = params.assignedToAll
        ? (await prisma.employee.findMany({ where: { status: "ACTIVE" }, select: { EMPNO: true } })).map((e) => e.EMPNO)
        : Array.from(new Set(params.assignedTo));

    const uploaded = await uploadToStorage(params.file.buffer, params.file.originalname, params.file.mimetype, "hrms/hr-documents");

    const hrDocument = await prisma.$transaction(async (tx) => {
        const doc = await tx.hrDocument.create({
            data: {
                filename: uploaded.filename,
                storagePath: uploaded.storagePath,
                downloadURL: uploaded.downloadURL,
                size: uploaded.size,
                mimeType: params.file.mimetype,
                documentType: params.documentType,
                assignedToAll: params.assignedToAll,
                assignedTo: params.assignedToAll ? [] : targets,
                uploadedBy: params.uploadedBy,
            },
        });
        if (targets.length > 0) {
            await tx.employeeDocument.createMany({
                data: targets.map((empno) => ({
                    employeeId: empno,
                    documentType: params.documentType,
                    filename: uploaded.filename,
                    storagePath: uploaded.storagePath,
                    downloadURL: uploaded.downloadURL,
                    size: uploaded.size,
                    mimeType: params.file.mimetype,
                    uploadedBy: params.uploadedBy,
                    sourceHrDocumentId: doc.id,
                })),
            });
        }
        return doc;
    });

    await AuditService.logAction({
        action: "Uploaded HR Document",
        moduleName: "HRMS.Documents",
        recordId: hrDocument.id,
        newValue: { filename: uploaded.filename, assignedToAll: params.assignedToAll, assignedCount: targets.length },
    });

    await Promise.all(
        targets.map((empno) =>
            NotificationService.send({
                recipientEmployeeId: empno,
                type: "hr_document_assigned",
                title: "A new document was shared with you",
                body: uploaded.filename,
                relatedEntityType: "HrDocument",
                relatedEntityId: hrDocument.id,
                severity: "info",
                requiresAction: false,
                dedupeKey: `hr-document-assigned:${hrDocument.id}:${empno}`,
            })
        )
    );

    return hrDocument;
}

/** HR's card view: every file HR has uploaded, newest first. */
export async function listHrDocuments() {
    return prisma.hrDocument.findMany({ orderBy: { createdAt: "desc" } });
}

export async function getHrDocumentDetail(id: string) {
    const doc = await prisma.hrDocument.findUnique({ where: { id } });
    if (!doc) return null;
    if (doc.assignedToAll) {
        const count = await prisma.employee.count({ where: { status: "ACTIVE" } });
        return { ...doc, assignedEmployees: null, assignedCount: count };
    }
    const employees = await prisma.employee.findMany({
        where: { EMPNO: { in: doc.assignedTo } },
        select: { EMPNO: true, name: true },
    });
    return { ...doc, assignedEmployees: employees, assignedCount: employees.length };
}

/** Deletes the master and every fanned-out copy - a full retraction, not a
 * "stop assigning to new people" soft revoke. */
export async function deleteHrDocument(id: string, actor?: string) {
    const doc = await prisma.hrDocument.findUnique({ where: { id } });
    if (!doc) {
        throw new HrDocumentError("Document not found.");
    }
    await prisma.employeeDocument.deleteMany({ where: { sourceHrDocumentId: id } });
    await prisma.hrDocument.delete({ where: { id } });
    await deleteFromStorage(doc.storagePath);

    await AuditService.logAction({
        action: "Deleted HR Document",
        moduleName: "HRMS.Documents",
        recordId: id,
        previousValue: { filename: doc.filename, assignedToAll: doc.assignedToAll, assignedTo: doc.assignedTo },
        newValue: { deletedBy: actor },
    });

    return doc;
}
