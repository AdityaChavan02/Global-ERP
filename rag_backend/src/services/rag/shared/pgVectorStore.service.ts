import { randomUUID } from "crypto";
import { PrismaClient } from "@prisma/client";

/**
 * Self-hosted pgvector replacement for the 5 near-identical per-track
 * `qdrant.service.ts` files (sp7, isCode, euroCodes, bsCodes, aci).
 *
 * Each track keeps its own `qdrant.service.ts` in place, untouched and
 * unused, for reference. Ingestion (`ingestion.service.ts`) and retrieval
 * (`isCode/retrieval.service.ts`, which is the single shared query path for
 * all 5 tracks via its TABLE_MAP) now import these functions instead.
 *
 * Table names are one of: rag_vectors_sp7, rag_vectors_is_code,
 * rag_vectors_bs_codes, rag_vectors_euro_codes, rag_vectors_aci - always an
 * internal constant, never a raw user-controlled string, so building SQL
 * with the table name interpolated directly is safe here (same pattern the
 * existing isCode/retrieval.service.ts partial implementation already used).
 */

export interface TrackChunkInput {
  chunkId: string;
  pageNumber: number;
  contentType: string;
  text: string;
  cloudinary_url?: string;
  chapter?: string | null;
  section?: string | null;
  subsection?: string | null;
}

export interface TrackChunkRow {
  chunk_id: string;
  page_number: number;
  content_type: string;
  text: string;
  cloudinary_url: string | null;
  chapter: string | null;
  section: string | null;
  subsection: string | null;
}

function toVectorLiteral(vector: number[]): string {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error("[PgVectorStore] Cannot build a vector literal from an empty/non-array embedding.");
  }
  // Guard against NaN/Infinity ever reaching the DB as an invalid literal.
  return `[${vector.map((v) => (Number.isFinite(v) ? v : 0)).join(",")}]`;
}

/**
 * Idempotent HNSW index creation for a single track table. Safe to call
 * repeatedly (e.g. at server startup) - log-and-continue on failure (e.g.
 * the table doesn't exist yet because `prisma db push` hasn't run, or the
 * `vector` extension isn't ready yet on first boot).
 */
export async function ensureTrackTableIndex(prisma: PrismaClient, tableName: string): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_${tableName}_embedding ON "${tableName}" USING hnsw (embedding vector_cosine_ops)`
    );
  } catch (err) {
    console.warn(`[PgVectorStore] Failed to ensure HNSW index on ${tableName}:`, err);
  }
}

/**
 * Batch upsert, mirroring QdrantService.upsertChunks: same 100-per-batch
 * batching, keyed on chunkId (the same id the Qdrant point used).
 */
export async function upsertTrackChunks(
  prisma: PrismaClient,
  tableName: string,
  chunks: TrackChunkInput[],
  vectors: number[][]
): Promise<void> {
  if (chunks.length !== vectors.length) {
    throw new Error("Mismatched chunks and vectors length");
  }

  const batchSize = 100;
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batchChunks = chunks.slice(i, i + batchSize);
    const batchVectors = vectors.slice(i, i + batchSize);

    for (let j = 0; j < batchChunks.length; j++) {
      const chunk = batchChunks[j];
      const vecStr = toVectorLiteral(batchVectors[j]);

      await prisma.$executeRawUnsafe(
        `INSERT INTO "${tableName}" (id, chunk_id, page_number, content_type, text, cloudinary_url, chapter, section, subsection, embedding, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::vector, now())
         ON CONFLICT (chunk_id) DO UPDATE SET
           page_number  = EXCLUDED.page_number,
           content_type = EXCLUDED.content_type,
           text         = EXCLUDED.text,
           cloudinary_url = EXCLUDED.cloudinary_url,
           chapter      = EXCLUDED.chapter,
           section      = EXCLUDED.section,
           subsection   = EXCLUDED.subsection,
           embedding    = EXCLUDED.embedding`,
        randomUUID(),
        chunk.chunkId,
        chunk.pageNumber,
        chunk.contentType,
        chunk.text,
        chunk.cloudinary_url ?? null,
        chunk.chapter ?? null,
        chunk.section ?? null,
        chunk.subsection ?? null,
        vecStr
      );
    }

    console.log(`[PgVectorStore] Upserted batch ${i / batchSize + 1} (${batchChunks.length} rows) into ${tableName}`);
  }
}

/**
 * Hybrid Search: pgvector equivalent of QdrantService.hybridSearch. Performs
 * a dense vector search plus a keyword search (ILIKE substring match on the
 * stored text column, standing in for Qdrant's payload full-text index
 * match), then merges and reranks using the exact same Reciprocal Rank
 * Fusion (RRF) math as the original.
 */
export async function hybridSearchTrack(
  prisma: PrismaClient,
  tableName: string,
  queryVector: number[],
  queryText: string,
  topK: number = 20
): Promise<TrackChunkRow[]> {
  const vecStr = toVectorLiteral(queryVector);
  const likeTerm = `%${queryText.replace(/[%_\\]/g, "").trim()}%`;

  const selectCols =
    "chunk_id, page_number, content_type, text, cloudinary_url, chapter, section, subsection";

  const [denseRows, keywordRows] = await Promise.all([
    prisma.$queryRawUnsafe<TrackChunkRow[]>(
      `SELECT ${selectCols}
       FROM "${tableName}"
       WHERE embedding IS NOT NULL
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      vecStr,
      topK
    ),
    likeTerm.length > 2
      ? prisma.$queryRawUnsafe<TrackChunkRow[]>(
          `SELECT ${selectCols}
           FROM "${tableName}"
           WHERE text ILIKE $1
           LIMIT $2`,
          likeTerm,
          topK
        )
      : Promise.resolve([] as TrackChunkRow[]),
  ]);

  // Merge using RRF (Reciprocal Rank Fusion) - identical math to
  // QdrantService.hybridSearch.
  const scores = new Map<string, { score: number; payload: TrackChunkRow }>();
  const k = 60; // RRF constant

  denseRows.forEach((row, rank) => {
    const rrfScore = 1 / (k + rank + 1);
    scores.set(row.chunk_id, { score: rrfScore, payload: row });
  });

  keywordRows.forEach((row, rank) => {
    const rrfScore = 1 / (k + rank + 1);
    if (scores.has(row.chunk_id)) {
      scores.get(row.chunk_id)!.score += rrfScore;
    } else {
      scores.set(row.chunk_id, { score: rrfScore, payload: row });
    }
  });

  const merged = Array.from(scores.values()).sort((a, b) => b.score - a.score);
  return merged.slice(0, topK).map((item) => item.payload);
}
