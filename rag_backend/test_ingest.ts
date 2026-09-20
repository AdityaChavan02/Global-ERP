import { PrismaClient } from "@prisma/client";
import { ingestDocument } from "./src/services/rag/databaseService/documentIngestionService";
import * as fs from "fs";
import * as path from "path";

async function run() {
  const filePath = path.join(__dirname, "sample_test.pdf");
  const buffer = fs.readFileSync(filePath);
  
  try {
    console.log("Starting local ingestion...");
    await ingestDocument(buffer, "sample_test.pdf", "test-dept");
    console.log("Ingestion completed successfully.");
  } catch (err) {
    console.error("Ingestion error:", err);
  }
}

run();
