-- Run after Prisma schema push/migrate to ensure pgvector HNSW index exists for fast semantic search
CREATE EXTENSION IF NOT EXISTS vector;

CREATE INDEX IF NOT EXISTS material_chunk_embedding_hnsw_idx
ON "MaterialChunk"
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
