// Recalculates the total hours of every day that has an approved, still-in-force regularisation.
// Dry run by default; pass --apply to write. Usage: DATABASE_URL=... npx ts-node scripts/recalcRegularisedHours.ts [--apply]
import prisma from "../src/prisma/client";
import { totalHours } from "../src/services/attendanceRegularisation.service";
import { reassessRecord } from "../src/services/biometricAttendance.service";

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
(async () => {
  const apply = process.argv.includes("--apply");
  const rows = await prisma.attendanceRegularisation.findMany({ where: { status: "APPROVED", reversedAt: null }, select: { employeeId: true, date: true } });
  const seen = new Set<string>();
  let checked = 0, changed = 0; const sample: string[] = [];
  for (const r of rows) {
    const [y, m, d] = ymd(r.date).split("-").map(Number);
    for (const date of [new Date(Date.UTC(y, m - 1, d) - 5.5 * 3_600_000), new Date(Date.UTC(y, m - 1, d))]) {
      const rec = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: r.employeeId, date } } });
      if (!rec || seen.has(rec.id)) continue;
      seen.add(rec.id); checked++;
      const hours = totalHours(rec);
      if (Math.abs((hours ?? 0) - (rec.hoursWorked ?? 0)) < 0.005) continue;
      changed++;
      if (sample.length < 15) sample.push(`${rec.employeeId} ${ymd(rec.date)}: ${rec.hoursWorked?.toFixed(2) ?? "none"} -> ${hours?.toFixed(2) ?? "none"}`);
      if (apply) { await prisma.attendanceRecord.update({ where: { id: rec.id }, data: { hoursWorked: hours } }); await reassessRecord(rec.employeeId, rec.date).catch(() => undefined); }
    }
  }
  console.log(`${apply ? "APPLIED" : "DRY RUN"}: ${rows.length} approved corrections, ${checked} day records checked, ${changed} ${apply ? "recalculated" : "would change"}.`);
  sample.forEach((s) => console.log("  " + s));
  await prisma.$disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
