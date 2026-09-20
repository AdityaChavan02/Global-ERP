/**
 * bulk-upload-r2.js
 *
 * Bulk uploads a local folder of PDF files to Cloudflare R2.
 * Uses the existing R2 credentials from .env
 *
 * Usage:
 *   node bulk-upload-r2.js <localFolderPath> <r2TargetFolder>
 *
 * Examples:
 *   node bulk-upload-r2.js "C:\IS_Code_PDFs" "is_code_docs"
 *   node bulk-upload-r2.js "C:\IS_Code_PDFs\Part_A" "is_code_docs/Part_A"
 */

require('dotenv').config();
const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');

// ── Config ───────────────────────────────────────────────────────────────────
const R2_ACCOUNT_ID       = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID    = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const BUCKET              = process.env.R2_DOCUMENTS_BUCKET_NAME || 'documents-received-via-form';
const PUBLIC_URL          = (process.env.R2_DOCUMENTS_PUBLIC_URL || '').replace(/\/$/, '');

if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
  console.error('❌ Missing R2 credentials in .env file');
  process.exit(1);
}

const client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Recursively find all files in a directory */
function getAllFiles(dir, fileList = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      getAllFiles(fullPath, fileList);
    } else {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

/** Get MIME type for common file extensions */
function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.pdf':  'application/pdf',
    '.png':  'image/png',
    '.jpg':  'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc':  'application/msword',
    '.txt':  'text/plain',
  };
  return map[ext] || 'application/octet-stream';
}

/** Check if an object already exists in R2 (to skip re-uploads) */
async function existsInR2(key) {
  try {
    await client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Upload a single file to R2 */
async function uploadFile(localPath, r2Key) {
  const fileContent = fs.readFileSync(localPath);
  const mimeType = getMimeType(localPath);

  await client.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: r2Key,
    Body: fileContent,
    ContentType: mimeType,
  }));

  return `${PUBLIC_URL}/${r2Key}`;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const localFolder  = process.argv[2];
  const r2BaseFolder = (process.argv[3] || 'is_code_docs').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');

  if (!localFolder) {
    console.log('Usage: node bulk-upload-r2.js <localFolderPath> [r2TargetFolder]');
    console.log('Example: node bulk-upload-r2.js "C:\\IS_Code_PDFs" "is_code_docs"');
    process.exit(1);
  }

  if (!fs.existsSync(localFolder)) {
    console.error(`❌ Local folder not found: ${localFolder}`);
    process.exit(1);
  }

  console.log(`\n📁 Local folder  : ${localFolder}`);
  console.log(`☁️  R2 bucket     : ${BUCKET}`);
  console.log(`📂 R2 target path: ${r2BaseFolder}/\n`);

  // Collect all files recursively
  const allFiles = getAllFiles(localFolder);

  if (allFiles.length === 0) {
    console.log('⚠️  No files found in the specified folder.');
    process.exit(0);
  }

  console.log(`Found ${allFiles.length} file(s). Starting upload...\n`);

  let uploaded = 0;
  let skipped  = 0;
  let failed   = 0;

  for (let i = 0; i < allFiles.length; i++) {
    const localPath = allFiles[i];
    const fileName  = path.basename(localPath);

    // Preserve subfolder structure relative to the source folder
    const relativePath = path.relative(localFolder, localPath).replace(/\\/g, '/');
    const r2Key = `${r2BaseFolder}/${relativePath}`;

    process.stdout.write(`[${i + 1}/${allFiles.length}] ${relativePath} ... `);

    try {
      // Skip if already uploaded
      const alreadyExists = await existsInR2(r2Key);
      if (alreadyExists) {
        console.log('⏩ SKIPPED (already exists)');
        skipped++;
        continue;
      }

      const url = await uploadFile(localPath, r2Key);
      console.log(`✅ UPLOADED`);
      uploaded++;
    } catch (err) {
      console.log(`❌ FAILED: ${err.message}`);
      failed++;
    }
  }

  console.log(`\n${'─'.repeat(50)}`);
  console.log(`📊 Upload Summary`);
  console.log(`${'─'.repeat(50)}`);
  console.log(`  Total files : ${allFiles.length}`);
  console.log(`  ✅ Uploaded : ${uploaded}`);
  console.log(`  ⏩ Skipped  : ${skipped} (already in R2)`);
  console.log(`  ❌ Failed   : ${failed}`);
  console.log(`${'─'.repeat(50)}`);

  if (uploaded > 0) {
    console.log(`\n✅ Done! Files are in R2 under: ${r2BaseFolder}/`);
    console.log(`\nNow trigger ingestion with:`);
    console.log(`  Invoke-RestMethod -Uri "http://localhost:5001/api/rag/ingest-folder" -Method POST -ContentType "application/json" -Body '{"folderPath": "${r2BaseFolder}/", "track": "is_code"}'`);
  }
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
