const { reconcile } = require('./dist/services/biometricAttendance.service');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Running reconcile for October 2026...');
  const res = await reconcile({ from: new Date('2026-10-01T00:00:00.000Z'), to: new Date('2026-10-20T23:59:59.999Z') });
  console.log('Reconcile complete:', res);

  // Check EMP001 attendance records after reconcile
  const records = await prisma.attendanceRecord.findMany({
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

  console.log('EMP001 attendance count after reconcile:', records.length);
  records.forEach(r => {
    console.log({
      date: r.date.toISOString().slice(0, 10),
      punchIn: r.punchIn ? r.punchIn.toISOString() : null,
      punchOut: r.punchOut ? r.punchOut.toISOString() : null,
      isLate: r.isLate,
      isRedDay: r.isRedDay,
      penalty: r.penalty,
      shiftProfile: r.shiftProfile ? r.shiftProfile.name : 'Office Default (09:30-18:30)'
    });
  });
}

main().catch(console.error).finally(() => prisma.$disconnect());
