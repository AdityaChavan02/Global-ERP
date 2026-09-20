process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
import { ingestionService } from './src/services/rag/isCode/ingestion.service';

async function main() {
  console.log('[IS Code Ingestion] Starting / Resuming IS Code ingestion pipeline...');
  const res = await ingestionService.processFolder('is_code_docs', process.env.IS_CODE_COLLECTION || 'is_code');
  console.log('[IS Code Ingestion] Final Summary:', JSON.stringify(res, null, 2));
}

main().catch(err => {
  console.error('[IS Code Ingestion] Fatal error:', err);
  process.exit(1);
});
