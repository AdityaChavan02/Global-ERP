import { gzipSync } from "zlib";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";

/** Rows older than this are packed into a compressed monthly archive and leave the live table. */
export const AUDIT_KEEP_DAYS = 180;

/**
 * Moves old audit rows into audit_log_archive: one gzip'd JSON blob per month, nothing is thrown away.
 * A month is archived whole (a later run adds to it), and rows are deleted only after the archive row is saved.
 */
export async function archiveOldAuditRows(): Promise<{ months: number; rows: number }> {
    const cutoff = new Date(Date.now() - AUDIT_KEEP_DAYS * 86_400_000);
    let months = 0;
    let rows = 0;
    for (let guard = 0; guard < 36; guard++) {
        const oldest = await prisma.auditLog.findFirst({ where: { createdAt: { lt: cutoff } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
        if (!oldest) break;
        const start = new Date(Date.UTC(oldest.createdAt.getUTCFullYear(), oldest.createdAt.getUTCMonth(), 1));
        const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
        const batch = await prisma.auditLog.findMany({ where: { createdAt: { gte: start, lt: new Date(Math.min(end.getTime(), cutoff.getTime())) } }, orderBy: { createdAt: "asc" }, take: 50_000 });
        if (batch.length === 0) break;
        const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`;
        const prior = await prisma.$queryRaw<{ data: Buffer }[]>`SELECT "data" FROM "audit_log_archive" WHERE "month" = ${key}`;
        let all: unknown[] = batch;
        if (prior[0]) {
            const { gunzipSync } = await import("zlib");
            all = [...(JSON.parse(gunzipSync(prior[0].data).toString("utf8")) as unknown[]), ...batch];
        }
        const json = JSON.stringify(all);
        const packed = gzipSync(Buffer.from(json, "utf8"), { level: 9 });
        await prisma.$executeRaw`INSERT INTO "audit_log_archive" ("month","row_count","data","bytes_before") VALUES (${key}, ${all.length}, ${packed}, ${Buffer.byteLength(json)})
            ON CONFLICT ("month") DO UPDATE SET "row_count" = EXCLUDED."row_count", "data" = EXCLUDED."data", "bytes_before" = EXCLUDED."bytes_before"`;
        await prisma.auditLog.deleteMany({ where: { id: { in: batch.map((b) => b.id) } } });
        months++;
        rows += batch.length;
    }
    return { months, rows };
}

export function startAuditArchiveJob() {
    registerDailyJob({ name: "audit-archive", run: async () => { const r = await archiveOldAuditRows(); if (r.rows) console.log(`[audit] archived ${r.rows} rows into ${r.months} month(s)`); } });
}
