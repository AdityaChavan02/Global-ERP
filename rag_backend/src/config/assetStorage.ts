/**
 * assetStorage.ts
 *
 * F0.8 - a dedicated, private Supabase Storage bucket for asset photos and
 * serial-plate images. Unlike `supabase-storage.ts` (the department-forms
 * bucket, public), this bucket is never public - every read goes through a
 * short-lived signed URL. F8 (IT Asset Issuance, Phase 3) is the actual
 * consumer: it links a photo's storage path to `AssetAssignment` /
 * `ITAssetDetail` when it adds the photoUrl/serialPlateUrl columns.
 */
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

let _client: SupabaseClient | null = null;
let _bucketEnsured = false;

export const assetsBucket = process.env.SUPABASE_ASSETS_BUCKET || 'assets';

function getClient(): SupabaseClient {
  if (!_client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) {
      throw new Error('[AssetStorage] Missing required env vars: SUPABASE_URL, SUPABASE_SERVICE_KEY');
    }
    _client = createClient(url, key, { auth: { persistSession: false } });
  }
  return _client;
}

/** Idempotent: create the bucket once, on first use, if it does not already exist. */
async function ensureBucket(): Promise<void> {
  if (_bucketEnsured) return;
  const supabase = getClient();
  const { data: buckets, error: listError } = await supabase.storage.listBuckets();
  if (listError) {
    throw new Error(`[AssetStorage] listBuckets failed: ${listError.message}`);
  }
  if (!buckets?.some((b) => b.name === assetsBucket)) {
    const { error } = await supabase.storage.createBucket(assetsBucket, { public: false });
    if (error && !/already exists/i.test(error.message)) {
      throw new Error(`[AssetStorage] createBucket failed: ${error.message}`);
    }
  }
  _bucketEnsured = true;
}

export async function uploadAssetImage(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  folder: string,
): Promise<{ storagePath: string; bucket: string; filename: string; size: number }> {
  await ensureBucket();
  const supabase = getClient();
  const timestamp = Date.now();
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${folder}/${timestamp}_${safeName}`;

  const { error } = await supabase.storage.from(assetsBucket).upload(storagePath, fileBuffer, {
    contentType: mimeType,
    upsert: false,
  });
  if (error) {
    throw new Error(`[AssetStorage] Upload failed: ${error.message}`);
  }

  return { storagePath, bucket: assetsBucket, filename: originalName, size: fileBuffer.length };
}

/** A time-limited read URL - the bucket is private, so this is the only way to view a stored image. */
export async function getSignedAssetUrl(storagePath: string, expiresInSeconds = 3600): Promise<string> {
  await ensureBucket();
  const supabase = getClient();
  const { data, error } = await supabase.storage.from(assetsBucket).createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data) {
    throw new Error(`[AssetStorage] Signed URL failed: ${error?.message ?? 'unknown error'}`);
  }
  return data.signedUrl;
}

export async function deleteAssetImage(storagePath: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.storage.from(assetsBucket).remove([storagePath]);
  if (error) {
    throw new Error(`[AssetStorage] Delete failed: ${error.message}`);
  }
}
