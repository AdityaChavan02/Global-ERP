import "dotenv/config";
import { orchestrateHybridQuery } from "./services/rag/databaseService/queryOrchestratorService";

async function run() {
  const result = await orchestrateHybridQuery({ 
    query: "give name of the all employee", 
    departmentId: "dept-admin", 
    topK: 5 
  });
  console.log("=== FINAL ANSWER ===");
  console.log(result.answer);
  console.log("=== CONFIDENCE ===");
  console.log(result.confidence);
  console.log("=== PIPELINE DB RAN ===");
  console.log(result.pipeline.database.ran);
  console.log("=== SQL EXECUTION ERROR ===");
  console.log(result.pipeline.database.error);
  console.log("=== SQL ROW COUNT ===");
  console.log(result.pipeline.database.rowCount);
}

run().catch(console.error);
