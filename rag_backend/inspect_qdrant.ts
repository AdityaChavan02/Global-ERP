import { QdrantClient } from "@qdrant/js-client-rest";
import * as fs from "fs";

async function run() {
    const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
    const collectionName = process.env.QDRANT_COLLECTION || "rag_documents_v3";
    const client = new QdrantClient({ url: qdrantUrl });
    
    console.log(`Querying ${collectionName} for testing.pdf images...`);
    
    const res = await client.scroll(collectionName, {
        filter: {
            must: [
                {
                    key: "source",
                    match: { value: "testing.pdf" }
                },
                {
                    key: "content_types",
                    match: { any: ["image"] }
                }
            ]
        },
        limit: 10
    });
    
    console.log("Image Points Found:", res.points.length);
    for (const p of res.points) {
        console.log("ID:", p.id);
        console.log("Payload:", JSON.stringify(p.payload, null, 2));
    }
}

run().catch(console.error);
