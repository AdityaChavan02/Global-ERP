import { PrismaClient } from '@prisma/client';
import { QdrantClient } from '@qdrant/js-client-rest';

const prisma = new PrismaClient();
const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || 'http://localhost:6333' });

async function main() {
  const completedDocs = await prisma.document.count({
    where: { status: 'COMPLETED' }
  });

  const totalChunks = await prisma.documentChunk.count();

  let qdrantCount = 0;
  try {
    const collectionInfo = await qdrant.getCollection('sp_7');
    qdrantCount = collectionInfo.points_count ?? 0;
  } catch (err) {
    console.error('Qdrant check error:', err);
  }

  console.log('\n=================================================');
  console.log('=== SP-7 DATABASE & VECTOR EMBEDDING STATUS ===');
  console.log('=================================================');
  console.log(`✅ Completed Documents in PostgreSQL: ${completedDocs}`);
  console.log(`✅ Total Text Chunks in PostgreSQL: ${totalChunks}`);
  console.log(`✅ Active Vector Embeddings in Qdrant (sp_7): ${qdrantCount}`);
  console.log('=================================================\n');
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (e) => { console.error(e); await prisma.$disconnect(); });
