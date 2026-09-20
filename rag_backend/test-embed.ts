import "dotenv/config";
import { generateEmbedding } from "./src/services/rag/databaseService/embeddingService";


async function main() {
  const result = await generateEmbedding("hello world");
  console.log("Vector length:", result.length);
}
main().catch(console.error);
