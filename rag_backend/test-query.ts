require('dotenv').config();
import { orchestrateHybridQuery } from './src/services/rag/databaseService/queryOrchestratorService';

async function test() {
  const res = await orchestrateHybridQuery({
    query: "Display the diagram for Bolts and threaded rods in tension from SP-7."
  });
  
  if (res.answerStream) {
    for await (const chunk of res.answerStream) {
      if (chunk.type === 'chunk') {
        process.stdout.write(chunk.text);
      }
    }
  }
}

test();
