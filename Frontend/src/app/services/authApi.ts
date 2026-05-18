/* src/app/services/authApi.ts */
import { request } from './apiClient';

export interface LoginResponse {
  message: string;
  user: { 
    id: number;
    employee_id: string;
    department_id: string;
    department_name?: string | null;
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

export function logout(): Promise<{message: string}> {
  return request<{message: string}>('/logout', { method: 'POST' });
}

export interface TestResponse {
  message: string;
}

export function ping(): Promise<TestResponse> {
  return request<TestResponse>('/test');
}
