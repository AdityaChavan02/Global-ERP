import prisma from "../prisma/client";

/** Days present and days marked, keyed "batchId|studentId". Leave counts as marked but not present. */
export async function attendanceSummary(where: { studentId?: string; batchId?: string }) {
    const rows = await prisma.studentAttendance.groupBy({ by: ["batchId", "studentId", "status"], where, _count: { _all: true } });
    const out = new Map<string, { present: number; total: number }>();
    for (const r of rows) {
        const k = `${r.batchId}|${r.studentId}`;
        const v = out.get(k) ?? { present: 0, total: 0 };
        v.total += r._count._all;
        if (r.status === "PRESENT") v.present += r._count._all;
        out.set(k, v);
    }
    return out;
}
