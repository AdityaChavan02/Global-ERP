import { randomUUID } from "crypto";
import prisma from "../../../prisma/client";

/**
 * Self-hosted pgvector replacement for the general/default document-chat
 * pipeline's Qdrant usage (documentIngestionService.ts / vectorRetrievalService.ts /
 * ragController.ts's stats endpoint). Table: rag_vectors_general.
 *
 * The Qdrant client + QdrantClient imports in those 3 files are left in
 * place, untouched and unused, for reference - only the calls that actually
 * talk to Qdrant are replaced with the functions below.
 */

const GENERAL_TABLE = "rag_vectors_general";

export interface GeneralPointInput {
  chunkId: string;
  text: string;
  source: string;
  documentId: string;
  departmentId?: string | null;
  chunkIndex: number;
  ingestId: string;
  sectionPath?: string | null;
  contentTypes: string[];
  cloudinaryUrl?: string | null;
  images?: unknown[] | null;
  pageNumber?: number | null;
  isImageEntry?: boolean;
  vector: number[];
}

export interface GeneralRow {
  chunk_id: string;
  text: string;
  source: string | null;
  document_id: string | null;
  department_id: string | null;
  chunk_index: number | null;
  ingest_id: string | null;
  section_path: string | null;
  content_types: string[] | null;
  cloudinary_url: string | null;
  images: unknown;
  page_number: number | null;
  is_image_entry: boolean;
  score?: number;
}

function toVectorLiteral(vector: number[]): string {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error("[PgVectorGeneral] Cannot build a vector literal from an empty/non-array embedding.");
  }
  return `[${vector.map((v) => (Number.isFinite(v) ? v : 0)).join(",")}]`;
}

const SELECT_COLS =
  "chunk_id, text, source, document_id, department_id, chunk_index, ingest_id, section_path, content_types, cloudinary_url, images, page_number, is_image_entry";

