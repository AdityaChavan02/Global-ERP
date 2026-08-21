import crypto from "crypto";
import prisma from "../prisma/client";
import { uploadToStorage } from "../config/supabase-storage";
import { AuditService } from "./audit.service";

export class PolicyDocumentError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PolicyDocumentError";
    }
}

/**
 * Uploads a new version of a policy document. Deliberately never updates an
 * existing row in place: each upload is its own immutable row (version =
 * previous highest version for this title + 1), so an old acknowledgment
 * always points at an exact, unchangeable snapshot of what was read, and
 * replacing a policy doesn't silently rewrite history. The previous active
 * version for the same title is marked inactive (still queryable for audit,
 * just no longer shown as "the current policy" to employees).
 */
export async function uploadPolicyDocument(params: {
    title: string;
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number };
    uploadedBy?: string;
}) {
    if (!params.title.trim()) {
        throw new PolicyDocumentError("Title is required.");
    }
    const contentHash = crypto.createHash("sha256").update(params.file.buffer).digest("hex");

    const previous = await prisma.policyDocument.findFirst({
        where: { title: params.title.trim(), isActive: true },
        orderBy: { version: "desc" },
    });

    const uploaded = await uploadToStorage(
        params.file.buffer,
        params.file.originalname,
        params.file.mimetype,
        `hrms/policy-documents/${params.title.trim().replace(/[^a-zA-Z0-9]+/g, "-")}`
    );

    const result = await prisma.$transaction(async (tx) => {
        if (previous) {
            await tx.policyDocument.update({ where: { id: previous.id }, data: { isActive: false } });
        }
        return tx.policyDocument.create({
            data: {
                title: params.title.trim(),
                version: (previous?.version ?? 0) + 1,
                filename: uploaded.filename,
                storagePath: uploaded.storagePath,
                downloadURL: uploaded.downloadURL,
                contentHash,
                uploadedBy: params.uploadedBy,
            },
        });
    });

    await AuditService.logAction({
        action: "Uploaded Policy Document",
        moduleName: "HRMS.CompanyPolicies",
        recordId: result.id,
        newValue: { title: result.title, version: result.version, contentHash: result.contentHash },
    });

    return result;
}

/** Every currently-active policy document, newest title first. */
export async function listActivePolicyDocuments() {
    return prisma.policyDocument.findMany({ where: { isActive: true }, orderBy: { title: "asc" } });
}

/**
 * Records digital acceptance. Create-only: the unique (policyDocumentId,
 * employeeId) constraint means this can never be edited, only created once
 * per employee per document version, and contentHashAtAcceptance is
 * snapshotted from the document at this exact moment, tying the acceptance
 * to the precise content the employee read.
 */
export async function acknowledgePolicyDocument(params: {
    policyDocumentId: string;
    employeeId: string;
    ipAddress?: string;
    userAgent?: string;
}) {
    const doc = await prisma.policyDocument.findUnique({ where: { id: params.policyDocumentId } });
    if (!doc) {
        throw new PolicyDocumentError("Policy document not found.");
    }
    const existing = await prisma.policyAcknowledgment.findUnique({
        where: { policyDocumentId_employeeId: { policyDocumentId: params.policyDocumentId, employeeId: params.employeeId } },
    });
    if (existing) {
        throw new PolicyDocumentError("This document has already been acknowledged.");
    }

    const ack = await prisma.policyAcknowledgment.create({
        data: {
            policyDocumentId: params.policyDocumentId,
            employeeId: params.employeeId,
            contentHashAtAcceptance: doc.contentHash,
            ipAddress: params.ipAddress,
            userAgent: params.userAgent,
        },
    });

    await AuditService.logAction({
        action: "Acknowledged Policy Document",
        moduleName: "HRMS.CompanyPolicies",
        recordId: ack.id,
        newValue: { policyDocumentId: doc.id, title: doc.title, version: doc.version, employeeId: params.employeeId, contentHash: doc.contentHash },
    });

    return ack;
}

/** For each active policy, whether the given employee has acknowledged it. */
export async function getMyAcknowledgmentStatus(employeeId: string) {
    const [docs, acks] = await Promise.all([
        listActivePolicyDocuments(),
        prisma.policyAcknowledgment.findMany({ where: { employeeId } }),
    ]);
    const ackByDocId = new Map(acks.map((a) => [a.policyDocumentId, a]));
    return docs.map((doc) => ({
        ...doc,
        acknowledged: ackByDocId.has(doc.id),
        acknowledgedAt: ackByDocId.get(doc.id)?.acknowledgedAt ?? null,
    }));
}

/**
 * Full audit trail for HR/Admin: every acknowledgment ever recorded, across
 * every employee and every document version, kept in its own separate
 * section from the ordinary document list.
 */
export async function listAcknowledgmentAudit() {
    return prisma.policyAcknowledgment.findMany({
        orderBy: { acknowledgedAt: "desc" },
        include: {
            employee: { select: { name: true, department: true } },
            policyDocument: { select: { title: true, version: true, contentHash: true } },
        },
    });
}
