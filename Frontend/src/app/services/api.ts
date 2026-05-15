/* src/app/services/api.ts */

/**
 * Centralized API service for the Global-ERP frontend.
 * Uses the Vite dev server proxy (configured in vite.config.ts) to route
 * all requests beginning with `/api` to the backend container.
 *
 * The functions return the parsed JSON response and throw on HTTP errors.
 */

const API_BASE = '/api'; // Vite proxy forwards to the backend

/** Helper to perform fetch with JSON handling */
async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    ...options,
  });

  const data = await response.json();
  if (!response.ok) {
    // Attach server error message if present
    const err = data?.message ?? response.statusText;
    throw new Error(err);
  }
  return data as T;
}

/** Login endpoint */
export interface LoginResponse {
  message: string;
  user: { 
    id: number;
    employee_id: string;
    department_id: string;
    email: string; 
    name: string;
  };
}
export function login(email: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>('/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

/** Test endpoint to verify backend connectivity */
export interface TestResponse {
  message: string;
}
export function ping(): Promise<TestResponse> {
  return request<TestResponse>('/test');
}

/** Example of a protected resource call – replace with real routes */
export interface ChatMessage {
  id: number;
  text: string;
  sender: 'user' | 'bot';
  timestamp: string;
}
export function fetchChatHistory(): Promise<ChatMessage[]> {
  return request<ChatMessage[]>('/chat/history');
}

/** Personalization endpoints */
export interface PersonalizationData {
  id?: number;
  user_id: number;
  base_style: string;
  warm: string;
  enthusiastic: string;
  headers_and_lists: string;
  emoji: string;
  fast_answers: boolean;
  custom_instructions: string;
  nickname: string;
  occupation: string;
  more_about_me: string;
  save_memories: boolean;
  reference_history: boolean;
}

export function getPersonalization(userId: number): Promise<PersonalizationData> {
  return request<PersonalizationData>(`/personalization/${userId}`);
}

export function updatePersonalization(userId: number, data: Partial<PersonalizationData>): Promise<PersonalizationData> {
  return request<PersonalizationData>(`/personalization/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

/** Exported object for convenience if you prefer import * as api */
export const api = {
  login,
  ping,
  fetchChatHistory,
  getPersonalization,
  updatePersonalization,
};
