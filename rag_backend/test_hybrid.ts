import { orchestrateHybridQuery } from "./src/services/rag/databaseService/queryOrchestratorService";

async function run() {
  const result = await orchestrateHybridQuery({
    query: "give me details about japan visiting places",
    departmentId: undefined
  });

  console.log("=== ANSWER ===");
  console.log(result.answer);
  console.log("=== ROWS ===");
  console.log(result.pipeline.database.rows?.length);
}

run().catch(console.error);
