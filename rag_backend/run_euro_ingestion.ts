require('dotenv').config();
import { ingestionService } from './src/services/rag/euroCodes/ingestion.service';

async function main() {
  console.log('[Euro Code Ingestion] Starting Euro Codes ingestion pipeline...');
  const folderPath = 'gs://example-bucket.invalid/Euro Codes';
  const collectionName = 'euro_codes';

  try {
    const result = await ingestionService.processFolder(folderPath, collectionName);
    console.log('[Euro Code Ingestion] Pipeline Finished:', result);
  } catch (error) {
    console.error('[Euro Code Ingestion] Pipeline Error:', error);
    process.exit(1);
  }
}

main();
