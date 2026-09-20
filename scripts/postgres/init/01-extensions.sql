-- Runs once, automatically, on first container start (supabase/postgres
-- mounts anything in /docker-entrypoint-initdb.d and runs it against the
-- POSTGRES_DB database). Enables pgvector so DocumentChunk embeddings can
-- live in Postgres instead of Qdrant - see docs/reference/pgvector-migration.md.
CREATE EXTENSION IF NOT EXISTS vector;
