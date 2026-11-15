const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const attendance = await prisma.attendanceRecord.findMany({
    where: {
      employeeId: 'EMP001',
      date: {
        gte: new Date('2026-10-01T00:00:00.000Z'),
        lte: new Date('2026-10-20T23:59:59.999Z')
      }
    },
    include: {
      shiftProfile: true
    },
    orderBy: { date: 'asc' }
  });
  console.log('Attendance count:', attendance.length);
  attendance.forEach(a => {
    console.log({
      date: a.date.toISOString().slice(0, 10),
      punchIn: a.punchIn ? a.punchIn.toISOString() : null,
      punchOut: a.punchOut ? a.punchOut.toISOString() : null,
      isLate: a.isLate,
      isRedDay: a.isRedDay,
      penalty: a.penalty,
      shiftProfile: a.shiftProfile ? { name: a.shiftProfile.name, startTime: a.shiftProfile.startTime, endTime: a.shiftProfile.endTime } : null
    });
  });
}

main().finally(() => prisma.$disconnect());
