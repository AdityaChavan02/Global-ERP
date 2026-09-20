const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkRemaining() {
  const allDocs = await prisma.document.findMany({ select: { storagePath: true, name: true } });
  
  const isCodeDone = allDocs.filter(d => (d.storagePath && d.storagePath.includes('is_code')) || (d.name && d.name.includes('IS'))).length;
  const totalAllTracks = allDocs.length;

  const TOTAL_IS_CODE_FILES = 571;
  const isCodeLeft = Math.max(0, TOTAL_IS_CODE_FILES - isCodeDone);
  const percentageCompleted = ((isCodeDone / TOTAL_IS_CODE_FILES) * 100).toFixed(1);

  let pointsCount = "N/A";
  try {
    const qdrantRes = await fetch('http://qdrant:6333/collections/is_code');
    const qdrantData = await qdrantRes.json();
    pointsCount = qdrantData?.result?.points_count || "N/A";
  } catch (e) {}

  console.log("=== IS CODE INGESTION METRICS ===");
  console.log("Total IS Code PDF Files:", TOTAL_IS_CODE_FILES);
  console.log("Completed IS Code Files:", isCodeDone);
  console.log("Remaining IS Code Files:", isCodeLeft);
  console.log("Completion Percentage:", `${percentageCompleted}%`);
  console.log("Total Indexed Documents (All Tracks):", totalAllTracks);
  console.log("Qdrant 'is_code' Vector Points:", pointsCount);
}

checkRemaining()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
