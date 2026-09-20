const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const emps = await prisma.employee.findMany({
    where: {
      EMPNO: {
        in: [
          "EMP013", "EMP014", "EMP015", "EMP016", "EMP017",
          "EMP018", "EMP019", "EMP020", "EMP021", "EMP022", "EMP023"
        ]
      }
    },
    orderBy: { EMPNO: "asc" }
  });

  console.log("Checking data for all 11 new employees:\n");
  for (const e of emps) {
    const familyCount = Array.isArray(e.family) ? e.family.length : 0;
    const eduCount = Array.isArray(e.education) ? e.education.length : 0;
    const empCount = Array.isArray(e.employment) ? e.employment.length : 0;
    const langCount = Array.isArray(e.languages) ? e.languages.length : 0;
    const refCount = Array.isArray(e.references) ? e.references.length : 0;
    
    console.log(`- ${e.EMPNO} (${e.name}):`);
    console.log(`  Family: ${familyCount} members, Education: ${eduCount} degrees, Employment: ${empCount} past jobs, Languages: ${langCount}, References: ${refCount}`);
    console.log(`  Contact: ${e.presentMobile} / ${e.presentEmail}`);
    console.log(`  Designation: ${e.designation} in ${e.department}\n`);
  }
  
  await prisma["$disconnect"]();
}

main().catch(async (err) => {
  console.error(err);
  await prisma["$disconnect"]();
});
