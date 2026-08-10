import 'dotenv/config';
import { ingestionService } from './services/rag/sp7/ingestion.service';

async function main() {
  console.log('🚀 Launching SP-7 Document Ingestion...');
  
  // Try both possible folder path formats: gs://example-bucket.invalid/sp-7 and sp-7
  const folderPath = process.env.SP7_FOLDER_PATH || 'gs://example-bucket.invalid/sp 7';
  const collectionName = process.env.SP7_COLLECTION || 'sp_7';

  console.log(`Target Folder: ${folderPath}`);
  console.log(`Qdrant Collection: ${collectionName}`);

  try {
    const result = await ingestionService.processFolder(folderPath, collectionName);
    console.log('✅ Ingestion Completed!');
    console.log(`Total PDFs: ${result.total} | Succeeded: ${result.succeeded} | Failed: ${result.failed}`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Ingestion Failed with Error:', error);
    process.exit(1);
  }
}

main();
