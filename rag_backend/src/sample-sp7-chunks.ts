import { QdrantClient } from '@qdrant/js-client-rest';

const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || 'http://localhost:6333' });

async function main() {
  const points = await qdrant.scroll('sp_7', { limit: 10, with_payload: true });
  console.log('=== SAMPLE SP-7 CHUNKS & PAYLOADS ===');
  for (const p of points.points) {
    const payload = p.payload as any;
    console.log(`\n--- Doc: ${payload?.docName || payload?.metadata?.documentName || 'Unknown'} ---`);
    console.log(`Header Path: ${payload?.headerPath || 'N/A'}`);
    console.log(`Text snippet: ${(payload?.text || payload?.content || '').substring(0, 200)}...`);
  }
}

main().catch(console.error);
