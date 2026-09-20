import { orchestrateHybridQuery } from "./src/services/rag/databaseService/queryOrchestratorService";

async function main() {
  const result = await orchestrateHybridQuery({
    query: "give me details about employee 002",
    departmentId: "dept-admin"
  });
  console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
