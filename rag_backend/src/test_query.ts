import "dotenv/config";
import { orchestrateHybridQuery } from "./services/rag/databaseService/queryOrchestratorService";

async function run() {
  const result = await orchestrateHybridQuery({ query: "give me visiting place details in japan", topK: 5 });
  console.log("=== FINAL ANSWER ===");
  console.log(result.answer);
  console.log("====================");
}

run().catch(console.error);
