import { QdrantClient } from '@qdrant/js-client-rest';
require('dotenv').config();

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const client = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });

async function search() {
  try {
    const res = await client.scroll('is_code', {
      filter: {
        must: [
          { key: "contentType", match: { value: "IMAGE" } }
        ]
      },
      limit: 20,
      with_payload: true
    });
    
    console.log("Images found in Qdrant:", res.points.length);
    res.points.forEach(p => {
      const payload: any = p.payload;
      console.log(`Page: ${payload.pageNumber}`);
      console.log(`Text: ${payload.text}`);
      console.log(`URL: ${payload.cloudinary_url}`);
      console.log('---');
    });
  } catch(e) {
    console.error(e);
  }
}
search();
