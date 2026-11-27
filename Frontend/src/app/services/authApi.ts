/* src/app/services/authApi.ts */
import { request } from './apiClient';

export interface LoginResponse {
  message: string;
  redirect_to?: string;
  user: {
    id: number;
    employee_id: string;
    department_id: string;
    role: string;
    is_ceo: boolean;
    email: string;
    name: string;
    photo: string | null;
    /** true right after a temp password (new login, or a forced reset) -
     *  the app must route straight to "set a new password" before anything
     *  else, not to the normal post-login destination. */
    must_change_password: boolean;
  };
}

export function login(email: string, password: string, directorName?: string): Promise<LoginResponse> {
  return request<LoginResponse>('/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, ...(directorName ? { directorName } : {}) }),
  });
}

export function logout(): Promise<{ message: string }> {
  return request<{ message: string }>('/logout', { method: 'POST' });
}

export interface TestResponse {
  message: string;
}

export function ping(): Promise<TestResponse> {
  return request<TestResponse>('/test');
}

// ── Account credential lifecycle ─────────────────────────────────────────

/** Authenticated: the first-login (or voluntary) password change. */
export function setNewPassword(newPassword: string): Promise<{ message: string }> {
  return request<{ message: string }>('/set-new-password', {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

/** Public: always resolves (never reveals whether the email has a login). */
export function forgotPassword(email: string): Promise<{ message: string }> {
  return request<{ message: string }>('/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function verifyResetCode(email: string, code: string): Promise<{ message: string }> {
  return request<{ message: string }>('/verify-reset-code', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
}

export function resetPassword(email: string, code: string, newPassword: string): Promise<{ message: string }> {
  return request<{ message: string }>('/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, code, newPassword }),
  });
}
