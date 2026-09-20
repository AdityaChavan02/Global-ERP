import { runIngestionWorker } from './src/workers/document-ingestion.worker';

async function main() {
  const jobId = await runIngestionWorker('gs://example-bucket.invalid/design/IS-CODE-2026.pdf');
  console.log('Started ingestion with job ID:', jobId);
}

main().catch(console.error);

