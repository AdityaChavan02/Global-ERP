import prisma from "../prisma/client";
import { currentActor } from "../utils/requestActor";

export class AuditService {
    /**
     * Logs an action into the AuditLog table.
     * @param params Details of the action to log.
     */
    static async logAction(params: {
        userId?: number;
        action: string;
        moduleName: string;
        recordId?: string;
        previousValue?: any;
        newValue?: any;
        ipAddress?: string;
        userAgent?: string;
        /** F0.5: the employee this row concerns - drives audit-log
         * visibility (see rls.audit_visible). Omit for rows not linked to
         * one specific employee. */
        targetEmpno?: string;
        entityType?: string;
        entityId?: string;
        fieldName?: string;
    }) {
        try {
            let employeeName = "System";
            let department = "N/A";
            let designation = "N/A";

            if (params.userId) {
                // Fetch user and related employee details
                const user = await prisma.user.findUnique({
                    where: { id: params.userId },
                    include: { department: true }
                });

                if (user && user.employee_id) {
                    const employee = await prisma.employee.findUnique({
                        where: { EMPNO: user.employee_id },
                    });

                    if (employee) {
                        employeeName = employee.name || employeeName;
                        department = employee.department || department;
                        designation = employee.designation || designation;
                    } else {
                        employeeName = user.username || user.email || employeeName;
                        department = user.department?.name || department;
                        designation = "Admin User";
                    }
                } else if (user) {
                    employeeName = user.username || user.email || employeeName;
                    department = user.department?.name || department;
                    designation = "Admin User";
                }
            }

            // The shared Director login: record the person who signed in, not the shared account.
            const actor = currentActor();
            if (actor && params.userId) employeeName = `${actor} (Director)`;

            await prisma.auditLog.create({
                data: {
                    userId: params.userId,
                    employeeName,
                    department,
                    designation,
                    action: params.action,
                    moduleName: params.moduleName,
                    recordId: params.recordId,
                    previousValue: params.previousValue ? JSON.parse(JSON.stringify(params.previousValue)) : null,
                    newValue: params.newValue ? JSON.parse(JSON.stringify(params.newValue)) : null,
                    ipAddress: params.ipAddress,
                    userAgent: params.userAgent,
                    targetEmpno: params.targetEmpno,
                    entityType: params.entityType,
                    entityId: params.entityId,
                    fieldName: params.fieldName,
                },
            });
        } catch (error) {
            console.error("Failed to log audit action:", error);
            // We do not throw the error to prevent breaking the main flow
        }
    }
}
