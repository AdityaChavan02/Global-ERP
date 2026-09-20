"""
embedder.py — OpenRouter embedding wrapper via raw OpenAI client.

Produces dense vectors for semantic similarity search using OpenRouter's 
nvidia/llama-nemotron-embed-vl-1b-v2:free model.
"""
from __future__ import annotations

import time
import requests
import logging
from openai import OpenAI

from backend.config import (
    OPENROUTER_API_KEY, OPENROUTER_EMBEDDING_MODEL,
    COHERE_API_KEY, COHERE_MODEL,
    VOYAGE_API_KEY, VOYAGE_MODEL
)

_openrouter_client: OpenAI | None = None
_voyage_client: OpenAI | None = None

logger = logging.getLogger(__name__)

def _get_openrouter_client() -> OpenAI:
    global _openrouter_client
    if _openrouter_client is None:
        if not OPENROUTER_API_KEY or OPENROUTER_API_KEY == "<YOUR_OPENROUTER_API_KEY>":
            raise ValueError("Please provide a valid OPENROUTER_API_KEY in the environment or .env file.")
        _openrouter_client = OpenAI(
            api_key=OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1"
        )
    return _openrouter_client

def _get_voyage_client() -> OpenAI:
    global _voyage_client
    if _voyage_client is None:
        if not VOYAGE_API_KEY or VOYAGE_API_KEY == "YOUR_VOYAGE_API_KEY":
            raise ValueError("Please provide a valid VOYAGE_API_KEY.")
        _voyage_client = OpenAI(
            api_key=VOYAGE_API_KEY,
            base_url="https://api.voyageai.com/v1"
        )
    return _voyage_client

def embed_text(text: str) -> list[float]:
    """Embed a single text string."""
    if not text or not text.strip():
        raise ValueError("Cannot embed an empty string.")

    # Primary: Cohere
    try:
        if not COHERE_API_KEY or COHERE_API_KEY == "YOUR_COHERE_API_KEY":
            raise ValueError("No COHERE_API_KEY")
        response = requests.post(
            "https://api.cohere.ai/v1/embed",
            headers={
                "Authorization": f"Bearer {COHERE_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "texts": [text],
                "model": COHERE_MODEL,
                "input_type": "search_query"
            },
            timeout=10
        )
        response.raise_for_status()
        data = response.json()
        return data["embeddings"][0]
    except Exception as e:
        logger.warning(f"[Embedder] Primary Cohere API failed: {e}. Falling back to Voyage...")

        # Secondary: Voyage
        try:
            client = _get_voyage_client()
            response = client.embeddings.create(
                model=VOYAGE_MODEL,
                input=text,
                encoding_format="float"
            )
            return response.data[0].embedding
        except Exception as e2:
            logger.warning(f"[Embedder] Secondary Voyage API failed: {e2}. Falling back to OpenRouter...")

            # Fallback: OpenRouter
            client = _get_openrouter_client()
            response = client.embeddings.create(
                model=OPENROUTER_EMBEDDING_MODEL,
                input=text,
                encoding_format="float"
            )
            if not response.data:
                raise RuntimeError("Received empty embedding from OpenRouter API.")
            return response.data[0].embedding

def embed_batch(texts: list[str], delay: float = 0.1) -> list[list[float]]:
    """
    Embed a list of texts sequentially or via batch.
    `delay` adds a small sleep between calls if rate-limits are a concern.
    """
    if not texts:
        return []
        
    embeddings = []
    for text in texts:
        embeddings.append(embed_text(text))
        if delay > 0:
            time.sleep(delay)
    return embeddings
