import { QdrantClient } from '@qdrant/js-client-rest';
require('dotenv').config();

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const client = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });

async function checkQdrant() {
  try {
    const res = await client.scroll('is_code', {
      filter: {
        must: [
          { key: "contentType", match: { value: "IMAGE" } },
          { key: "pageNumber", match: { value: 8 } }
        ]
      },
      limit: 5,
      with_payload: true
    });
    
    console.log("Images found in Qdrant:", res.points.length);
    res.points.forEach(p => {
      console.log(`Page: ${p.payload?.pageNumber}, URL: ${p.payload?.cloudinary_url}`);
    });
  } catch(e) {
    console.error(e);
  }
}
checkQdrant();
