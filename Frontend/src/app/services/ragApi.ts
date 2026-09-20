/**
 * ragApi.ts - Frontend service for the Native Node.js RAG backend.
 */
const RAG_BASE = (import.meta as any).env?.VITE_RAG_API_URL || "/api/rag";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface RAGSource {
  source: string;
  page?: number | string | null;
  score?: number;
  department_id?: string | null;
  chunk_count?: number;
}

export interface RAGChatResponse {
  answer: string;
  sources: string[];
  chunks?: any[];
  query?: string;
  confidence?: "HIGH" | "MEDIUM" | "LOW" | "NOT_FOUND";
  retrieved_chunks?: number;
}

export interface RAGUploadResponse {
  success: boolean;
  filename: string;
  chunk_count: number;
  document_id?: string;
  cloudinary_url?: string;
  message: string;
}

export interface RAGSourcesResponse {
  success: boolean;
  data: string[];
}

export interface RAGStatsResponse {
  success: boolean;
  data: {
    points_count: number;
    status: string;
    vectors_count: number;
    segments_count: number;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// API calls
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Upload a file to the RAG backend for ingestion into the vector store.
 */
export async function uploadDocumentToRAG(
  file: File,
  departmentId?: string
): Promise<RAGUploadResponse> {
  const form = new FormData();
  form.append("file", file);
  if (departmentId) {
    form.append("department_id", departmentId);
  }

  const res = await fetch(`${RAG_BASE}/upload`, { credentials: "same-origin",
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `Upload failed: ${res.status}`);
  }

  const json = await res.json();
  return json.data as RAGUploadResponse;
}

/**
 * Query the RAG pipeline with a natural language question.
 */
export async function queryRAG(
  query: string,
  departmentId?: string,
  topK = 10,
  chatHistory: any[] = [],
  cloudinaryUrl?: string,
  signal?: AbortSignal,
  onChunk?: (chunk: string) => void,
  collectionName?: string
): Promise<RAGChatResponse> {
  const token = typeof window !== "undefined" ? (localStorage.getItem("token") || localStorage.getItem("access_token")) : null;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${RAG_BASE}/query`, {
    method: "POST",
    headers,
    credentials: "same-origin",
    body: JSON.stringify({
      query,
      department_id: departmentId ?? null,
      top_k: topK,
      chat_history: chatHistory,
      cloudinary_url: cloudinaryUrl ?? null,
      collection_name: collectionName ?? null
    }),
    signal
  });

  if (!res.ok) {
    let errDetail = res.statusText;
    try {
      const errJson = await res.json();
      errDetail = errJson.detail || errDetail;
    } catch(e) {}
    throw new Error(errDetail ?? `RAG query failed: ${res.status}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("Response body is not readable");

  const decoder = new TextDecoder();
  let buffer = "";
  let fullAnswer = "";
  let metadata: any = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    
    let newlineIdx;
    while ((newlineIdx = buffer.indexOf('\n\n')) >= 0) {
      const message = buffer.slice(0, newlineIdx).trim();
      buffer = buffer.slice(newlineIdx + 2);

      if (message.startsWith("data: ")) {
        const dataStr = message.slice(6);
        if (dataStr === "[DONE]") continue;

        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.type === "metadata") {
            metadata = parsed.data;
          } else if (parsed.type === "chunk") {
            fullAnswer += parsed.text;
            if (onChunk) onChunk(parsed.text);
          }
        } catch (err) {
          console.warn("Failed to parse chunk", dataStr);
        }
      }
    }
  }

  return {
    answer: fullAnswer,
    sources: metadata?.sources || [],
    confidence: metadata?.confidence || "HIGH",
    chunks: metadata?.pipeline?.vector?.chunks,
  };
}

/**
 * Fetch all ingested document sources.
 */
export async function getRAGSources(): Promise<string[]> {
  const res = await fetch(`${RAG_BASE}/sources`, { credentials: "same-origin",
    method: "GET",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `Failed to fetch RAG sources: ${res.status}`);
  }

  const json = await res.json();
  return (json.data as string[]) || [];
}

/**
 * Fetch vector store stats.
 */
export async function getRAGStats(): Promise<RAGStatsResponse["data"] | null> {
  try {
    const res = await fetch(`${RAG_BASE}/stats`, { credentials: "same-origin",
      method: "GET",
    });
    
    if (!res.ok) return null;
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

/**
 * Check if the RAG backend is online.
 */
export async function checkRAGHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${RAG_BASE}/health`, { credentials: "same-origin", signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}
