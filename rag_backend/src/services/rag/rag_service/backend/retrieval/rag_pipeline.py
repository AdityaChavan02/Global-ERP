"""
rag_pipeline.py — End-to-end RAG query orchestrator via OpenRouter/LangChain.

Flow:
  1. Embed the user's question
  2. Search Qdrant for the top-K most relevant chunks
  3. Build a grounded prompt with those chunks as context
  4. Call OpenRouter (ChatOpenAI) to generate a final answer
  5. Return the answer + sources
"""
from __future__ import annotations

from dataclasses import dataclass, field

from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.messages import SystemMessage, HumanMessage

from backend.config import (
    OPENROUTER_API_KEY, OPENROUTER_GENERATION_MODEL, 
    TOP_K_RESULTS, SIMILARITY_THRESHOLD,
    GROQ_API_KEY, GROQ_MODEL,
    CEREBRAS_API_KEY, CEREBRAS_MODEL
)
from backend.embedding.embedder import embed_text
from backend.retrieval.vector_store import search

_runnable = None

def _get_runnable():
    global _runnable
    if _runnable is None:
        if not OPENROUTER_API_KEY or OPENROUTER_API_KEY == "<YOUR_OPENROUTER_API_KEY>":
            raise ValueError("Please provide a valid OPENROUTER_API_KEY in the environment or .env file.")
            
        openrouter_llm = ChatOpenAI(
            api_key=OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1",
            model=OPENROUTER_GENERATION_MODEL,
            temperature=0.2,
        )
        
        fallbacks = []
        if CEREBRAS_API_KEY and CEREBRAS_API_KEY != "YOUR_CEREBRAS_API_KEY":
            fallbacks.append(ChatOpenAI(
                api_key=CEREBRAS_API_KEY,
                base_url="https://api.cerebras.ai/v1",
                model=CEREBRAS_MODEL,
                temperature=0.2,
            ))
            
        fallbacks.append(openrouter_llm)
            
        if GROQ_API_KEY and GROQ_API_KEY != "YOUR_GROQ_API_KEY":
            primary_llm = ChatOpenAI(
                api_key=GROQ_API_KEY,
                base_url="https://api.groq.com/openai/v1",
                model=GROQ_MODEL,
                temperature=0.2,
            )
            _runnable = primary_llm.with_fallbacks(fallbacks)
        elif len(fallbacks) > 1:
            _runnable = fallbacks[0].with_fallbacks(fallbacks[1:])
        else:
            _runnable = openrouter_llm
            
    return _runnable


@dataclass
class RAGResult:
    answer: str
    sources: list[dict] = field(default_factory=list)
    confidence: str = "MEDIUM"   # HIGH | MEDIUM | LOW | NOT_FOUND
    retrieved_chunks: int = 0


ANTI_HALLUCINATION_SYSTEM = """\
You are a precise, factual AI assistant. Answer the user's question using ONLY the context
provided below. Do not use any external knowledge or make assumptions beyond what is given.

RULES:
1. Only use information explicitly present in the <context> block.
2. If the answer is not in the context, say: "I could not find the answer in the uploaded documents. Please upload the relevant document or contact your administrator."
3. Never fabricate names, numbers, dates, or facts.
4. Cite your sources using the format [Source: <filename>, Page <N>] when quoting.
5. Format your response clearly using markdown — use bullet points and bold for key values.
6. Keep your answer concise and directly relevant to the question.
"""


def run_rag_query(
    query: str,
    department_id: str | None = None,
    top_k: int = TOP_K_RESULTS,
    score_threshold: float = SIMILARITY_THRESHOLD,
) -> RAGResult:
    """
    Full RAG pipeline: embed → retrieve → generate.

    Args:
        query:         The user's natural language question.
        department_id: Optional scope for Qdrant payload filtering.
        top_k:         Number of chunks to retrieve.
        score_threshold: Minimum similarity score for retrieved chunks.

    Returns:
        RAGResult with the generated answer and source metadata.
    """
    # Step 1: Embed the query
    query_vector = embed_text(query)

    # Step 2: Retrieve relevant chunks
    chunks = search(
        query_vector=query_vector,
        department_id=department_id,
        top_k=top_k,
        score_threshold=score_threshold,
    )

    if not chunks:
        return RAGResult(
            answer="I could not find the answer in the uploaded documents. Please upload the relevant document or contact your administrator.",
            sources=[],
            confidence="NOT_FOUND",
            retrieved_chunks=0,
        )

    # Step 3: Build context block
    context_parts: list[str] = []
    for i, chunk in enumerate(chunks, 1):
        page_str = f", Page {chunk['page']}" if chunk.get("page") else ""
        citation = f"[Source: {chunk['source']}{page_str}]"
        context_parts.append(f"{citation}\n{chunk['text']}")

    context_block = "\n\n---\n\n".join(context_parts)

    # Step 4: Generate answer
    user_prompt = f"""<context>
{context_block}
</context>

User question: {query}"""

    runnable = _get_runnable()
    
    messages = [
        SystemMessage(content=ANTI_HALLUCINATION_SYSTEM),
        HumanMessage(content=user_prompt)
    ]
    
    response = runnable.invoke(messages)
    answer = response.content or "Unable to generate an answer."

    # Step 5: Extract unique sources
    seen_sources: set[str] = set()
    unique_sources: list[dict] = []
    for chunk in chunks:
        key = f"{chunk['source']}:{chunk.get('page', '')}"
        if key not in seen_sources:
            seen_sources.add(key)
            unique_sources.append({
                "source": chunk["source"],
                "page": chunk.get("page"),
                "score": round(chunk["score"], 4),
            })

    # Infer confidence from top score
    top_score = chunks[0]["score"] if chunks else 0
    if top_score >= 0.75:
        confidence = "HIGH"
    elif top_score >= 0.55:
        confidence = "MEDIUM"
    else:
        confidence = "LOW"

    return RAGResult(
        answer=answer,
        sources=unique_sources,
        confidence=confidence,
        retrieved_chunks=len(chunks),
    )
