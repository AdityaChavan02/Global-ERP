import { ingestionService } from './services/rag/isCode/ingestion.service';

async function run() {
  const folderPath = 'gs://example-bucket.invalid/IS_Code';
  const collectionName = 'is_code';

  console.log(`🚀 Launching IS_Code Document Ingestion...`);
  console.log(`Target Folder: ${folderPath}`);
  console.log(`Qdrant Collection: ${collectionName}`);

  try {
    const result = await ingestionService.processFolder(folderPath, collectionName);
    console.log(`✅ IS_Code Ingestion Completed!`);
    console.log(`Total PDFs: ${result.total} | Succeeded: ${result.succeeded} | Failed: ${result.failed}`);
    process.exit(0);
  } catch (error) {
    console.error(`❌ IS_Code Ingestion Failed:`, error);
    process.exit(1);
  }
}

run();
