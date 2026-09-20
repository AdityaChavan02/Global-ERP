"""
debug_index.py — Inspect what's currently stored in Qdrant.

Usage: python debug_index.py
"""
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from backend.retrieval.vector_store import get_collection_info, list_sources, get_client
from backend.config import QDRANT_COLLECTION


def debug():
    print("=" * 60)
    print("VaultRAG Index Inspector")
    print("=" * 60)

    try:
        info = get_collection_info()
        print(f"\nCollection : {info['name']}")
        print(f"Status     : {info['status']}")
        print(f"Vectors    : {info['vector_count']}")
        print(f"Points     : {info['points_count']}")
    except Exception as e:
        print(f"Could not connect to Qdrant: {e}")
        return

    print("\nIngested Documents:")
    print("-" * 40)
    sources = list_sources()
    if not sources:
        print("  (none)")
    else:
        for src in sources:
            dept = src.get('department_id') or 'global'
            print(f"  [{dept}] {src['source']}  ({src['chunk_count']} chunks)")

    print("\nSample Points (first 3):")
    print("-" * 40)
    client = get_client()
    points, _ = client.scroll(
        collection_name=QDRANT_COLLECTION,
        limit=3,
        with_payload=True,
        with_vectors=False,
    )
    for p in points:
        text_preview = (p.payload.get("text") or "")[:120].replace("\n", " ")
        print(f"  ID: {p.id}")
        print(f"  Source: {p.payload.get('source')} | Page: {p.payload.get('page')}")
        print(f"  Text: {text_preview}...")
        print()


if __name__ == "__main__":
    debug()
