import prisma from "../prisma/client";
import { currentActor } from "../utils/requestActor";

const SECRET_KEY = /aadh?aar|^pan$|pan_?(no|num|number)|account_?(no|num)|bank_?ac|passport|^uan|uan_?(no|num)|password|token|secret|otp|recovery|codeHash/i;

/** Shows only the last four characters of a sensitive value, however deep it sits. */
export function masked(value: unknown, name = ""): unknown {
    if (value === null || value === undefined) return value;
    if (Array.isArray(value)) return value.map((v) => masked(v, name));
    if (typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, masked(v, k)]));
    if (!SECRET_KEY.test(name)) return value;
    const s = String(value);
    return /password|token|secret|otp|recovery|codeHash/i.test(name) || s.length < 6 ? "••••" : `••••${s.slice(-4)}`;
}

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
                    // Identity, bank and secret values are masked: the trail says what changed, not the number itself.
                    previousValue: (params.previousValue ? masked(JSON.parse(JSON.stringify(params.previousValue)), params.fieldName ?? "") : null) as never,
                    newValue: (params.newValue ? masked(JSON.parse(JSON.stringify(params.newValue)), params.fieldName ?? "") : null) as never,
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
