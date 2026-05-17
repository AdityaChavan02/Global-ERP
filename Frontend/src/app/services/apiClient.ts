/* src/app/services/apiClient.ts */
export const API_BASE = '/api';

export async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers ?? {}),
  };

  const fetchOptions: RequestInit = {
    ...options,
    headers,
    credentials: 'same-origin', // Send cookies with requests
  };

  let response = await fetch(`${API_BASE}${url}`, fetchOptions);

  if (response.status === 401 && url !== '/refresh' && url !== '/login') {
    // Try to refresh token
    const refreshRes = await fetch(`${API_BASE}/refresh`, { method: 'POST', credentials: 'same-origin' });
    if (refreshRes.ok) {
      // Retry original request
      response = await fetch(`${API_BASE}${url}`, fetchOptions);
    } else {
      localStorage.removeItem('user');
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      }
    }
  }

  const data = await response.json();
  if (!response.ok) {
    const err = data?.message ?? response.statusText;
    throw new Error(err);
  }
  return data as T;
}
