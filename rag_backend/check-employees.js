const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function check() {
  const employees = await p.employee.findMany({ select: { EMPNO: true, name: true } });
  console.log(JSON.stringify(employees, null, 2));
  await p["$disconnect"]();
}

check();
