import { CompOffCreditStatus } from "@prisma/client";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { PolicyConfigService } from "../services/policyConfig.service";
import { NotificationService } from "../services/notification.service";

/**
 * HRMS spec 5.7.4: comp-off credit expires exactly 3 months from grant.
 * "A scheduled job must lapse expired, unused comp-off credits and notify
 * the employee at T-7 days before expiry." No encashment path exists
 * anywhere in this codebase for comp-off - that's a structural guarantee,
 * not just a UI restriction (spec's explicit requirement).
 */
export function registerCompOffExpiryJob() {
    registerDailyJob({
        name: "comp-off-expiry",
        run: async () => {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            // 1) Lapse anything already past its expiry date.
            const expired = await prisma.compOffCredit.findMany({
                where: { status: CompOffCreditStatus.CREDITED, expiryDate: { lt: today } },
                select: { id: true, employeeId: true, earnedDate: true },
            });
            for (const credit of expired) {
                await prisma.compOffCredit.update({ where: { id: credit.id }, data: { status: CompOffCreditStatus.EXPIRED } });
                await NotificationService.send({
                    recipientEmployeeId: credit.employeeId,
                    type: "comp_off_expired",
                    title: "A comp-off day has expired",
                    body: `Your comp-off earned on ${credit.earnedDate.toISOString().slice(0, 10)} was not used within its 3-month validity window and has lapsed. Comp-off is never encashed.`,
                    relatedEntityType: "CompOffCredit",
                    relatedEntityId: credit.id,
                    severity: "warning",
                    requiresAction: false,
                    dedupeKey: `comp-off-expired:${credit.id}`,
                });
            }

            // 2) Warn about credits expiring within the configured lead window.
            const leadDays = await PolicyConfigService.get<number[]>("notification.comp_off_expiry.lead_days");
            const maxLead = Math.max(...leadDays);
            const warnCutoff = new Date(today);
            warnCutoff.setDate(warnCutoff.getDate() + maxLead);

            const expiringSoon = await prisma.compOffCredit.findMany({
                where: { status: CompOffCreditStatus.CREDITED, expiryDate: { gte: today, lte: warnCutoff } },
                select: { id: true, employeeId: true, earnedDate: true, expiryDate: true },
            });

            for (const credit of expiringSoon) {
                if (!credit.expiryDate) continue;
                const daysUntilExpiry = Math.round((credit.expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                if (!leadDays.includes(daysUntilExpiry)) continue;

                await NotificationService.send({
                    recipientEmployeeId: credit.employeeId,
                    type: "comp_off_expiry_warning",
                    title: "A comp-off day is about to expire",
                    body: `Your comp-off earned on ${credit.earnedDate.toISOString().slice(0, 10)} expires on ${credit.expiryDate.toISOString().slice(0, 10)} (${daysUntilExpiry} day(s) left). Use it before it lapses - comp-off is never encashed.`,
                    relatedEntityType: "CompOffCredit",
                    relatedEntityId: credit.id,
                    severity: "warning",
                    requiresAction: true,
                    dedupeKey: `comp-off-expiry-warning:${daysUntilExpiry}:${credit.id}`,
                });
            }
        },
    });
}
