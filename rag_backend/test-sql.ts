import { generateSQLQuery } from "./src/services/rag/databaseService/databaseQueryGenerator";
import { validateAndSanitizeSQL, executeSQL } from "./src/services/rag/databaseService/sqlValidatorService";
import prisma from "./src/prisma/client";

async function main() {
  // Wait for pg_trgm to be initialized
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  const query = "give me details of EMP 002";
  console.log(`\nQuery: "${query}"\n`);
  
  console.log("=== Step 1: SQL Generation ===");
  const { sql, explanation } = await generateSQLQuery(query, "admin");
  console.log("Generated SQL:", sql);
  console.log("Explanation:", explanation);
  
  if (!sql) {
    console.log("ERROR: No SQL generated!");
    await prisma.$disconnect();
    return;
  }
  
  console.log("\n=== Step 2: SQL Validation ===");
  const validation = validateAndSanitizeSQL(sql);
  console.log("Valid:", validation.isValid);
  if (!validation.isValid) {
    console.log("Validation error:", validation.error);
    await prisma.$disconnect();
    return;
  }
  
  console.log("\n=== Step 3: SQL Execution ===");
  try {
    const rows = await executeSQL(validation.sanitizedSql);
    console.log("Rows returned:", Array.isArray(rows) ? rows.length : 0);
    console.log("Data:", JSON.stringify(rows, null, 2).substring(0, 2000));
  } catch (err) {
    console.error("Execution error:", err);
  }
  
  await prisma.$disconnect();
}

main().catch(console.error);
