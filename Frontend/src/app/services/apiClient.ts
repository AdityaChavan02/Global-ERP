/* src/app/services/apiClient.ts */
export const API_BASE = '/api';

/** Generic shaped response from every backend endpoint */
export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  total?: number;
}

// The refresh token rotates on every /refresh (old one is deleted). When the
// 15-minute access token expires while the app is active, a burst of requests
// all 401 at once - without this single-flight guard they each POST /refresh,
// the first rotates the token, the rest send the now-dead token, get 401, and
// the user is logged out mid-session. Coalesce them onto one refresh call.
let refreshInFlight: Promise<boolean> | null = null;

export function refreshOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetchResilient(`${API_BASE}/refresh`, { method: 'POST', credentials: 'same-origin' }, true)
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

/**
 * Structural sharing: when a read comes back with the same data as last time, hand back the very same objects, and where
 * only one record changed, keep every other record as it was. Screens then see "nothing changed" for everything but the
 * one changed row, so only that row is redrawn.
 */
function share(prev: any, next: any): any {
  if (prev === next) return prev;
  if (Array.isArray(prev) && Array.isArray(next)) {
    let same = prev.length === next.length;
    const out = next.map((n, i) => {
      const v = i < prev.length ? share(prev[i], n) : n;
      if (v !== prev[i]) same = false;
      return v;
    });
    return same ? prev : out;
  }
  if (prev && next && typeof prev === "object" && typeof next === "object" && !Array.isArray(prev) && !Array.isArray(next)) {
    const pk = Object.keys(prev), nk = Object.keys(next);
    let same = pk.length === nk.length;
    const out: Record<string, any> = {};
    for (const k of nk) {
      const v = k in prev ? share(prev[k], next[k]) : next[k];
      if (v !== prev[k]) same = false;
      out[k] = v;
    }
    return same ? prev : out;
  }
  return next;
}
const lastRead = new Map<string, any>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch that rides out a transient network failure. `fetch` rejects (with a
 * TypeError) only for network-level problems - offline, DNS, a dropped
 * connection, a backend that is cold-starting - never for an HTTP error,
 * which is always a resolved Response. Those are exactly the cases a short
 * retry recovers from; a hosting cold start can take 20-40s.
 *
 * Only used where a blind retry is safe: GET/HEAD, and the auth endpoints
 * (a re-sent /login or /refresh is harmless). On final failure it throws a
 * message a user can read instead of the raw "Failed to fetch".
 */
/** A request that has gone quiet is given up on, so a screen is never left waiting for ever. Cold starts take up to ~40s. */
const GET_TIMEOUT_MS = 45_000;
const WRITE_TIMEOUT_MS = 90_000;

async function fetchResilient(input: string, init: RequestInit, retry: boolean): Promise<Response> {
  const attempts = retry ? 4 : 1;
  for (let i = 0; i < attempts; i++) {
    try {
      if (init.signal) return await fetch(input, init); // the caller manages its own cancelling
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), retry ? GET_TIMEOUT_MS : WRITE_TIMEOUT_MS);
      try {
        return await fetch(input, { ...init, signal: stop.signal });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      // A request we gave up on has already waited 45 s: try once more, not three times.
      const stalled = err instanceof DOMException && err.name === "AbortError";
      if (i === attempts - 1 || (stalled && i >= 1)) {
        throw new Error("We couldn't connect just now. Please check your internet and try again.", { cause: err });
      }
      await sleep([600, 1500, 3500][i] ?? 3500);
    }
  }
  // unreachable
  throw new Error("We couldn't connect just now. Please check your internet and try again.");
}

export async function request<T = ApiResponse>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers ?? {}),
  };

  const fetchOptions: RequestInit = {
    ...options,
    headers,
    credentials: 'same-origin',
  };

  const method = (options.method ?? 'GET').toUpperCase();
  // A blind retry is safe for reads and for the auth endpoints (a re-sent
  // /login or /refresh does no harm); a mutating call is not retried so a
  // flaky network can't double-submit it.
  const retry = method === 'GET' || method === 'HEAD' || url === '/login' || url === '/refresh';

  let response = await fetchResilient(`${API_BASE}${url}`, fetchOptions, retry);

  if (response.status === 401 && url !== '/refresh' && url !== '/login' && !url.startsWith('/pin/sign-in')) {
    const ok = await refreshOnce();
    if (ok) {
      response = await fetchResilient(`${API_BASE}${url}`, fetchOptions, retry);
    } else {
      localStorage.removeItem('user');
      if (window.location.pathname !== '/') {
        // Cover the page and leave: no half-loaded screen and no error messages on the way to sign-in.
        document.documentElement.classList.add('app-away');
        window.location.replace('/');
        return new Promise<T>(() => undefined);
      }
    }
  }

  let data: any = {};
  const text = await response.text();
  try {
    data = text ? JSON.parse(text) : {};
  } catch (e) {
    if (!response.ok) {
      throw new Error(`Server error (${response.status}): ${response.statusText || 'Unavailable'}`);
    }
  }

  if (!response.ok) {
    const err = data?.error ?? data?.message ?? `Server error (${response.status}): ${response.statusText || 'Unavailable'}`;
    throw new Error(err);
  }
  if (method === 'GET' && !url.includes('/storage/signed-url')) {
    data = share(lastRead.get(url), data);
    lastRead.delete(url);
    lastRead.set(url, data);
    if (lastRead.size > 150) lastRead.delete(lastRead.keys().next().value as string);
  }
  return data as T;
}

