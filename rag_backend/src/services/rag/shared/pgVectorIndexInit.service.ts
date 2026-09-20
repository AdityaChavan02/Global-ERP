import prisma from "../../../prisma/client";

/**
 * Idempotent startup init for the 6 pgvector-backed RAG tables (5 tracks +
 * general). Creates the `vector` extension if missing and an HNSW cosine
 * index per table. Safe to call every time the server boots: every step is
 * wrapped so a failure (extension not ready yet on first boot, table not
 * created yet because `prisma db push` hasn't run) is logged and skipped
 * rather than crashing the process.
 */

const VECTOR_TABLES = [
  "rag_vectors_sp7",
  "rag_vectors_is_code",
  "rag_vectors_bs_codes",
  "rag_vectors_euro_codes",
  "rag_vectors_aci",
  "rag_vectors_general",
];

export async function initPgVectorIndexes(): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
  } catch (err) {
    console.warn(
      '[PgVectorInit] Could not ensure the "vector" extension is enabled (it may already be enabled, or the DB role lacks privilege to create extensions):',
      err
    );
  }

  for (const table of VECTOR_TABLES) {
    try {
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS idx_${table}_embedding ON "${table}" USING hnsw (embedding vector_cosine_ops)`
      );
      console.log(`[PgVectorInit] Ensured HNSW index on ${table}`);
    } catch (err) {
      console.warn(
        `[PgVectorInit] Failed to ensure HNSW index on ${table} (run "npx prisma db push" if the table doesn't exist yet):`,
        err
      );
    }
  }
}
