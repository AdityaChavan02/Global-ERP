const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const records = await prisma.attendanceRecord.findMany({
    where: {
      date: {
        gte: new Date('2026-10-16T00:00:00.000Z')
      },
      punchIn: { not: null }
    },
    take: 15,
    include: {
      employee: {
        select: { EMPNO: true, name: true, employeeClass: true, department: true }
      }
    }
  });

  for (const r of records) {
    const punch = r.punchIn;
    const istPunch = new Date(punch.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const punchH = istPunch.getHours();
    const punchM = istPunch.getMinutes();
    const punchS = istPunch.getSeconds();
    
    // Shift is 09:30 for office, 08:00 for operator
    const shiftStart = (r.employee.employeeClass === 'OFFICE_STAFF') ? '09:30' : '08:00';
    const [sh, sm] = shiftStart.split(':').map(Number);
    
    // Method 1: Math.round of ms difference
    const baseDate = new Date(punch);
    baseDate.setHours(sh, sm, 0, 0);
    const msDiff = Math.round((punch.getTime() - baseDate.getTime()) / 60000);
    
    // Method 2: clock minute difference
    const clockDiff = (punchH * 60 + punchM) - (sh * 60 + sm);

    console.log({
      emp: r.employee.name,
      punchTimeIST: `${punchH}:${punchM}:${punchS}`,
      shiftStart,
      msDiff,
      clockDiff,
      diff: msDiff - clockDiff
    });
  }
}

main().finally(() => prisma.$disconnect());
