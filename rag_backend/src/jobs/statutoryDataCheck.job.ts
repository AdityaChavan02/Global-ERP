import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { PolicyConfigService } from "../services/policyConfig.service";
import { NotificationService } from "../services/notification.service";

/**
 * HRMS spec 5.6: "Flag employees missing statutory data past a configurable
 * grace period from DOJ ... via the Notification Engine to HR." Runs daily
 * as part of the Phase 1 scheduler; grace period and everything else stays
 * policy_config-driven, never hardcoded.
 */
export function registerStatutoryDataCheckJob() {
    registerDailyJob({
        name: "missing-statutory-data-check",
        run: async () => {
            const graceDays = await PolicyConfigService.get<number>("statutory.missing_data_grace_period_days");
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - graceDays);

            const candidates = await prisma.employee.findMany({
                where: {
                    status: "ACTIVE",
                    dateOfJoining: { not: null, lte: cutoff },
                    candidateId: { not: null },
                },
                select: { EMPNO: true, name: true, candidateId: true, dateOfJoining: true },
            });
            if (candidates.length === 0) return;

            const hrUsers = await prisma.user.findMany({
                where: { role: Role.HR, department_id: "dept-hr", employee_id: { not: undefined } },
                select: { employee_id: true },
            });
            const hrEmpnos = Array.from(new Set(hrUsers.map((u) => u.employee_id))).filter(Boolean) as string[];
            if (hrEmpnos.length === 0) return;

            const dayKey = new Date().toISOString().slice(0, 10);

            for (const emp of candidates) {
                const candidateId = emp.candidateId as string;
                const [epf, nomination] = await Promise.all([
                    prisma.ePFSubmission.findFirst({ where: { candidateId, status: "Approved" } }),
                    prisma.nominationSubmission.findFirst({ where: { candidateId, status: "Approved" } }),
                ]);

                const missing: string[] = [];
                if (!epf) missing.push("EPF");
                if (!nomination) missing.push("Nomination");
                if (missing.length === 0) continue;

                for (const hrEmpno of hrEmpnos) {
                    // One HR-facing employee record may not physically exist
                    // for every HR login (Notification has a hard FK to
                    // Employee) - send() is idempotent per (recipient,
                    // dedupeKey), so a missing FK target just fails that one
                    // send without blocking the rest.
                    try {
                        await NotificationService.send({
                            recipientEmployeeId: hrEmpno,
                            type: "statutory_data_missing",
                            title: `Statutory data incomplete: ${emp.name}`,
                            body: `${emp.name} (${emp.EMPNO}) joined ${emp.dateOfJoining?.toISOString().slice(0, 10)} and is still missing: ${missing.join(", ")}.`,
                            relatedEntityType: "Employee",
                            relatedEntityId: emp.EMPNO,
                            severity: "warning",
                            requiresAction: true,
                            dedupeKey: `statutory-missing:${dayKey}:${emp.EMPNO}`,
                        });
                    } catch (err) {
                        console.error(`[statutoryDataCheck] Failed to notify ${hrEmpno} about ${emp.EMPNO}:`, err);
                    }
                }
            }
        },
    });
}
