/**
 * r2-storage.service.ts
 *
 * Shared Cloudflare R2 upload utility used by all ingestion tracks:
 *   IS-Code, SP-7, ACI, BS Codes_Str, Euro Codes
 *
 * Cloudflare R2 is S3-compatible, so we use the @aws-sdk/client-s3 library.
 *
 * Required environment variables:
 *   R2_ACCOUNT_ID       — Your Cloudflare account ID
 *   R2_ACCESS_KEY_ID    — R2 API token Access Key ID
 *   R2_SECRET_ACCESS_KEY — R2 API token Secret Access Key
 *   R2_BUCKET_NAME      — The bucket name (e.g. "rag-images")
 *   R2_PUBLIC_URL       — Public base URL of the bucket
 *                         (e.g. "https://pub-xxxx.r2.dev" or your custom domain)
 */
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import * as fs from 'fs';
import * as path from 'path';

// ── R2 client (lazily created) ────────────────────────────────────────────────
let _r2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (!_r2Client) {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error(
        '[R2Storage] Missing required env vars: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY'
      );
    }

    _r2Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return _r2Client;
}

/**
 * Derives the Content-Type from a file extension.
 */
function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png':  return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.gif':  return 'image/gif';
    case '.webp': return 'image/webp';
    default:      return 'application/octet-stream';
  }
}

/**
 * Uploads a local image file to Cloudflare R2 and returns its public URL.
 *
 * @param localFilePath  Absolute path to the image file on disk
 * @param folder         R2 "folder" prefix, e.g. "rag_images/is_code"
 * @returns              Public HTTPS URL of the uploaded image
 *
 * Example:
 *   const url = await uploadImageToR2('/tmp/img_p1_23.png', 'rag_images/sp7');
 *   // → "https://pub-xxxx.r2.dev/rag_images/sp7/img_p1_23.png"
 */
export async function uploadImageToR2(localFilePath: string, folder: string): Promise<string> {
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicUrl = process.env.R2_PUBLIC_URL;

  if (!bucketName) {
    throw new Error('[R2Storage] Missing required env var: R2_BUCKET_NAME');
  }
  if (!publicUrl) {
    throw new Error('[R2Storage] Missing required env var: R2_PUBLIC_URL');
  }

  const client = getR2Client();
  const fileName = path.basename(localFilePath);

  // Normalise folder: strip leading/trailing slashes
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  const objectKey = `${cleanFolder}/${fileName}`;

  const fileContent = fs.readFileSync(localFilePath);

  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      Body: fileContent,
      ContentType: getContentType(localFilePath),
    })
  );

  // Return the full public URL
  const cleanPublicUrl = publicUrl.replace(/\/+$/, '');
  const finalUrl = `${cleanPublicUrl}/${objectKey}`;

  console.log(`[R2Storage] Uploaded: ${fileName} → ${finalUrl}`);
  return finalUrl;
}
