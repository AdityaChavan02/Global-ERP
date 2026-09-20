import { config } from 'dotenv';
config();

import { qdrantService } from './src/services/rag/isCode/qdrant.service';
import { QdrantClient } from '@qdrant/js-client-rest';

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";

async function wipeDatabase() {
  try {
    const client = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });
    const collectionName = qdrantService.collectionName;
    
    console.log(`[WipeDB] Deleting collection: ${collectionName}...`);
    await client.deleteCollection(collectionName);
    console.log(`[WipeDB] Successfully wiped collection ${collectionName}!`);
    console.log(`[WipeDB] You can now safely run batch-ingest.ts without any duplicates.`);
  } catch (error) {
    console.error(`[WipeDB] Error deleting collection (it might not exist yet):`, error);
  }
}

wipeDatabase();
