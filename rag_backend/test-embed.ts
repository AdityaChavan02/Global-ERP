import { generateEmbedding } from "./src/services/rag/databaseService/embeddingService";
import "dotenv/config";

async function main() {
  const result = await generateEmbedding("hello world");
  console.log("Vector length:", result.length);
}
main().catch(console.error);
