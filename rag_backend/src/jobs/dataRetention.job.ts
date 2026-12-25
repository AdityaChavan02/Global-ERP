import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";

/**
 * Daily tidy-up, so the database stays small. Nothing that the law or payroll needs is touched:
 * punches, attendance and payslips are kept. What goes is working data that has served its purpose.
 * (Security and audit logs are kept 400 days: the register asks for at least a year, and 180 days inside India.)
 */
export async function tidyDatabase() {
    const done: Record<string, number> = {};
    done.notificationsRead = await prisma.$executeRaw`delete from hr_notifications where read_at is not null and created_at < now() - interval '90 days'`;
    done.notificationsOld = await prisma.$executeRaw`delete from hr_notifications where created_at < now() - interval '365 days'`;
    done.auditLogs = await prisma.$executeRaw`delete from audit_logs where "createdAt" < now() - interval '400 days'`;
    done.expiredSessions = await prisma.$executeRaw`delete from "RefreshToken" where expires_at < now() - interval '7 days'`;
    // The raw line the device sent is only needed to look into a problem in the first weeks; the punch itself stays.
    done.rawLines = await prisma.$executeRaw`update hr_biometric_punches set raw_line = '' where raw_line <> '' and created_at < now() - interval '60 days'`;
    // Fully decided phone-punch details older than the picture retention are already blanked; drop the encrypted proof with them.
    done.proofs = await prisma.$executeRaw`update hr_phone_punch_log set proof_enc = null where proof_enc is not null and at < now() - interval '400 days'`;
    return done;
}

export function registerDataRetentionJob() {
    registerDailyJob({
        name: "data-retention",
        run: async () => {
            const d = await tidyDatabase();
            const total = Object.values(d).reduce((a, b) => a + b, 0);
            if (total) console.log(`[retention] tidied ${total} rows`, d);
        },
    });
}
