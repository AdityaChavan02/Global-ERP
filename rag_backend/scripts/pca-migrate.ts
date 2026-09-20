import "dotenv/config";
import { QdrantClient } from "@qdrant/js-client-rest";
import { pcaService } from "../src/services/rag/databaseService/pcaService";

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const qdrant = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });

async function migrateCollection(collectionName: string) {
  const targetCollectionName = collectionName === "is_code_2026" ? "is_code" : collectionName;
  
  console.log(`\n--- Starting migration for: ${collectionName} -> ${targetCollectionName} ---`);
  
  // 1. Get current collection details
  let collectionInfo;
  try {
    collectionInfo = await qdrant.getCollection(collectionName);
  } catch (err: any) {
    console.error(`[Migrate] Failed to fetch info for collection ${collectionName}: ${err.message}`);
    return;
  }

  const vectorsConfig = collectionInfo.config?.params?.vectors;
  if (!vectorsConfig) {
    console.warn(`[Migrate] Collection ${collectionName} has no vector configurations. Skipping.`);
    return;
  }

  const currentSize = (vectorsConfig as any).size;
  const targetDim = pcaService.getTargetDimensions();
  const originalDim = pcaService.getOriginalDimensions();

  console.log(`[Migrate] Current vector size: ${currentSize}`);
  console.log(`[Migrate] Target PCA vector size: ${targetDim}`);

  // Check if rename only is needed (if collection has correct dimension but wrong name)
  const isRename = collectionName !== targetCollectionName;
  if (currentSize === targetDim && !isRename) {
    console.log(`[Migrate] Collection ${collectionName} is already at target dimensions (${targetDim}) and requires no rename. Skipping.`);
    return;
  }

  // 2. Scroll and download all points
  console.log(`[Migrate] Fetching all points from ${collectionName} (with vectors and payloads)...`);
  const allPoints: any[] = [];
  let nextOffset: any = null;
  let hasMore = true;

  while (hasMore) {
    try {
      const scrollResult = await qdrant.scroll(collectionName, {
        limit: 100,
        with_payload: true,
        with_vector: true,
        offset: nextOffset
      });

      allPoints.push(...scrollResult.points);
      nextOffset = scrollResult.next_page_offset;
      hasMore = !!nextOffset;
      console.log(`[Migrate] Downloaded ${allPoints.length} points so far...`);
    } catch (err: any) {
      console.error(`[Migrate] Error scrolling collection: ${err.message}`);
      return;
    }
  }

  console.log(`[Migrate] Total points retrieved: ${allPoints.length}`);
  
  // 3. Train PCA model if not already trained and we have enough points
  let absolutePath = require("path").resolve(process.cwd(), pcaService.getModelPath());
  if (!require("fs").existsSync(absolutePath) && allPoints.length > 0) {
    console.log("[Migrate] PCA model file not found. Auto-training model using existing database vectors...");
    const rawVectors = allPoints
      .map(pt => pt.vector)
      .filter(v => Array.isArray(v) && v.length === originalDim);

    if (rawVectors.length <= targetDim) {
      console.error(`[Migrate] ERROR: Not enough database vectors (${rawVectors.length}) to train PCA. SVD needs >${targetDim} samples.`);
      console.error("Please run the training script first: npx ts-node scripts/pca-train.ts");
      return;
    }

    try {
      const modelJson = pcaService.train(rawVectors, targetDim);
      pcaService.saveModel(modelJson);
      console.log("[Migrate] PCA model auto-trained and saved successfully.");
    } catch (trainErr: any) {
      console.error(`[Migrate] Failed to auto-train PCA model: ${trainErr.message}`);
      return;
    }
  }

  // 4. Delete and recreate target collection with target dimension
  await recreateCollection(targetCollectionName, targetDim);

  if (allPoints.length === 0) {
    console.log(`[Migrate] Collection ${collectionName} is empty. Created target ${targetCollectionName} with size ${targetDim}.`);
    if (isRename) {
      console.log(`[Migrate] Deleting old empty collection: ${collectionName}`);
      await qdrant.deleteCollection(collectionName);
    }
    return;
  }

  // 5. Compress and upload points
  console.log(`[Migrate] Compressing ${allPoints.length} vectors and upserting into ${targetCollectionName}...`);
  const pointsToUpsert = allPoints.map(pt => {
    const rawVector = pt.vector as number[];
    let compressedVector;
    
    // Check if the source vector is already compressed
    if (rawVector.length === targetDim) {
      compressedVector = rawVector;
    } else {
      compressedVector = pcaService.compress(rawVector);
    }

    return {
      id: pt.id,
      vector: compressedVector,
      payload: pt.payload
    };
  });

  // Batch upsert to prevent payload limit issues
  const batchSize = 100; // Increased batch size for faster migration
  for (let i = 0; i < pointsToUpsert.length; i += batchSize) {
    const batch = pointsToUpsert.slice(i, i + batchSize);
    try {
      await qdrant.upsert(targetCollectionName, {
        wait: true,
        points: batch
      });
      console.log(`[Migrate] Upserted batch ${Math.floor(i / batchSize) + 1} / ${Math.ceil(pointsToUpsert.length / batchSize)}`);
    } catch (err: any) {
      console.error(`[Migrate] Failed to upsert batch into ${targetCollectionName}: ${err.message}`);
      console.error("Migration halted due to error.旧 collection remains intact to prevent data loss.");
      return;
    }
  }

  // Verify counts
  try {
    const countRes = await qdrant.count(targetCollectionName, { exact: true });
    console.log(`[Migrate] Verification: Recreated collection ${targetCollectionName} has ${countRes.count} points (expected ${allPoints.length}).`);
    
    // 6. If it's a rename and verification is successful, delete the old collection
    if (isRename && countRes.count === allPoints.length) {
      console.log(`[Migrate] Deleting old collection: ${collectionName}`);
      await qdrant.deleteCollection(collectionName);
    }
    
    console.log(`[Migrate] Collection ${collectionName} migrated successfully to ${targetCollectionName}!`);
  } catch (cErr: any) {
    console.warn(`[Migrate] Verification warning: ${cErr.message}`);
  }
}

async function recreateCollection(collectionName: string, size: number) {
  // Check if collection already exists
  try {
    const collections = await qdrant.getCollections();
    const exists = collections.collections.some(c => c.name === collectionName);
    if (exists) {
      console.log(`[Migrate] Deleting existing collection: ${collectionName}`);
      await qdrant.deleteCollection(collectionName);
    }
  } catch (err) {
    // Ignore error and try to recreate
  }
  
  console.log(`[Migrate] Creating new collection: ${collectionName} with vector size: ${size}`);
  await qdrant.createCollection(collectionName, {
    vectors: {
      size: size,
      distance: "Cosine"
    }
  });

  // Re-create standard payload index for text search
  console.log(`[Migrate] Creating payload index for "text" field in ${collectionName}`);
  await qdrant.createPayloadIndex(collectionName, {
    field_name: "text",
    field_schema: "text"
  });
}

async function main() {
  console.log("=== QDRANT DATABASE PCA MIGRATION SYSTEM ===");

  // Fetch all collections
  let collectionsResult;
  try {
    collectionsResult = await qdrant.getCollections();
  } catch (err: any) {
    console.error(`Failed to retrieve Qdrant collections: ${err.message}`);
    process.exit(1);
  }

  const collections = collectionsResult.collections.map(c => c.name);
  console.log(`Detected collections: ${collections.join(", ")}`);

  for (const collection of collections) {
    await migrateCollection(collection);
  }

  console.log("\n=== ALL MIGRATIONS COMPLETED ===");
}

main().catch(console.error);
