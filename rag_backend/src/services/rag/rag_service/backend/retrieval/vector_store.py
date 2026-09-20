"""
vector_store.py — Qdrant vector database interface.

Uses Qdrant's local embedded mode (no Docker required).
Collection name is configurable via config.QDRANT_COLLECTION.

Every point (chunk) is stored with payload:
  {
    "text": str,          # the original chunk text
    "source": str,        # filename
    "chunk_index": int,   # position within the document
    "page": int|str|None, # page number or sheet name
    "department_id": str, # optional department scope
  }
"""
from __future__ import annotations

import uuid
from typing import Any

from qdrant_client import QdrantClient, models as qdrant_models

from backend.config import (
    QDRANT_URL,
    QDRANT_API_KEY,
    QDRANT_LOCAL_PATH,
    QDRANT_COLLECTION,
    EMBEDDING_DIMENSION,
    TOP_K_RESULTS,
    SIMILARITY_THRESHOLD,
)

_qdrant: QdrantClient | None = None


def get_client() -> QdrantClient:
    """Lazy-initialise the Qdrant client (local or remote)."""
    global _qdrant
    if _qdrant is None:
        if QDRANT_URL:
            _qdrant = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY)
        else:
            _qdrant = QdrantClient(path=QDRANT_LOCAL_PATH)
        _ensure_collection(_qdrant)
    return _qdrant


def _ensure_collection(client: QdrantClient) -> None:
    """Create the collection if it doesn't exist."""
    existing = {c.name for c in client.get_collections().collections}
    if QDRANT_COLLECTION not in existing:
        client.create_collection(
            collection_name=QDRANT_COLLECTION,
            vectors_config=qdrant_models.VectorParams(
                size=EMBEDDING_DIMENSION,
                distance=qdrant_models.Distance.COSINE,
            ),
        )


def upsert_chunks(
    texts: list[str],
    embeddings: list[list[float]],
    metadatas: list[dict],
) -> int:
    """
    Insert or update a batch of chunks in Qdrant.
    Returns the number of points upserted.
    """
    client = get_client()
    points = [
        qdrant_models.PointStruct(
            id=str(uuid.uuid4()),
            vector=embedding,
            payload={"text": text, **metadata},
        )
        for text, embedding, metadata in zip(texts, embeddings, metadatas)
    ]
    client.upsert(
        collection_name=QDRANT_COLLECTION,
        points=points,
        wait=True,
    )
    return len(points)


def search(
    query_vector: list[float],
    department_id: str | None = None,
    top_k: int = TOP_K_RESULTS,
    score_threshold: float = SIMILARITY_THRESHOLD,
) -> list[dict]:
    """
    Search for the most similar chunks.

    If `department_id` is provided, filters results to only that department
    using Qdrant's payload filter.

    Returns a list of dicts:
      { "text": str, "score": float, "source": str, "page": ..., ... }
    """
    client = get_client()

    query_filter = None
    if department_id:
        query_filter = qdrant_models.Filter(
            must=[
                qdrant_models.FieldCondition(
                    key="department_id",
                    match=qdrant_models.MatchValue(value=department_id),
                )
            ]
        )

    results = client.search(
        collection_name=QDRANT_COLLECTION,
        query_vector=query_vector,
        query_filter=query_filter,
        limit=top_k,
        score_threshold=score_threshold,
        with_payload=True,
    )

    return [
        {
            "text": hit.payload.get("text", ""),
            "score": hit.score,
            "source": hit.payload.get("source", "Unknown"),
            "chunk_index": hit.payload.get("chunk_index", 0),
            "page": hit.payload.get("page"),
            "department_id": hit.payload.get("department_id"),
        }
        for hit in results
    ]


def list_sources(department_id: str | None = None) -> list[dict]:
    """
    Returns distinct sources (filenames) stored in the collection.
    Optionally filtered by department_id.
    """
    client = get_client()
    scroll_filter = None
    if department_id:
        scroll_filter = qdrant_models.Filter(
            must=[
                qdrant_models.FieldCondition(
                    key="department_id",
                    match=qdrant_models.MatchValue(value=department_id),
                )
            ]
        )

    all_points, _ = client.scroll(
        collection_name=QDRANT_COLLECTION,
        scroll_filter=scroll_filter,
        with_payload=True,
        limit=10_000,
    )

    seen: dict[str, dict] = {}
    for point in all_points:
        src = point.payload.get("source", "Unknown")
        if src not in seen:
            seen[src] = {
                "source": src,
                "department_id": point.payload.get("department_id"),
                "chunk_count": 0,
            }
        seen[src]["chunk_count"] += 1

    return list(seen.values())


def delete_source(source_name: str) -> int:
    """Delete all chunks belonging to a specific source file."""
    client = get_client()
    result = client.delete(
        collection_name=QDRANT_COLLECTION,
        points_selector=qdrant_models.FilterSelector(
            filter=qdrant_models.Filter(
                must=[
                    qdrant_models.FieldCondition(
                        key="source",
                        match=qdrant_models.MatchValue(value=source_name),
                    )
                ]
            )
        ),
        wait=True,
    )
    return getattr(result, "deleted_count", 0)


def get_collection_info() -> dict:
    """Returns basic stats about the collection."""
    client = get_client()
    info = client.get_collection(QDRANT_COLLECTION)
    return {
        "name": QDRANT_COLLECTION,
        "vector_count": info.vectors_count,
        "points_count": info.points_count,
        "status": str(info.status),
    }
