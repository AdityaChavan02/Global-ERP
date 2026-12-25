import { sealFile } from './fileVault';
/**
 * assetStorage.ts
 *
 * F0.8 - a dedicated, PRIVATE local storage area for asset photos and
 * serial-plate images. Unlike `supabase-storage.ts` (the department-forms
 * bucket, publicly served as static files), this bucket is never served
 * statically - every read goes through `getSignedAssetUrl`, a short-lived
 * HMAC-signed URL served by the `/storage-private/:bucket/*` route in
 * app.ts, which checks the signature + expiry before streaming the file.
 * This replaces Supabase Storage's private-bucket + signed-URL feature for
 * the fully-offline deployment, keeping the same "never public without a
 * signature" property. F8 (IT Asset Issuance, Phase 3) is the actual
 * consumer.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { resolveInside, safeFolder } from './supabase-storage';
import { shrinkUpload } from './imageShrink';

export const assetsBucket = process.env.SUPABASE_ASSETS_BUCKET || 'assets';

const LOCAL_STORAGE_ROOT =
  process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), 'uploads', 'storage');

function bucketDir(bucket: string): string {
  const dir = path.join(LOCAL_STORAGE_ROOT, bucket);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function signingSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('[AssetStorage] JWT_SECRET is required to sign private asset URLs.');
  return secret;
}

/** HMAC over "<bucket>/<storagePath>:<expiresAt>" - same shape a real signed URL protects. */
function sign(storagePath: string, bucket: string, expiresAt: number): string {
  return crypto
    .createHmac('sha256', signingSecret())
    .update(`${bucket}/${storagePath}:${expiresAt}`)
    .digest('hex');
}

/** Used by the `/storage-private/*` route in app.ts to verify an incoming request. */
export function verifyAssetSignature(storagePath: string, bucket: string, expiresAt: number, sig: string): boolean {
  if (Date.now() > expiresAt) return false;
  const expected = Buffer.from(sign(storagePath, bucket, expiresAt));
  const given = Buffer.from(sig);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export async function uploadAssetImage(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  folder: string,
): Promise<{ storagePath: string; bucket: string; filename: string; size: number }> {
  const timestamp = Date.now();
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  // The folder name comes from the request: only plain names are accepted, and the result must stay inside the bucket.
  const storagePath = `${safeFolder(folder)}/${timestamp}_${crypto.randomBytes(16).toString('hex')}_${safeName.slice(-80)}`;
  const absPath = resolveInside(bucketDir(assetsBucket), storagePath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fileBuffer = await shrinkUpload(fileBuffer, mimeType);
  fs.writeFileSync(absPath, sealFile(fileBuffer), { flag: 'wx' });

  return { storagePath, bucket: assetsBucket, filename: originalName, size: fileBuffer.length };
}

/** A time-limited read URL - the bucket is private, so this is the only way to view a stored image. */
export async function getSignedAssetUrl(storagePath: string, expiresInSeconds = 600): Promise<string> {
  // A link lasts at most an hour, whatever is asked for.
  const seconds = Number.isFinite(expiresInSeconds) ? Math.min(Math.max(expiresInSeconds, 30), 3600) : 600;
  const expiresAt = Date.now() + seconds * 1000;
  const sig = sign(storagePath, assetsBucket, expiresAt);
  const query = new URLSearchParams({ expires: String(expiresAt), sig }).toString();
  return `/storage-private/${assetsBucket}/${storagePath}?${query}`;
}

export async function deleteAssetImage(storagePath: string): Promise<void> {
  const absPath = resolveInside(bucketDir(assetsBucket), storagePath);
  fs.rmSync(absPath, { force: true });
}
