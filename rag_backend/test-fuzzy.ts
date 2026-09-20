import { analyzeQuery } from "./src/services/rag/databaseService/queryAnalyzer";
import { generateSQLQuery } from "./src/services/rag/databaseService/databaseQueryGenerator";

async function main() {
  const query1 = "Give me employe details of rahool.";
  
  console.log("Testing Intent Analyzer:");
  const intent = await analyzeQuery(query1, "admin");
  console.log(intent);

  console.log("\nTesting SQL Generator:");
  const sql = await generateSQLQuery(query1, "admin");
  console.log(sql);
}

main().catch(console.error);