// ─────────────────────────────────────────────────────────────────
// Export Vendor Registration
// ─────────────────────────────────────────────────────────────────
export const vendorRegistrationApi = {
  submitRegistration: (formData: any) =>
    request<ApiResponse>('/export/vendor/registration', { method: 'POST', body: JSON.stringify(formData) }),
  getSubmissionByEmail: (email: string) =>
    request<ApiResponse>(`/export/vendor/submissions/by-email/${encodeURIComponent(email)}`),
};

// ─────────────────────────────────────────────────────────────────
// Export Head - Vendor Onboarding & Master Data
// ─────────────────────────────────────────────────────────────────
export const exportHeadApi = {
  getPendingSubmissions: (params: { limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/export/vendor/submissions${query}`);
  },
  getSubmissionDetail: (submissionId: string) =>
    request<ApiResponse>(`/export/vendor/submissions/${submissionId}`),
  getRejectedSubmissions: (params: { limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/export/vendor/submissions/rejected${query}`);
  },
  approve: (submissionId: string, remarks?: string) =>
    request<ApiResponse>(`/export/vendor/submissions/${submissionId}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ remarks }),
    }),
  reject: (submissionId: string, remarks: string) =>
    request<ApiResponse>(`/export/vendor/submissions/${submissionId}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ remarks }),
    }),
  requestRevision: (submissionId: string, remarks: string, highlightedSections: string[]) =>
    request<ApiResponse>(`/export/vendor/submissions/${submissionId}/request-revision`, {
      method: "PATCH",
      body: JSON.stringify({ remarks, highlightedSections }),
    }),
  getVendorMaster: (params: { search?: string; mode?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.mode) qs.set('mode', params.mode);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/export/vendor${query}`);
  },
  createInquiryPackage: (data: {
    packageId: string;
    selectedForms: string[];
    vendors: Array<{ vendorId?: string; vendorName: string; vendorEmail: string; link: string }>;
    expiresAt?: string;
  }) =>
    request<ApiResponse>('/export/inquiry-packages', { method: 'POST', body: JSON.stringify(data) }),
  getInquiryPackages: () => request<ApiResponse>('/export/inquiry-packages'),
  getVendorRevisions: (submissionId: string) =>
    request<ApiResponse>(`/export/vendor/submissions/${submissionId}/revisions`),
};

// ─────────────────────────────────────────────────────────────────
// Inquiry Forms - Ocean Freight (old token-based system)
// ─────────────────────────────────────────────────────────────────
export const inquiryApi = {
  // VENDOR: Get inquiry form by access token
  getInquiryByToken: (token: string) =>
    request<ApiResponse>(`/inquiry/${token}`),

  // VENDOR: Submit inquiry response
  submitResponse: (token: string, formData: any) =>
    request<ApiResponse>(`/inquiry/${token}/submit`, {
      method: 'POST',
      body: JSON.stringify(formData),
    }),

  // VENDOR: Get own submissions
  getMySubmissions: () =>
    request<ApiResponse>(`/inquiry/my-submissions`),

  // EXIM: List all inquiries
  listInquiries: (params: { limit?: number; offset?: number; formType?: string; status?: string; search?: string; vendorEmail?: string; dateFrom?: string; dateTo?: string; includeDeleted?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    if (params.formType) qs.set('formType', params.formType);
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.vendorEmail) qs.set('vendorEmail', params.vendorEmail);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    if (params.includeDeleted) qs.set('includeDeleted', 'true');
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/inquiry${query}`);
  },

  listApprovedArchives: (params: { limit?: number; offset?: number; formType?: string; search?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    if (params.formType) qs.set('formType', params.formType);
    if (params.search) qs.set('search', params.search);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/inquiry/archives/approved${query}`);
  },

  compareApprovedArchive: (archiveId: string, inquiryId?: string) => {
    const qs = new URLSearchParams();
    if (inquiryId) qs.set('inquiryId', inquiryId);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/inquiry/archives/approved/${archiveId}/compare${query}`);
  },

  // EXIM: Create new inquiry and assign vendors
  createInquiry: (inquiryData: any) =>
    request<ApiResponse>('/inquiry', {
      method: 'POST',
      body: JSON.stringify(inquiryData),
    }),

  // EXIM: Send inquiry to vendors (generates tokens & emails)
  sendInquiry: (inquiryId: string, vendorEmails: string[]) =>
    request<ApiResponse>('/inquiry/send', {
      method: 'POST',
      body: JSON.stringify({ inquiryId, vendorEmails }),
    }),

  // EXIM: Get all vendor submissions for one inquiry
  getInquirySubmissions: (inquiryId: string, params: { status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/inquiry/submissions/${inquiryId}${query}`);
  },

  listRejectedSubmissions: (params: { limit?: number; offset?: number; formType?: string; search?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    if (params.formType) qs.set('formType', params.formType);
    if (params.search) qs.set('search', params.search);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResponse>(`/inquiry/submissions/rejected${query}`);
  },

  // EXIM: Approve a vendor submission
  approveSubmission: (submissionId: string) =>
    request<ApiResponse>(`/inquiry/submissions/${submissionId}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),

  // EXIM: Reject a vendor submission with remarks
  rejectSubmission: (submissionId: string, remarks: string) =>
    request<ApiResponse>(`/inquiry/submissions/${submissionId}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ remarks }),
    }),

  deleteInquiry: (inquiryId: string, reason: string) =>
    request<ApiResponse>(`/inquiry/${inquiryId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),
};
