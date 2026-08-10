import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const employees = await prisma.employee.findMany({
    take: 20,
    select: {
      EMPNO: true,
      name: true,
      department: true,
      designation: true,
      presentEmail: true,
    },
  });

  console.log(`\n=== MASTER EMPLOYEE TABLE ("Employee") ===`);
  console.log(`Total Master Employees Found: ${employees.length}`);
  console.log(JSON.stringify(employees, null, 2));
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("Error querying Employee table:", e);
    await prisma.$disconnect();
  });
