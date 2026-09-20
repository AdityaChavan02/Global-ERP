require('dotenv').config();
import { ingestionService } from './src/services/rag/bsCodes/ingestion.service';

async function main() {
  console.log('[BS Code Ingestion] Starting BS Codes ingestion pipeline...');
  const folderPath = 'gs://example-bucket.invalid/Bs_Codes_Str';
  const collectionName = 'bs_codes_str';

  try {
    const result = await ingestionService.processFolder(folderPath, collectionName);
    console.log('[BS Code Ingestion] Pipeline Finished:', result);
  } catch (error) {
    console.error('[BS Code Ingestion] Pipeline Error:', error);
    process.exit(1);
  }
}

main();
