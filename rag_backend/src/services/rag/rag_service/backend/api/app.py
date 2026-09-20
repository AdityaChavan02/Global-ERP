"""
app.py — FastAPI application with all HTTP routes.

Endpoints:
  POST /upload      Upload and ingest a document
  POST /chat        Query the RAG pipeline
  GET  /sources     List all ingested documents
  DELETE /sources/{name}  Remove a document from the index
  GET  /health      Health check
  GET  /stats       Collection statistics
"""
from __future__ import annotations

import os
import asyncio
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, UploadFile, Form, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from backend.config import UPLOAD_DIR, CLOUDINARY_ENABLED, MAX_UPLOAD_SIZE_MB
from backend.chunking.chunker import chunk_document
from backend.embedding.embedder import embed_batch
from backend.retrieval.vector_store import (
    upsert_chunks,
    search,
    list_sources,
    delete_source,
    get_collection_info,
)
from backend.retrieval.rag_pipeline import run_rag_query

# ── Cloudinary (optional) ────────────────────────────────────────────────────
if CLOUDINARY_ENABLED:
    import cloudinary
    import cloudinary.uploader
    from backend.config import CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
    cloudinary.config(
        cloud_name=CLOUDINARY_CLOUD_NAME,
        api_key=CLOUDINARY_API_KEY,
        api_secret=CLOUDINARY_API_SECRET,
        secure=True,
    )

# ── Ensure upload directory exists ───────────────────────────────────────────
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="VaultRAG API",
    description="Retrieval-Augmented Generation over your documents",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Pydantic models ───────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    query: str
    department_id: Optional[str] = None
    top_k: Optional[int] = 5


class ChatResponse(BaseModel):
    answer: str
    sources: list[dict]
    confidence: str
    retrieved_chunks: int


class UploadResponse(BaseModel):
    success: bool
    filename: str
    chunk_count: int
    document_id: Optional[str] = None
    cloudinary_url: Optional[str] = None
    message: str


# ── Background task: ingest document ─────────────────────────────────────────

async def _ingest_document(
    file_path: str,
    department_id: str | None,
    result_store: dict,
    key: str,
) -> None:
    """
    Runs in a FastAPI BackgroundTask.
    Chunks the document, embeds all chunks, upserts into Qdrant.
    """
    try:
        loop = asyncio.get_event_loop()
        # Run CPU-bound chunking in thread pool
        chunks = await loop.run_in_executor(
            None, lambda: chunk_document(file_path, department_id=department_id)
        )

        if not chunks:
            result_store[key] = {"error": "No text could be extracted from the document."}
            return

        texts = [c.text for c in chunks]
        metadatas = [c.metadata for c in chunks]

        # Embed all chunks (sequential with delay to avoid rate limits)
        embeddings = await loop.run_in_executor(
            None, lambda: embed_batch(texts, delay=0.08)
        )

        count = upsert_chunks(texts, embeddings, metadatas)
        result_store[key] = {"chunk_count": count, "success": True}

    except Exception as exc:
        result_store[key] = {"error": str(exc), "success": False}


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "service": "VaultRAG"}


@app.get("/stats")
async def stats():
    try:
        info = get_collection_info()
        return {"success": True, "collection": info}
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/upload", response_model=UploadResponse)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    department_id: Optional[str] = Form(None),
):
    """Upload a document and ingest it into the vector store."""
    # Validate file size
    file_bytes = await file.read()
    size_mb = len(file_bytes) / (1024 * 1024)
    if size_mb > MAX_UPLOAD_SIZE_MB:
        raise HTTPException(
            status_code=413,
            detail=f"File too large: {size_mb:.1f} MB. Maximum allowed: {MAX_UPLOAD_SIZE_MB} MB"
        )

    # Validate extension
    allowed_exts = {".pdf", ".docx", ".doc", ".txt", ".md", ".xlsx", ".xls", ".csv"}
    ext = Path(file.filename or "").suffix.lower()
    if ext not in allowed_exts:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file type: {ext}. Allowed: {', '.join(sorted(allowed_exts))}"
        )

    # Save file locally
    safe_name = Path(file.filename or "upload").name
    local_path = os.path.join(UPLOAD_DIR, safe_name)
    with open(local_path, "wb") as f:
        f.write(file_bytes)

    # Optional: push to Cloudinary
    cloudinary_url: str | None = None
    if CLOUDINARY_ENABLED:
        try:
            import cloudinary.uploader
            result = cloudinary.uploader.upload(
                local_path,
                resource_type="raw",
                folder="vault_rag",
                public_id=safe_name,
            )
            cloudinary_url = result.get("secure_url")
        except Exception:
            pass  # Cloudinary upload failure is non-fatal

    # Ingest synchronously (simpler, works for most file sizes)
    try:
        chunks = chunk_document(local_path, department_id=department_id)
        if not chunks:
            raise HTTPException(status_code=422, detail="No text could be extracted from this document.")

        texts = [c.text for c in chunks]
        metadatas = [c.metadata for c in chunks]
        embeddings = embed_batch(texts, delay=0.05)
        count = upsert_chunks(texts, embeddings, metadatas)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {exc}")

    return UploadResponse(
        success=True,
        filename=safe_name,
        chunk_count=count,
        cloudinary_url=cloudinary_url,
        message=f"Successfully processed '{safe_name}' into {count} searchable chunks.",
    )


@app.post("/chat", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
):
    """Query the RAG pipeline with a natural language question."""
    if not request.query or not request.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    try:
        result = run_rag_query(
            query=request.query.strip(),
            department_id=request.department_id,
            top_k=min(request.top_k or 5, 20),
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"RAG pipeline error: {exc}")

    return ChatResponse(
        answer=result.answer,
        sources=result.sources,
        confidence=result.confidence,
        retrieved_chunks=result.retrieved_chunks,
    )


@app.get("/sources")
async def get_sources(department_id: Optional[str] = None):
    """List all ingested document sources."""
    try:
        sources = list_sources(department_id=department_id)
        return {"success": True, "sources": sources, "total": len(sources)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.delete("/sources/{source_name}")
async def remove_source(source_name: str):
    """Remove a document from the vector index."""
    try:
        deleted = delete_source(source_name)
        return {"success": True, "source": source_name, "message": f"Removed '{source_name}' from the index."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