/** Idempotent HNSW index creation - safe to call repeatedly (e.g. at server startup). */
export async function ensureGeneralTableIndex(): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_${GENERAL_TABLE}_embedding ON "${GENERAL_TABLE}" USING hnsw (embedding vector_cosine_ops)`
    );
  } catch (err) {
    console.warn(`[PgVectorGeneral] Failed to ensure HNSW index on ${GENERAL_TABLE}:`, err);
  }
}

/**
 * Batch upsert. Mirrors documentIngestionService.ts's existing Qdrant batch
 * size of 50 points per batch.
 */
export async function upsertGeneralPoints(points: GeneralPointInput[]): Promise<void> {
  const batchSize = 50;
  for (let i = 0; i < points.length; i += batchSize) {
    const batch = points.slice(i, i + batchSize);

    for (const p of batch) {
      const vecStr = toVectorLiteral(p.vector);
      await prisma.$executeRawUnsafe(
        `INSERT INTO "${GENERAL_TABLE}" (
           id, chunk_id, text, source, document_id, department_id, chunk_index, ingest_id,
           section_path, content_types, cloudinary_url, images, page_number, is_image_entry, embedding, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15::vector, now())
         ON CONFLICT (chunk_id) DO UPDATE SET
           text            = EXCLUDED.text,
           source          = EXCLUDED.source,
           document_id     = EXCLUDED.document_id,
           department_id   = EXCLUDED.department_id,
           chunk_index     = EXCLUDED.chunk_index,
           ingest_id       = EXCLUDED.ingest_id,
           section_path    = EXCLUDED.section_path,
           content_types   = EXCLUDED.content_types,
           cloudinary_url  = EXCLUDED.cloudinary_url,
           images          = EXCLUDED.images,
           page_number     = EXCLUDED.page_number,
           is_image_entry  = EXCLUDED.is_image_entry,
           embedding       = EXCLUDED.embedding`,
        randomUUID(),
        p.chunkId,
        p.text,
        p.source,
        p.documentId,
        p.departmentId ?? null,
        p.chunkIndex,
        p.ingestId,
        p.sectionPath ?? null,
        p.contentTypes ?? [],
        p.cloudinaryUrl ?? null,
        p.images ? JSON.stringify(p.images) : null,
        p.pageNumber ?? null,
        p.isImageEntry ?? false,
        vecStr
      );
    }

    console.log(`[PgVectorGeneral] Upserted batch ${i / batchSize + 1} (${batch.length} rows)`);
  }
}

/** Dense search with an optional department_id filter (same as the original Qdrant `filter.must[department_id]`). */
export async function searchGeneralDense(
  vector: number[],
  departmentId: string | undefined,
  limit: number
): Promise<GeneralRow[]> {
  const vecStr = toVectorLiteral(vector);
  return prisma.$queryRawUnsafe<GeneralRow[]>(
    `SELECT ${SELECT_COLS}, 1 - (embedding <=> $1::vector) AS score
     FROM "${GENERAL_TABLE}"
     WHERE embedding IS NOT NULL AND ($2::text IS NULL OR department_id = $2)
     ORDER BY embedding <=> $1::vector
     LIMIT $3`,
    vecStr,
    departmentId ?? null,
    limit
  );
}

/** Neighbor-chunk expansion: same document_id + chunk_index range the original Qdrant `scroll` filtered on. */
export async function scrollGeneralNeighbors(
  documentId: string,
  minIndex: number,
  maxIndex: number,
  limit: number
): Promise<GeneralRow[]> {
  return prisma.$queryRawUnsafe<GeneralRow[]>(
    `SELECT ${SELECT_COLS}
     FROM "${GENERAL_TABLE}"
     WHERE document_id = $1 AND chunk_index >= $2 AND chunk_index <= $3
     ORDER BY chunk_index ASC
     LIMIT $4`,
    documentId,
    minIndex,
    maxIndex,
    limit
  );
}

/** Image-chunk fetch: same document_id + is_image_entry=true filter the original Qdrant `scroll` used. */
export async function scrollGeneralImages(documentId: string, limit: number): Promise<GeneralRow[]> {
  return prisma.$queryRawUnsafe<GeneralRow[]>(
    `SELECT ${SELECT_COLS}
     FROM "${GENERAL_TABLE}"
     WHERE document_id = $1 AND is_image_entry = true
     LIMIT $2`,
    documentId,
    limit
  );
}

export async function getGeneralChunksBySource(source: string, limit: number = 1000): Promise<GeneralRow[]> {
  return prisma.$queryRawUnsafe<GeneralRow[]>(
    `SELECT ${SELECT_COLS}
     FROM "${GENERAL_TABLE}"
     WHERE source = $1
     ORDER BY chunk_index ASC
     LIMIT $2`,
    source,
    limit
  );
}

export async function listGeneralSources(): Promise<string[]> {
  const rows = await prisma.$queryRawUnsafe<{ source: string }[]>(
    `SELECT DISTINCT source FROM "${GENERAL_TABLE}" WHERE source IS NOT NULL LIMIT 10000`
  );
  return rows.map((r) => r.source);
}

export async function deleteGeneralBySource(source: string): Promise<boolean> {
  await prisma.$executeRawUnsafe(`DELETE FROM "${GENERAL_TABLE}" WHERE source = $1`, source);
  return true;
}

/** Post-index validation - replaces the Qdrant `count({filter: {ingest_id}})` call. */
export async function countGeneralByIngestId(ingestId: string): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT count(*) as count FROM "${GENERAL_TABLE}" WHERE ingest_id = $1`,
    ingestId
  );
  return Number(rows[0]?.count ?? 0);
}

/** Collection-stats replacement for ragController.ts's getRagStats (was `qdrant.getCollection()`). */
export async function countGeneralAll(): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT count(*) as count FROM "${GENERAL_TABLE}"`
  );
  return Number(rows[0]?.count ?? 0);
}
