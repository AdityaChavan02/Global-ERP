const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const employees = await prisma.employee.findMany({
    select: {
      EMPNO: true,
      name: true,
      designation: true,
      department: true,
      panNo: true,
      uanNumber: true,
      ctcPA: true,
      ctcBreakdown: true,
      documents: true,
      employeeClass: true,
      employmentType: true,
      contractorId: true
    }
  });
  console.log("Total employees:", employees.length);
  const matched = employees.filter(e => e.name.toLowerCase().includes('tip'));
  console.log("Matched employees:", JSON.stringify(matched, null, 2));

  // Also print all employee names to find Prasad and others
  console.log("All employee names and EMPNOs:");
  for (const e of employees) {
    console.log(`${e.EMPNO} - ${e.name} (${e.designation || 'no desig'}, ${e.employeeClass || 'no class'}, ${e.employmentType})`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
