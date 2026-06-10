import "dotenv/config";
import { generateSQLQuery } from "./services/rag/databaseService/databaseQueryGenerator";

async function run() {
  const result = await generateSQLQuery("give details about karan", "dept-admin");
  console.log("=== SQL GENERATED ===");
  console.log(result.sql);
  console.log("=== EXPLANATION ===");
  console.log(result.explanation);
}

run().catch(console.error);
