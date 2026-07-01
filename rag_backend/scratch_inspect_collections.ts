import { QdrantClient } from "@qdrant/js-client-rest";
import "dotenv/config";

async function main() {
  const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
  const qdrantApiKey = process.env.QDRANT_API_KEY || "";
  const qdrant = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });
  
  const collections = await qdrant.getCollections();
  console.log("Collections:", JSON.stringify(collections, null, 2));
  
  for (const c of collections.collections) {
    const info = await qdrant.getCollection(c.name);
    console.log(`\nCollection: ${c.name}`);
    console.log(`Vector Config:`, JSON.stringify(info.config?.params?.vectors, null, 2));
    const countRes = await qdrant.count(c.name, { exact: true });
    console.log(`Point Count: ${countRes.count}`);
  }
}

main().catch(console.error);
