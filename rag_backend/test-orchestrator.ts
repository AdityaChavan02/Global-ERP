import { config } from 'dotenv';
config();
import { orchestrateHybridQuery } from './src/services/rag/databaseService/queryOrchestratorService';

async function run() {
  try {
    const res = await orchestrateHybridQuery({ query: 'hi' });
    console.log("SUCCESS");
  } catch (e) {
    console.error("CRASHED", e);
  }
}
run();
