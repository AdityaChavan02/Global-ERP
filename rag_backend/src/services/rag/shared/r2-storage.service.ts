/**
 * r2-storage.service.ts
 *
 * Shared image-storage utility used by all ingestion tracks:
 *   IS-Code, SP-7, ACI, BS Codes_Str, Euro Codes
 *
 * History: Cloudflare R2 -> Supabase Storage -> local disk (this file), for
 * the fully-offline self-hosted deployment. Images are saved under
 * LOCAL_STORAGE_ROOT and served back out by `app.use('/storage', ...)` in
 * app.ts, so the "public URL" returned here is a path relative to this
 * API's own origin (see config/supabase-storage.ts's file header for why
 * that's deliberate and works in both deployment modes).
 */
import * as fs from 'fs';
import * as path from 'path';

const LOCAL_STORAGE_ROOT =
  process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), 'uploads', 'storage');

/**
 * Uploads a local image file to local disk storage and returns its (relative) public URL.
 *
 * @param localFilePath  Absolute path to the image file on disk
 * @param folder         Storage "folder" prefix, e.g. "rag_images/is_code"
 * @returns              Relative URL of the stored image, servable from this API's own origin
 */
export async function uploadImageToStorage(localFilePath: string, folder: string): Promise<string> {
  const bucketName = process.env.R2_BUCKET_NAME || 'images-for-embedded-files';
  const fileName = path.basename(localFilePath);

  // Normalise folder: strip leading/trailing slashes
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  const objectKey = `${cleanFolder}/${fileName}`;

  const bucketDir = path.join(LOCAL_STORAGE_ROOT, bucketName);
  const destPath = path.join(bucketDir, objectKey);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(localFilePath, destPath);

  const finalUrl = `/storage/${bucketName}/${objectKey}`;

  console.log(`[LocalStorage] Uploaded: ${fileName} -> ${finalUrl}`);
  return finalUrl;
}

// Backward-compatible alias so existing imports still work
export const uploadImageToR2 = uploadImageToStorage;
