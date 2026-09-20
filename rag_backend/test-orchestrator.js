require("dotenv").config();
const { orchestrateHybridQuery } = require('./src/services/rag/databaseService/queryOrchestratorService');

async function run() {
  try {
    const res = await orchestrateHybridQuery({ query: 'give details of EMP002' });
    console.log("SQL:", res.pipeline.database.sql);
    console.log("ROWS:", res.pipeline.database.rowCount);
    console.log("ANSWER:", res.answer);
  } catch (e) {
    console.error("CRASHED", e);
  }
}
run();
