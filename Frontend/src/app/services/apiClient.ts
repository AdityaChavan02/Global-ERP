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

// Export vendor-related APIs
export const vendorRegistrationApi = {
  submitRegistration: (formData: any) => request('/export/vendor/registration', { method: 'POST', body: JSON.stringify(formData) }),
};

export const exportHeadApi = {
  getPendingSubmissions: (params: { limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/export/vendor/submissions${query}`);
  },
  getSubmissionDetail: (submissionId: string) => request(`/export/vendor/submissions/${submissionId}`),
  getRejectedSubmissions: (params: { limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/export/vendor/submissions/rejected${query}`);
  },
  approve: (submissionId: string, remarks?: string) => request(`/export/vendor/submissions/${submissionId}/approve`, { method: 'PATCH', body: JSON.stringify({ remarks }) }),
  reject: (submissionId: string, remarks: string) => request(`/export/vendor/submissions/${submissionId}/reject`, { method: 'PATCH', body: JSON.stringify({ remarks }) }),
  getVendorMaster: (params: { search?: string; mode?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.mode) qs.set('mode', params.mode);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/export/vendor${query}`);
  },
  createInquiryPackage: (data: { packageId: string; selectedForms: string[]; vendors: Array<{ vendorId?: string; vendorName: string; vendorEmail: string; link: string }> }) =>
    request('/export/inquiry-packages', { method: 'POST', body: JSON.stringify(data) }),
  getInquiryPackages: () => request('/export/inquiry-packages'),
};
