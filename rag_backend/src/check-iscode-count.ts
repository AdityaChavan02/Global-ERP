import { PrismaClient } from '@prisma/client';
import { QdrantClient } from '@qdrant/js-client-rest';

const prisma = new PrismaClient();
const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || 'http://localhost:6333' });

async function main() {
  const isCodeDocs = await prisma.document.findMany({
    where: { storagePath: { startsWith: 'IS_Code/' } }
  });

  const completedCount = isCodeDocs.filter(d => d.status === 'COMPLETED').length;
  const totalDiscovered = 568;
  const percentage = ((completedCount / totalDiscovered) * 100).toFixed(1);

  let qdrantCount = 0;
  try {
    const collectionInfo = await qdrant.getCollection('is_code');
    qdrantCount = collectionInfo.points_count ?? 0;
  } catch (err) {
    console.error('Qdrant error:', err);
  }

  console.log('\n=================================================');
  console.log('=== IS-CODE PERCENTAGE PROGRESS ===');
  console.log('=================================================');
  console.log(`✅ Completed Files: ${completedCount} / ${totalDiscovered}`);
  console.log(`📊 Progress Percentage: ${percentage}%`);
  console.log(`⚡ Active Qdrant Vectors: ${qdrantCount}`);
  console.log('=================================================\n');
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (e) => { console.error(e); await prisma.$disconnect(); });
