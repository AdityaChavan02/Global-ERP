import { sealFile, openFile } from './fileVault';
/**
 * supabase-storage.ts
 *
 * Originally Cloudflare R2, then Supabase Storage - now local disk, for the
 * fully-offline self-hosted deployment (no cloud storage account needed).
 * Files live under LOCAL_STORAGE_ROOT and are served back out by
 * rag_backend itself via `app.use('/storage', express.static(...))` in
 * app.ts, so `downloadURL` below is a path relative to this API's own
 * origin - it works unchanged whether the frontend is served by this same
 * process (native/consolidated deployment) or by a separate container that
 * proxies /storage to this one (Docker deployment - see Frontend/vite.config.ts).
 *
 * Buckets (now just subfolders under LOCAL_STORAGE_ROOT):
 *   - documents-received-via-form        (department form docs)
 *   - images-for-embedded-files   (RAG extracted images)
 */
import * as fs from 'fs';
import { randomBytes } from 'crypto';
import * as path from 'path';
import { shrinkUpload } from './imageShrink';

export const LOCAL_STORAGE_ROOT =
  process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), 'uploads', 'storage');

export const documentsBucket =
  process.env.SUPABASE_DOCUMENTS_BUCKET || 'documents-received-via-form';

// Relative, not absolute - see file header. Kept as a plain path (no origin)
// so it composes the same way `${documentsPublicUrl}/${storagePath}` always
// did when this pointed at a real Supabase project.
export const documentsPublicUrl = `/storage/${documentsBucket}`;

// ── Backward-compatible aliases ──────────────────────────────────────────────
export const r2DocumentsBucket = documentsBucket;
export const r2DocumentsPublicUrl = documentsPublicUrl;

function bucketDir(bucket: string): string {
  const dir = path.join(LOCAL_STORAGE_ROOT, bucket);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Resolve a caller-supplied relative path inside a bucket directory. Throws if
 * the result would leave the bucket (for example `../../etc`), so no route can
 * read, write or delete outside the storage folder.
 */
export function resolveInside(baseDir: string, relPath: string): string {
  const base = path.resolve(baseDir);
  const abs = path.resolve(base, relPath);
  if (abs !== base && !abs.startsWith(base + path.sep)) {
    throw Object.assign(new Error('Invalid storage path'), { code: 'INVALID_PATH' });
  }
  return abs;
}

/** A folder name is letters, digits, dash and underscore, with single slashes between parts. */
export function safeFolder(folder: string): string {
  const cleaned = String(folder ?? '').replace(/^\/+|\/+$/g, '');
  if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/.test(cleaned)) {
    throw Object.assign(new Error('Invalid folder name'), { code: 'INVALID_PATH' });
  }
  return cleaned;
}

// ── Upload ───────────────────────────────────────────────────────────────────

/**
 * Save a document buffer to local disk under the documents bucket.
 */
export async function uploadToStorage(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  folder: string = 'documents'
) {
  const timestamp = Date.now();
  const safeOriginalName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  // 128 random bits: a stored file's address cannot be guessed, and no upload can land on an existing one.
  const storagePath = `${folder}/${timestamp}_${randomBytes(16).toString('hex')}_${safeOriginalName.slice(-80)}`;
  const absPath = resolveInside(bucketDir(documentsBucket), storagePath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fileBuffer = await shrinkUpload(fileBuffer, mimeType);
  fs.writeFileSync(absPath, sealFile(fileBuffer), { flag: 'wx' }); // compressed and encrypted at rest, never overwriting

  const downloadURL = `${documentsPublicUrl}/${storagePath}`;

  return {
    downloadURL,
    storagePath,
    filename: originalName,
    size: fileBuffer.length,
    type: mimeType,
    folder,
    bucket: documentsBucket,
  };
}

// Backward-compatible alias
export const uploadToR2 = uploadToStorage;

// ── Delete ───────────────────────────────────────────────────────────────────

/**
 * Delete a document from local disk by path.
 */
export async function deleteFromStorage(storagePath: string) {
  const absPath = resolveInside(bucketDir(documentsBucket), storagePath);
  fs.rmSync(absPath, { force: true });
  return true;
}

// Backward-compatible alias
export const deleteFromR2 = deleteFromStorage;

// ── List ─────────────────────────────────────────────────────────────────────

/**
 * List files under a local storage bucket with optional folder prefix.
 */
export async function listStorageFiles(
  prefix: string = '',
  bucketName?: string
) {
  const bucket = bucketName || documentsBucket;
  const folder = prefix || '';
  const dir = resolveInside(bucketDir(bucket), folder);
  if (!fs.existsSync(dir)) return [];

  const bucketPublicUrl = `/storage/${bucket}`;

  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const stat = fs.statSync(path.join(dir, entry.name));
      return {
        key: folder ? `${folder}/${entry.name}` : entry.name,
        size: stat.size,
        lastModified: stat.mtime.toISOString(),
        downloadURL: `${bucketPublicUrl}/${folder ? `${folder}/` : ''}${entry.name}`,
      };
    })
    .sort((a, b) => (a.lastModified < b.lastModified ? 1 : -1));
}

// Backward-compatible alias
export const listR2Files = listStorageFiles;

// ── Download ─────────────────────────────────────────────────────────────────

/**
 * Copy a file from local storage to a destination file path.
 */
export async function downloadFromStorage(
  storagePath: string,
  destinationPath: string,
  bucketName?: string
): Promise<void> {
  const bucket = bucketName || documentsBucket;
  const absPath = resolveInside(bucketDir(bucket), storagePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`[LocalStorage] Not found: ${storagePath} in bucket ${bucket}`);
  }
  fs.writeFileSync(destinationPath, openFile(fs.readFileSync(absPath)));
}

// Backward-compatible alias
export const downloadFromR2 = downloadFromStorage;

/** A stored file's bytes, or null when it is no longer there. */
export function readFromStorage(storagePath: string, bucketName?: string): Buffer | null {
  const absPath = resolveInside(bucketDir(bucketName || documentsBucket), storagePath);
  return fs.existsSync(absPath) ? openFile(fs.readFileSync(absPath)) : null;
}

/** A candidate's joining file, only if the address points inside that candidate's own folder. */
export function joiningFile(url: string, candidateId: string) {
    const prefix = `${documentsPublicUrl}/`;
    if (!url.startsWith(prefix)) return null;
    const storagePath = url.slice(prefix.length);
    const parts = storagePath.split('/');
    if (parts[0] !== 'candidate-documents' || parts[2] !== candidateId || parts.some((p) => p === '..' || p === '.' || !p)) return null;
    return { storagePath, downloadURL: url, absPath: resolveInside(bucketDir(documentsBucket), storagePath) };
}
