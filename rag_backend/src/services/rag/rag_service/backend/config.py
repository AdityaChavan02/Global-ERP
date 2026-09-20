import os
from dotenv import load_dotenv, find_dotenv

# Use find_dotenv() to recursively search upwards for the .env file
# (This ensures it finds rag_backend/.env since we deleted the inner one)
load_dotenv(find_dotenv())

# ── OpenRouter ──────────────────────────────────────────────────────────────
OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_GENERATION_MODEL: str = os.getenv("OPENROUTER_GENERATION_MODEL", "nvidia/nemotron-3-super-120b-a12b:free")
OPENROUTER_EMBEDDING_MODEL: str = os.getenv("OPENROUTER_EMBEDDING_MODEL", "nvidia/llama-nemotron-embed-vl-1b-v2:free")

# ── Generation Fallbacks ─────────────────────────────────────────────────────
GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
CEREBRAS_API_KEY: str = os.getenv("CEREBRAS_API_KEY", "")
CEREBRAS_MODEL: str = os.getenv("CEREBRAS_MODEL", "gpt-oss-120b")

# ── Embedding Fallbacks ──────────────────────────────────────────────────────
COHERE_API_KEY: str = os.getenv("COHERE_API_KEY", "")
COHERE_MODEL: str = os.getenv("COHERE_MODEL", "embed-english-v3.0")
VOYAGE_API_KEY: str = os.getenv("VOYAGE_API_KEY", "")
VOYAGE_MODEL: str = os.getenv("VOYAGE_MODEL", "voyage-3")

# ── Qdrant ───────────────────────────────────────────────────────────────────
# Local embedded mode by default (no Docker). Set QDRANT_URL to use a remote instance.
QDRANT_URL: str | None = os.getenv("QDRANT_URL", "http://localhost:6333")
QDRANT_API_KEY: str | None = os.getenv("QDRANT_API_KEY", "")
QDRANT_LOCAL_PATH: str = os.getenv("QDRANT_LOCAL_PATH", "./data/qdrant_db")
QDRANT_COLLECTION: str = os.getenv("QDRANT_COLLECTION", "vault_rag_openrouter")
EMBEDDING_DIMENSION: int = 2048  # nvidia/llama-nemotron-embed-vl-1b-v2 output dimension

# ── Cloudinary (optional) ────────────────────────────────────────────────────
CLOUDINARY_CLOUD_NAME: str | None = os.getenv("CLOUDINARY_CLOUD_NAME")
CLOUDINARY_API_KEY: str | None = os.getenv("CLOUDINARY_API_KEY")
CLOUDINARY_API_SECRET: str | None = os.getenv("CLOUDINARY_API_SECRET")
CLOUDINARY_ENABLED: bool = all(
    [CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET]
)

# ── Upload ────────────────────────────────────────────────────────────────────
UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "./data/uploads")
MAX_UPLOAD_SIZE_MB: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "50"))

# ── Chunking ──────────────────────────────────────────────────────────────────
CHUNK_SIZE: int = int(os.getenv("CHUNK_SIZE", "800"))        # characters per chunk
CHUNK_OVERLAP: int = int(os.getenv("CHUNK_OVERLAP", "150"))  # overlap between chunks

# ── Retrieval ─────────────────────────────────────────────────────────────────
TOP_K_RESULTS: int = int(os.getenv("TOP_K_RESULTS", "5"))
SIMILARITY_THRESHOLD: float = float(os.getenv("SIMILARITY_THRESHOLD", "0.35"))

# ── Server ─────────────────────────────────────────────────────────────────────
HOST: str = os.getenv("RAG_HOST", "0.0.0.0")
PORT: int = int(os.getenv("RAG_PORT", "8000"))
RELOAD: bool = os.getenv("RAG_RELOAD", "true").lower() == "true"
