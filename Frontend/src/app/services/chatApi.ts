/* src/app/services/chatApi.ts */
import { request } from './apiClient';

// ──────────────────────────────────────────────────────────────────────────────
// TYPES
// ──────────────────────────────────────────────────────────────────────────────

export interface TextBlock {
  type: 'text';
  data: string;
}

export interface TableBlock {
  type: 'table';
  data: {
    headers: string[];
    rows: string[][];
  };
}

export interface ImageBlock {
  type: 'image';
  url: string;
}

export type ContentBlock = TextBlock | TableBlock | ImageBlock;

export interface MessageContent {
  type: string;
  content: ContentBlock[];
}

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface Message {
  id: number;
  session_id: number;
  role: MessageRole;
  content: MessageContent;
  created_at: string;
}

export interface ChatSession {
  id: number;
  title: string;
  status: 'active' | 'closed' | 'archived';
  created_at: string;
  updated_at: string;
  department_id?: string | null;
  started_at: string;
  ended_at?: string | null;
}

// ──────────────────────────────────────────────────────────────────────────────
// API FUNCTIONS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Create a new chat session
 * @param payload - { title?: string, department_id?: string }
 * @returns Created ChatSession
 */
export async function createChatSession(payload: {
  title?: string;
  department_id?: string;
}): Promise<{ message: string; session: ChatSession }> {
  return request('/chat/sessions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * List all chat sessions for the logged-in user
 * @returns Array of ChatSession
 */
export async function getChatSessions(): Promise<{ message: string; sessions: ChatSession[] }> {
  return request('/chat/sessions', {
    method: 'GET',
  });
}

/**
 * Get all messages in a specific session
 * @param sessionId - Chat session ID
 * @returns Array of Message
 */
export async function getChatMessages(sessionId: number): Promise<{ message: string; messages: Message[] }> {
  return request(`/chat/sessions/${sessionId}/messages`, {
    method: 'GET',
  });
}

/**
 * Create/save a message in a chat session
 * @param sessionId - Chat session ID
 * @param payload - { role: MessageRole, content: MessageContent }
 * @returns Created Message
 */
export async function createChatMessage(
  sessionId: number,
  payload: {
    role: MessageRole;
    content: MessageContent;
  }
): Promise<{ message: string; data: Message }> {
  return request(`/chat/sessions/${sessionId}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Update a chat session (status, title)
 * @param sessionId - Chat session ID
 * @param payload - { status?: 'active'|'closed'|'archived', title?: string }
 * @returns Updated ChatSession
 */
export async function updateChatSession(
  sessionId: number,
  payload: {
    status?: 'active' | 'closed' | 'archived';
    title?: string;
  }
): Promise<{ message: string; session: ChatSession }> {
  return request(`/chat/sessions/${sessionId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Delete a chat session
 * @param sessionId - Chat session ID
 * @returns Success message
 */
export async function deleteChatSession(sessionId: number): Promise<{ message: string }> {
  return request(`/chat/sessions/${sessionId}`, {
    method: 'DELETE',
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// HELPER FUNCTIONS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Create a message content object for text
 */
export function createTextContent(text: string): MessageContent {
  return {
    type: 'user_message',
    content: [{ type: 'text', data: text }],
  };
}

/**
 * Create a message content object for table data
 */
export function createTableContent(
  headers: string[],
  rows: string[][],
  introText?: string
): MessageContent {
  const blocks: ContentBlock[] = [];
  if (introText) {
    blocks.push({ type: 'text', data: introText });
  }
  blocks.push({
    type: 'table',
    data: { headers, rows },
  });
  return {
    type: 'assistant_response',
    content: blocks,
  };
}

/**
 * Create a message content object for image
 */
export function createImageContent(imageUrl: string, captionText?: string): MessageContent {
  const blocks: ContentBlock[] = [];
  if (captionText) {
    blocks.push({ type: 'text', data: captionText });
  }
  blocks.push({
    type: 'image',
    url: imageUrl,
  });
  return {
    type: 'assistant_response',
    content: blocks,
  };
}
