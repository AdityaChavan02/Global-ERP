const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.user.findMany({ select: { id: true, email: true, role: true, department_id: true } })
  .then(console.log)
  .finally(() => prisma.$disconnect());
