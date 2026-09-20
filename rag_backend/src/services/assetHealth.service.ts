import { AssetHealthStatus } from "@prisma/client";
import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";

export class AssetHealthError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AssetHealthError";
    }
}

/** The employee's own assigned IT assets (My IT Assets self-service view). */
export async function listMyAssets(employeeId: string) {
    const assignment = await prisma.assetAssignment.findUnique({
        where: { employeeId },
        include: { itAssets: true },
    });
    return assignment?.itAssets ?? [];
}

/**
 * F8: the asset's holder raises a health query on their own asset - HR
 * doesn't set this. A non-WORKING_FINE status requires a reason (the
 * doc: "the employee must add a reason + description"); the free-text
 * description goes in healthNote.
 */
export async function reportAssetHealth(params: {
    assetDetailId: string;
    employeeId: string;
    healthStatus: AssetHealthStatus;
    healthReason?: string;
    healthNote?: string;
}) {
    const asset = await prisma.iTAssetDetail.findUnique({
        where: { id: params.assetDetailId },
        include: { assetAssignment: true },
    });
    if (!asset) {
        throw new AssetHealthError("Asset not found.");
    }
    if (asset.assetAssignment.employeeId !== params.employeeId) {
        throw new AssetHealthError("This asset is not assigned to you.");
    }
    if (params.healthStatus !== AssetHealthStatus.WORKING_FINE && !params.healthReason?.trim()) {
        throw new AssetHealthError("A reason is required when reporting anything other than Working Fine.");
    }

    const updated = await prisma.iTAssetDetail.update({
        where: { id: params.assetDetailId },
        data: {
            healthStatus: params.healthStatus,
            healthReason: params.healthReason?.trim() || null,
            healthNote: params.healthNote?.trim() || null,
        },
    });

    await AuditService.logAction({
        action: "Reported Asset Health",
        moduleName: "HRMS.Assets",
        recordId: asset.id,
        targetEmpno: params.employeeId,
        previousValue: { healthStatus: asset.healthStatus },
        newValue: { healthStatus: params.healthStatus, healthReason: params.healthReason },
    });

    if (params.healthStatus !== AssetHealthStatus.WORKING_FINE) {
        const adminUsers = await prisma.user.findMany({ where: { department_id: "dept-admin" }, select: { employee_id: true } });
        const recipients = Array.from(new Set(adminUsers.map((u) => u.employee_id))).filter(Boolean) as string[];
        await Promise.all(
            recipients.map((recipientEmployeeId) =>
                NotificationService.send({
                    recipientEmployeeId,
                    type: "asset_health_reported",
                    title: `Asset issue reported: ${asset.assetName}`,
                    body: `${params.healthStatus.replace(/_/g, " ")} - ${params.healthReason}`,
                    relatedEntityType: "ITAssetDetail",
                    relatedEntityId: asset.id,
                    severity: "warning",
                    requiresAction: true,
                    dedupeKey: `asset-health-reported:${asset.id}:${Date.now()}`,
                })
            )
        );
    }

    return updated;
}

export async function setAssetPhoto(assetDetailId: string, field: "photoUrl" | "serialPlateUrl", storagePath: string) {
    return prisma.iTAssetDetail.update({ where: { id: assetDetailId }, data: { [field]: storagePath } });
}

/** HR asset register (F8 spec): every issued asset - to whom, when, status. */
export async function getAssetRegister() {
    return prisma.iTAssetDetail.findMany({
        include: {
            assetAssignment: {
                select: { employeeId: true, employeeName: true, status: true, employee: { select: { department: true } } },
            },
        },
        orderBy: { dateAssigned: "desc" },
    });
}

export async function getAssetDetail(id: string) {
    return prisma.iTAssetDetail.findUnique({
        where: { id },
        include: {
            assetAssignment: {
                include: { employee: { select: { name: true, department: true, designation: true, dateOfJoining: true, reportingManagerId: true, presentMobile: true } } },
            },
        },
    });
}
