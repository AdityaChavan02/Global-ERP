/**
 * One-off fix for a bug in seedHrmsDemoData.ts: attendance dates were not
 * normalized to midnight, so "today" exact-date lookups never matched.
 * Deletes the 495 AttendanceRecord rows that script created (all of them —
 * there were zero AttendanceRecord rows in production before that seed
 * ran) and re-creates them with correctly midnight-normalized dates.
 *
 * Run with DATABASE_URL / DIRECT_URL already set in the environment:
 *   npx ts-node prisma/fixAttendanceDates.ts
 */
import { PrismaClient, AttendancePenalty } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
if (!url) {
  throw new Error("DATABASE_URL is not set. Refusing to run without an explicit target database.");
}

const prisma = new PrismaClient();

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function workingDaysInRange(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const d = startOfDay(start);
  const endOfDay = startOfDay(end);
  while (d <= endOfDay) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) days.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return days;
}

async function main() {
  const deleted = await prisma.attendanceRecord.deleteMany({});
  console.log(`Deleted ${deleted.count} incorrectly-timestamped attendance records.`);

  const employees = await prisma.employee.findMany({ select: { EMPNO: true } });
  const allEmployeeIds = employees.map((e) => e.EMPNO);

  const attEnd = new Date();
  const attStart = new Date();
  attStart.setDate(attStart.getDate() - 21);
  const workDays = workingDaysInRange(attStart, attEnd).slice(-15);

  let empIndex = 0;
  let created = 0;
  for (const empno of allEmployeeIds) {
    const isLateProne = empIndex % 6 === 0;
    let redDayCount = 0;
    for (const day of workDays) {
      const late = isLateProne && Math.random() < 0.4;
      const punchIn = new Date(day);
      punchIn.setHours(late ? 10 : 9, late ? 15 : Math.floor(Math.random() * 20), 0, 0);
      const punchOut = new Date(day);
      punchOut.setHours(18, 30 + Math.floor(Math.random() * 25), 0, 0);
      const hoursWorked = (punchOut.getTime() - punchIn.getTime()) / 3600000;
      const isRedDay = late;
      if (isRedDay) redDayCount++;
      let penalty: AttendancePenalty = AttendancePenalty.NONE;
      if (redDayCount === 4) penalty = AttendancePenalty.HALF_DAY;
      if (redDayCount >= 6) penalty = AttendancePenalty.FULL_DAY;
      await prisma.attendanceRecord.create({
        data: {
          employeeId: empno,
          date: day,
          punchIn,
          punchOut,
          hoursWorked,
          isLate: late,
          isShortHours: false,
          isRedDay,
          penalty,
        },
      });
      created++;
    }
    empIndex++;
  }
  console.log(`Re-created ${created} attendance records with correctly midnight-normalized dates.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
