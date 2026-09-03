/**
 * r2-storage.service.ts
 *
 * Shared Supabase Storage upload utility used by all ingestion tracks:
 *   IS-Code, SP-7, ACI, BS Codes_Str, Euro Codes
 *
 * Previously used Cloudflare R2, now uses Supabase Storage.
 *
 * Required environment variables:
 *   SUPABASE_URL         - Your Supabase project URL
 *   SUPABASE_SERVICE_KEY - Your Supabase service role key
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
const WebSocket = require('ws');

// Polyfill WebSocket for Supabase Realtime in Node.js (< 22)
if (typeof globalThis.WebSocket === 'undefined') {
  (globalThis as any).WebSocket = WebSocket;
}

// ── Supabase client (lazily created) ──────────────────────────────────────────
let _supabaseClient: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient {
  if (!_supabaseClient) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;

    if (!url || !key) {
      throw new Error(
        '[SupabaseStorage] Missing required env vars: SUPABASE_URL, SUPABASE_SERVICE_KEY'
      );
    }

    _supabaseClient = createClient(url, key, {
      auth: { persistSession: false },
      realtime: { transport: WebSocket },
    });
  }
  return _supabaseClient;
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
 * Uploads a local image file to Supabase Storage and returns its public URL.
 *
 * @param localFilePath  Absolute path to the image file on disk
 * @param folder         Storage "folder" prefix, e.g. "rag_images/is_code"
 * @returns              Public HTTPS URL of the uploaded image
 */
export async function uploadImageToStorage(localFilePath: string, folder: string): Promise<string> {
  const bucketName = process.env.R2_BUCKET_NAME || 'images-for-embedded-files-company1';
  const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/$/, '');

  const client = getSupabaseClient();
  const fileName = path.basename(localFilePath);

  // Normalise folder: strip leading/trailing slashes
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  const objectKey = `${cleanFolder}/${fileName}`;

  const fileContent = fs.readFileSync(localFilePath);

  const { error } = await client.storage
    .from(bucketName)
    .upload(objectKey, fileContent, {
      contentType: getContentType(localFilePath),
      upsert: true,
    });

  if (error) {
    throw new Error(`[SupabaseStorage] Upload failed: ${error.message}`);
  }

  // Return the full public URL
  const finalUrl = `${supabaseUrl}/storage/v1/object/public/${bucketName}/${objectKey}`;

  console.log(`[SupabaseStorage] Uploaded: ${fileName} → ${finalUrl}`);
  return finalUrl;
}

// Backward-compatible alias so existing imports still work
export const uploadImageToR2 = uploadImageToStorage;
