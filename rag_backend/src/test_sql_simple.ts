import "dotenv/config";
import prisma from "./prisma/client";

async function run() {
  const sql = `SELECT 
  e.*, aa.status AS assignment_status, iad."assetName", iad."modelName"
FROM "Employee" e
LEFT JOIN "AssetAssignment" aa ON aa."employeeId" = e."EMPNO"
LEFT JOIN "ITAssetDetail" iad ON iad."assetAssignmentId" = aa."id"
WHERE e."name" ILIKE '%karan%';`;

  try {
    const rows = await prisma.$queryRawUnsafe(sql) as any[];
    console.log("Returned rows count:", rows.length);
    console.log(rows);
  } catch (error) {
    console.error("SQL Error:", error);
  }
}

run().catch(console.error);
