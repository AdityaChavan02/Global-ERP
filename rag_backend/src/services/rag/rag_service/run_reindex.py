"""
run_reindex.py — Re-index all documents in the uploads directory.

Run this after changing the embedding model or chunking parameters.
Usage: python run_reindex.py
"""
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from pathlib import Path
from backend.config import UPLOAD_DIR
from backend.chunking.chunker import chunk_document
from backend.embedding.embedder import embed_batch
from backend.retrieval.vector_store import upsert_chunks, delete_source


def reindex_all():
    upload_path = Path(UPLOAD_DIR)
    if not upload_path.exists():
        print(f"Upload directory not found: {UPLOAD_DIR}")
        return

    files = list(upload_path.iterdir())
    if not files:
        print("No files found to reindex.")
        return

    print(f"Found {len(files)} file(s) to reindex...")
    total_chunks = 0

    for file_path in files:
        if not file_path.is_file():
            continue
        print(f"  Processing: {file_path.name}")
        try:
            # Remove existing chunks for this source
            delete_source(file_path.name)
            # Re-chunk and re-embed
            chunks = chunk_document(str(file_path))
            texts = [c.text for c in chunks]
            metadatas = [c.metadata for c in chunks]
            embeddings = embed_batch(texts)
            count = upsert_chunks(texts, embeddings, metadatas)
            total_chunks += count
            print(f"    → {count} chunks indexed")
        except Exception as e:
            print(f"    ✗ Error: {e}")

    print(f"\nDone. Total chunks in index: {total_chunks}")


if __name__ == "__main__":
    reindex_all()
