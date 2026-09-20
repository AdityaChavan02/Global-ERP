import { config } from 'dotenv';
config();

import { orchestrateHybridQuery } from "./src/services/rag/databaseService/queryOrchestratorService";

async function main() {
  try {
    const result = await orchestrateHybridQuery({
      query: "What is the unit weight in kg per meter of a 400 x 150 x 250 mm boundary wall asbestos cement gutter?",
      topK: 20
    });
    
    // just let it run
  } catch(e) {
    console.error("error:", e);
  }
}
main();
