import * as fs from "fs";
import * as path from "path";
import { ingestDocument } from "./src/services/rag/databaseService/documentIngestionService";
import { orchestrateHybridQuery } from "./src/services/rag/databaseService/queryOrchestratorService";

async function runTest() {
  console.log("Starting End-to-End Image RAG Test...");
  
  // 1. We need a PDF with an image. We'll generate one using python.
  const pdfPath = path.join(__dirname, "sample_test.pdf");
  
  if (!fs.existsSync(pdfPath)) {
    console.log("PDF not found. Please create one with an image first.");
    return;
  }
  
  const fileBuffer = fs.readFileSync(pdfPath);
  
  // 2. Ingest
  console.log("\\n--- INGESTING PDF ---");
  const ingestRes = await ingestDocument(fileBuffer, "sample_test.pdf", "application/pdf");
  console.log("Ingestion Result:", ingestRes);
  
  if (!ingestRes.success) {
    console.error("Ingestion failed. Aborting test.");
    return;
  }
  
  // Wait a moment for Qdrant to index
  await new Promise(r => setTimeout(r, 2000));
  
  // 3. Query
  console.log("\\n--- QUERYING FOR IMAGE ---");
  const query = "What does figure 1 show? and give me the image.";
  console.log(`Query: "${query}"`);
  
  const result = await orchestrateHybridQuery({
    query: query,
    topK: 5
  });
  
  console.log("\\n--- RETRIEVED CHUNKS ---");
  console.log(result);
  
  console.log("\\n--- FINAL LLM ANSWER ---");
  console.log(result.answer);
  
  // Clean up
  console.log("\\nTest completed.");
}

runTest().catch(console.error);
