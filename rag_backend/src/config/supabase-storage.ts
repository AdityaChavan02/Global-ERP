/**
 * supabase-storage.ts
 *
 * Drop-in replacement for r2-storage.ts.
 * All department document uploads (Admin, Export, Procurement, HR, PMG)
 * and RAG ingestion file operations now go through Supabase Storage.
 *
 * Buckets:
 *   - documents-received-via-form        (department form docs)
 *   - images-for-embedded-files-company1   (RAG extracted images)
 */
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import dotenv from 'dotenv';
dotenv.config();
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as fs from 'fs';
const WebSocket = require('ws');

// Polyfill WebSocket for Supabase Realtime in Node.js (< 22)
if (typeof globalThis.WebSocket === 'undefined') {
  (globalThis as any).WebSocket = WebSocket;
}

// ── Supabase Client (singleton) ──────────────────────────────────────────────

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

// ── Bucket names & public URL ────────────────────────────────────────────────

export const documentsBucket =
  process.env.SUPABASE_DOCUMENTS_BUCKET || 'documents-received-via-form';

const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
export const documentsPublicUrl = `${supabaseUrl}/storage/v1/object/public/${documentsBucket}`;

// ── Backward-compatible aliases ──────────────────────────────────────────────
export const r2DocumentsBucket = documentsBucket;
export const r2DocumentsPublicUrl = documentsPublicUrl;

// ── Upload ───────────────────────────────────────────────────────────────────

/**
 * Upload a document buffer to Supabase Storage.
 */
export async function uploadToStorage(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  folder: string = 'documents'
) {
  const supabase = getSupabaseClient();
  const timestamp = Date.now();
  const safeOriginalName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${folder}/${timestamp}_${safeOriginalName}`;

  const { error } = await supabase.storage
    .from(documentsBucket)
    .upload(storagePath, fileBuffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(`[SupabaseStorage] Upload failed: ${error.message}`);
  }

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
 * Delete a document from Supabase Storage by path.
 */
export async function deleteFromStorage(storagePath: string) {
  const supabase = getSupabaseClient();

  const { error } = await supabase.storage
    .from(documentsBucket)
    .remove([storagePath]);

  if (error) {
    throw new Error(`[SupabaseStorage] Delete failed: ${error.message}`);
  }
  return true;
}

// Backward-compatible alias
export const deleteFromR2 = deleteFromStorage;

// ── List ─────────────────────────────────────────────────────────────────────

/**
 * List files in a Supabase Storage bucket with optional folder prefix.
 */
export async function listStorageFiles(
  prefix: string = '',
  bucketName?: string
) {
  const supabase = getSupabaseClient();
  const bucket = bucketName || documentsBucket;

  // Supabase list() expects folder and search params separately
  const folder = prefix || '';

  const { data, error } = await supabase.storage
    .from(bucket)
    .list(folder, {
      limit: 1000,
      sortBy: { column: 'created_at', order: 'desc' },
    });

  if (error) {
    throw new Error(`[SupabaseStorage] List failed: ${error.message}`);
  }

  const bucketPublicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}`;

  return (data || [])
    .filter((item) => item.name) // skip empty entries
    .map((item) => ({
      key: folder ? `${folder}/${item.name}` : item.name,
      size: (item.metadata as any)?.size || 0,
      lastModified: item.updated_at || null,
      downloadURL: `${bucketPublicUrl}/${folder ? `${folder}/` : ''}${item.name}`,
    }));
}

// Backward-compatible alias
export const listR2Files = listStorageFiles;

// ── Download ─────────────────────────────────────────────────────────────────

/**
 * Download a file from Supabase Storage to a local destination file path.
 */
export async function downloadFromStorage(
  storagePath: string,
  destinationPath: string,
  bucketName?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const bucket = bucketName || documentsBucket;

  const { data, error } = await supabase.storage
    .from(bucket)
    .download(storagePath);

  if (error) {
    throw new Error(
      `[SupabaseStorage] Download failed for "${storagePath}": ${error.message}`
    );
  }

  if (!data) {
    throw new Error(
      `[SupabaseStorage] Empty body returned for object: ${storagePath}`
    );
  }

  // Convert Blob to Buffer and write to disk
  const arrayBuffer = await data.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  fs.writeFileSync(destinationPath, buffer);
}

// Backward-compatible alias
export const downloadFromR2 = downloadFromStorage;
