"""
chunker.py — Document text extraction and intelligent sliding-window chunking.

Supported formats:
  - PDF  (.pdf)  via PyMuPDF (fitz) — page-by-page extraction
  - DOCX (.docx) via python-docx — paragraph-level extraction
  - TXT / MD / CSV (.txt, .md, .csv) — plain text
  - XLSX (.xlsx, .xls) via openpyxl — sheet rows as pipe-separated text

Each TextChunk carries:
  - text         : the chunk content
  - metadata dict:
      source       : original filename
      chunk_index  : sequential position across the whole document
      page         : page number (PDF) or sheet name (XLSX), if applicable
      department_id: optional payload tag for Qdrant filtering
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterator

from backend.config import CHUNK_SIZE, CHUNK_OVERLAP


@dataclass
class TextChunk:
    text: str
    metadata: dict = field(default_factory=dict)


# ─────────────────────────────────────────────────────────────────────────────
# Sliding-window splitter
# ─────────────────────────────────────────────────────────────────────────────

def _sliding_window_split(text: str, chunk_size: int, overlap: int) -> list[str]:
    """
    Splits text into overlapping windows, preferring natural break points:
    paragraph → sentence → word boundary — in that order.
    """
    text = re.sub(r"\n{3,}", "\n\n", text.strip())

    if not text:
        return []
    if len(text) <= chunk_size:
        return [text]

    chunks: list[str] = []
    start = 0

    while start < len(text):
        end = start + chunk_size

        if end >= len(text):
            piece = text[start:].strip()
            if piece:
                chunks.append(piece)
            break

        # Try natural break points from best to worst
        boundary = -1
        for sep in ["\n\n", ".\n", ". ", "\n", " "]:
            pos = text.rfind(sep, start, end)
            if pos > start:
                boundary = pos + len(sep)
                break

        if boundary == -1:
            boundary = end  # hard cut — no natural boundary found

        piece = text[start:boundary].strip()
        if piece:
            chunks.append(piece)

        start = max(start + 1, boundary - overlap)

    return chunks


# ─────────────────────────────────────────────────────────────────────────────
# Format-specific text extractors
# ─────────────────────────────────────────────────────────────────────────────

def _extract_pdf(path: str) -> Iterator[tuple[str, dict]]:
    """Page-by-page PDF extraction using PyMuPDF."""
    try:
        import fitz  # PyMuPDF
    except ImportError:
        raise RuntimeError("PyMuPDF is not installed. Run: pip install pymupdf")

    doc = fitz.open(path)
    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text").strip()
        if text:
            yield text, {"page": page_num}
    doc.close()


def _extract_docx(path: str) -> Iterator[tuple[str, dict]]:
    """Full-document DOCX extraction via python-docx."""
    try:
        from docx import Document
    except ImportError:
        raise RuntimeError("python-docx is not installed. Run: pip install python-docx")

    doc = Document(path)
    paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    if paragraphs:
        yield "\n\n".join(paragraphs), {}


def _extract_txt(path: str) -> Iterator[tuple[str, dict]]:
    """Plain-text extraction (TXT, MD, CSV)."""
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        content = f.read().strip()
    if content:
        yield content, {}


def _extract_xlsx(path: str) -> Iterator[tuple[str, dict]]:
    """Sheet-by-sheet XLSX extraction — each row becomes a pipe-separated line."""
    try:
        import openpyxl
    except ImportError:
        raise RuntimeError("openpyxl is not installed. Run: pip install openpyxl")

    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows: list[str] = []
        for row in ws.iter_rows(values_only=True):
            row_text = " | ".join(str(c) if c is not None else "" for c in row)
            if row_text.strip(" |"):
                rows.append(row_text)
        if rows:
            yield "\n".join(rows), {"page": sheet_name}
    wb.close()


# ─────────────────────────────────────────────────────────────────────────────
# Extension → extractor mapping
# ─────────────────────────────────────────────────────────────────────────────

_EXTRACTORS: dict[str, callable] = {
    ".pdf": _extract_pdf,
    ".docx": _extract_docx,
    ".doc": _extract_docx,
    ".txt": _extract_txt,
    ".md": _extract_txt,
    ".xlsx": _extract_xlsx,
    ".xls": _extract_xlsx,
    ".csv": _extract_txt,
}


# ─────────────────────────────────────────────────────────────────────────────
# Public API
# ─────────────────────────────────────────────────────────────────────────────

def chunk_document(
    file_path: str,
    department_id: str | None = None,
    chunk_size: int = CHUNK_SIZE,
    overlap: int = CHUNK_OVERLAP,
) -> list[TextChunk]:
    """
    Extract text from a document and split it into overlapping TextChunks.

    Args:
        file_path:     Absolute or relative path to the document file.
        department_id: Optional department tag stored in each chunk's metadata
                       for Qdrant payload filtering.
        chunk_size:    Maximum characters per chunk (default from config).
        overlap:       Overlap characters between adjacent chunks.

    Returns:
        List of TextChunk objects ready for embedding.

    Raises:
        ValueError: If the file extension is not supported.
        RuntimeError: If a required parsing library is not installed.
    """
    path = Path(file_path)
    ext = path.suffix.lower()
    source_name = path.name

    extractor = _EXTRACTORS.get(ext)
    if extractor is None:
        supported = ", ".join(sorted(_EXTRACTORS))
        raise ValueError(
            f"Unsupported file type '{ext}'. Supported formats: {supported}"
        )

    chunks: list[TextChunk] = []
    chunk_index = 0

    for raw_text, page_meta in extractor(str(path)):
        for piece in _sliding_window_split(raw_text, chunk_size, overlap):
            metadata: dict = {
                "source": source_name,
                "chunk_index": chunk_index,
                **page_meta,
            }
            if department_id:
                metadata["department_id"] = department_id

            chunks.append(TextChunk(text=piece, metadata=metadata))
            chunk_index += 1

    return chunks
