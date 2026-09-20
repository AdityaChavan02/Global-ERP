import { QdrantClient } from "@qdrant/js-client-rest";
import "dotenv/config";
import { pcaService } from "./src/services/rag/databaseService/pcaService";

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantCollection = process.env.QDRANT_COLLECTION || "rag_documents_v3";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const qdrant = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });
const VECTOR_SIZE = pcaService.isEnabled() ? pcaService.getTargetDimensions() : pcaService.getOriginalDimensions();

async function initQdrant() {
  try {
    const collections = await qdrant.getCollections();
    const exists = collections.collections.some(c => c.name === qdrantCollection);
    
    if (!exists) {
      console.log(`Creating collection ${qdrantCollection} with size ${VECTOR_SIZE}`);
      await qdrant.createCollection(qdrantCollection, {
        vectors: {
          size: VECTOR_SIZE,
          distance: "Cosine"
        }
      });
      console.log("Collection created.");
    } else {
      console.log("Collection already exists.");
    }
  } catch (err) {
    console.error("Error creating collection:", err);
  }
}

initQdrant();
