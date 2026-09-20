const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  await prisma.\$executeRawUnsafe\('DELETE FROM _prisma_migrations WHERE migration_name = \'20260821000000_enable_rls\'');
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); })
