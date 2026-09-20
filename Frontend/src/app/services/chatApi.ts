import { request } from "./apiClient";

export interface ChatMessage {
  id: number;
  session_id: number;
  role: "user" | "assistant" | "system" | "tool";
  content: Record<string, any>;
  created_at: string;
}

export interface ChatSession {
  id: number;
  user_id: number;
  department_id?: string;
  title?: string;
  status: "active" | "closed" | "archived";
  started_at: string;
  ended_at?: string;
  created_at: string;
  updated_at: string;
  messages?: ChatMessage[];
}

// Create a new chat session
export const createChatSession = async (
  user_id: number,
  department_id?: string,
  title?: string
): Promise<ChatSession> => {
  return request<ChatSession>("/chat/sessions", {
    method: "POST",
    body: JSON.stringify({
      user_id,
      department_id,
      title,
    }),
  });
};

// Get all chat sessions for a user
export const getUserChatSessions = async (
  user_id: number
): Promise<ChatSession[]> => {
  return request<ChatSession[]>(`/chat/sessions/user/${user_id}`);
};

// Get a specific chat session with all messages
export const getChatSession = async (session_id: number): Promise<ChatSession> => {
  return request<ChatSession>(`/chat/sessions/${session_id}`);
};

// Add a message to a chat session
export const addMessage = async (
  session_id: number,
  role: "user" | "assistant" | "system" | "tool",
  content: string | Record<string, any>
): Promise<ChatMessage> => {
  return request<ChatMessage>("/chat/messages", {
    method: "POST",
    body: JSON.stringify({
      session_id,
      role,
      content,
    }),
  });
};

// Update chat session (title or status)
export const updateChatSession = async (
  session_id: number,
  update: { title?: string; status?: "active" | "closed" | "archived" }
): Promise<ChatSession> => {
  return request<ChatSession>(`/chat/sessions/${session_id}`, {
    method: "PUT",
    body: JSON.stringify(update),
  });
};

// Close a chat session
export const closeChatSession = async (session_id: number): Promise<ChatSession> => {
  return request<ChatSession>(`/chat/sessions/${session_id}/close`, {
    method: "PUT",
  });
};

// Delete a chat session
export const deleteChatSession = async (session_id: number): Promise<void> => {
  await request<void>(`/chat/sessions/${session_id}`, {
    method: "DELETE",
  });
};

// Get chat history for a department
export const getDepartmentChatHistory = async (
  department_id: string
): Promise<ChatSession[]> => {
  return request<ChatSession[]>(`/chat/department/${department_id}/history`);
};
