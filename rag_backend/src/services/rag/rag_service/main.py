"""Entry point — launches the FastAPI RAG server using uvicorn."""
import sys
import os

# Add the rag/ directory to Python path so `backend` package is importable
sys.path.insert(0, os.path.dirname(__file__))

import uvicorn
from backend.config import HOST, PORT, RELOAD

if __name__ == "__main__":
    uvicorn.run(
        "backend.api.app:app",
        host=HOST,
        port=PORT,
        reload=RELOAD,
        reload_dirs=[os.path.dirname(__file__)] if RELOAD else None,
    )
