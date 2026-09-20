import { QdrantClient } from '@qdrant/js-client-rest';
require('dotenv').config();

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const client = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });

async function search() {
  try {
    let offset: any = undefined;
    let totalImages = 0;
    
    do {
      const res = await client.scroll('is_code', {
        filter: {
          must: [
            { key: "contentType", match: { value: "IMAGE" } }
          ]
        },
        limit: 100,
        with_payload: true,
        offset: offset
      });
      
      const matches = res.points.filter(p => {
        const text = (p.payload as any).text.toLowerCase();
        return text.includes("10(a)") || text.includes("10 (a)") || text.includes("cross wind") || text.includes("spectrum") || text.includes("square section") || text.includes("coefficient");
      });

      if (matches.length > 0) {
        console.log(`Found ${matches.length} matches in this batch!`);
        matches.forEach(p => {
          const payload: any = p.payload;
          console.log(`Page: ${payload.pageNumber}`);
          console.log(`Text: ${payload.text}`);
          console.log(`URL: ${payload.cloudinary_url}`);
          console.log('---');
        });
      }
      
      totalImages += res.points.length;
      offset = res.next_page_offset;
      
    } while(offset !== null && offset !== undefined);
    
    console.log(`Scanned ${totalImages} images in total.`);
    
  } catch(e) {
    console.error(e);
  }
}
search();
