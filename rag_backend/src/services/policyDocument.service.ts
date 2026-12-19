import crypto from "crypto";
import prisma from "../prisma/client";
import { uploadToStorage } from "../config/supabase-storage";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";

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
    effectiveDate?: string | Date | null;
    uploadedBy?: string;
}) {
    if (!params.title.trim()) {
        throw new PolicyDocumentError("Please add title.");
    }

    let effectiveDate: Date | null = null;
    if (params.effectiveDate) {
        const parsed = new Date(params.effectiveDate);
        if (Number.isNaN(parsed.getTime())) {
            throw new PolicyDocumentError("Effective date is not a valid date.");
        }
        effectiveDate = parsed;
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
                effectiveDate,
                uploadedBy: params.uploadedBy,
            },
        });
    });

    await AuditService.logAction({
        action: "Uploaded Policy Document",
        moduleName: "HRMS.CompanyPolicies",
        recordId: result.id,
        newValue: { title: result.title, version: result.version, contentHash: result.contentHash, effectiveDate },
    });

    // Every active employee must read and sign it - notify them so an
    // unsigned policy is a standing to-do, not something they have to go
    // looking for. New joiners after this point pick it up from the
    // always-computed my-status list instead.
    const employees = await prisma.employee.findMany({ where: { status: "ACTIVE" }, select: { EMPNO: true } });
    await Promise.all(
        employees.map((e) =>
            NotificationService.send({
                recipientEmployeeId: e.EMPNO,
                type: "policy_published",
                title: `New company policy to sign: ${result.title}`,
                body: `Version ${result.version}. Please read and acknowledge it.`,
                relatedEntityType: "PolicyDocument",
                relatedEntityId: result.id,
                severity: "info",
                requiresAction: true,
                dedupeKey: `policy-published:${result.id}:${e.EMPNO}`,
            })
        )
    );

    return result;
}

/** Every currently-active policy document, newest title first. */
export async function listActivePolicyDocuments() {
    return prisma.policyDocument.findMany({ where: { isActive: true }, orderBy: { title: "asc" } });
}

/**
 * HR manage view: every policy document, active and retired, newest first,
 * each carrying how many currently-active employees have signed it against
 * how many are required to (every active employee) - drives the "signed X
 * of Y" figure and the remind action.
 */
export async function listAllPolicyDocuments() {
    const [docs, totalRequired, signedCounts] = await Promise.all([
        prisma.policyDocument.findMany({ orderBy: [{ title: "asc" }, { version: "desc" }] }),
        prisma.employee.count({ where: { status: "ACTIVE" } }),
        prisma.policyAcknowledgment.groupBy({
            by: ["policyDocumentId"],
            _count: { _all: true },
            where: { employee: { status: "ACTIVE" } },
        }),
    ]);
    const signedByDoc = new Map(signedCounts.map((s) => [s.policyDocumentId, s._count._all]));
    return docs.map((doc) => ({
        ...doc,
        signedCount: signedByDoc.get(doc.id) ?? 0,
        totalRequired,
    }));
}

/**
 * Retire (or reactivate) a policy without publishing a new version. A
 * retired policy stays in the audit trail and keeps every acknowledgment,
 * it just drops out of the "must sign" list shown to employees.
 */
export async function setPolicyDocumentActive(params: { id: string; isActive: boolean; actor?: string }) {
    const doc = await prisma.policyDocument.findUnique({ where: { id: params.id } });
    if (!doc) {
        throw new PolicyDocumentError("We couldn't find policy document. It may have been moved or removed.");
    }
    const updated = await prisma.policyDocument.update({ where: { id: params.id }, data: { isActive: params.isActive } });

    await AuditService.logAction({
        action: params.isActive ? "Reactivated Policy Document" : "Retired Policy Document",
        moduleName: "HRMS.CompanyPolicies",
        recordId: updated.id,
        previousValue: { isActive: doc.isActive },
        newValue: { isActive: updated.isActive },
    });

    return updated;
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
    signatureName: string;
    ipAddress?: string;
    userAgent?: string;
}) {
    if (!params.signatureName?.trim()) {
        throw new PolicyDocumentError("Type your full name to sign.");
    }
    const doc = await prisma.policyDocument.findUnique({ where: { id: params.policyDocumentId } });
    if (!doc) {
        throw new PolicyDocumentError("We couldn't find policy document. It may have been moved or removed.");
    }
    if (!doc.isActive) {
        throw new PolicyDocumentError("This policy is no longer active.");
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
            signatureName: params.signatureName.trim(),
            ipAddress: params.ipAddress,
            userAgent: params.userAgent,
        },
    });

    await AuditService.logAction({
        action: "Acknowledged Policy Document",
        moduleName: "HRMS.CompanyPolicies",
        recordId: ack.id,
        targetEmpno: params.employeeId,
        entityType: "PolicyAcknowledgment",
        entityId: ack.id,
        newValue: { policyDocumentId: doc.id, title: doc.title, version: doc.version, employeeId: params.employeeId, contentHash: doc.contentHash, signatureName: params.signatureName.trim() },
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
 * Nudge every currently-active employee who has not yet signed this policy.
 * At most one reminder per employee per document per calendar day (the
 * notification dedupeKey is day-bucketed) so repeat clicks the same day
 * don't spam anyone; HR can send a fresh one the next day.
 */
export async function remindPolicyDocument(params: { policyDocumentId: string; actor?: string }) {
    const doc = await prisma.policyDocument.findUnique({ where: { id: params.policyDocumentId } });
    if (!doc) {
        throw new PolicyDocumentError("We couldn't find policy document. It may have been moved or removed.");
    }
    if (!doc.isActive) {
        throw new PolicyDocumentError("This policy is retired - no one is needed to sign it.");
    }

    const [activeEmployees, acks] = await Promise.all([
        prisma.employee.findMany({ where: { status: "ACTIVE" }, select: { EMPNO: true } }),
        prisma.policyAcknowledgment.findMany({ where: { policyDocumentId: doc.id }, select: { employeeId: true } }),
    ]);
    const signed = new Set(acks.map((a) => a.employeeId));
    const unsigned = activeEmployees.filter((e) => !signed.has(e.EMPNO));

    const dayKey = new Date().toISOString().slice(0, 10);
    const sent = await Promise.all(
        unsigned.map((e) =>
            NotificationService.send({
                recipientEmployeeId: e.EMPNO,
                type: "policy_reminder",
                title: `Reminder: sign "${doc.title}"`,
                body: `Version ${doc.version} is still awaiting your signature. Please read and acknowledge it.`,
                relatedEntityType: "PolicyDocument",
                relatedEntityId: doc.id,
                severity: "warning",
                requiresAction: true,
                dedupeKey: `policy-reminder:${doc.id}:${e.EMPNO}:${dayKey}`,
            })
        )
    );

    await AuditService.logAction({
        action: "Sent Policy Sign Reminder",
        moduleName: "HRMS.CompanyPolicies",
        recordId: doc.id,
        newValue: { title: doc.title, version: doc.version, unsignedCount: unsigned.length, remindedNow: sent.filter(Boolean).length },
    });

    return { unsignedCount: unsigned.length, remindedNow: sent.filter(Boolean).length };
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
