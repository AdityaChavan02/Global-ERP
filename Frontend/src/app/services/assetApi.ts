import { request, ApiResponse, API_BASE } from "./apiClient";

export type AssetHealthStatus = "WORKING_FINE" | "NEEDS_SERVICE" | "NEEDS_REPLACEMENT" | "DAMAGED" | "LOST";

export const ASSET_HEALTH_STATUS_LABELS: Record<AssetHealthStatus, string> = {
  WORKING_FINE: "Working Fine",
  NEEDS_SERVICE: "Needs Service",
  NEEDS_REPLACEMENT: "Needs Replacement",
  DAMAGED: "Damaged",
  LOST: "Lost",
};

export interface ITAssetDetailRow {
  id: string;
  assetAssignmentId: string;
  assetName: string;
  modelName: string;
  serialNumber: string | null;
  assetId: string;
  dateAssigned: string | null;
  dateExpires: string | null;
  warrantyDate: string | null;
  description: string | null;
  healthStatus: AssetHealthStatus;
  healthReason: string | null;
  healthNote: string | null;
  photoUrl: string | null;
  serialPlateUrl: string | null;
}

export interface AssetRegisterRow extends ITAssetDetailRow {
  assetAssignment: { employeeId: string; employeeName: string; status: string; employee?: { department: string | null } };
}

export interface AssetDetailFull extends ITAssetDetailRow {
  assetAssignment: {
    employeeId: string;
    employeeName: string;
    status: string;
    employee: { name: string; department: string | null; designation: string | null; dateOfJoining: string | null; reportingManagerId: string | null; presentMobile: string | null };
  };
}

export interface AssetIssuanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string | null;
  status: string;
  issuanceForm: Record<string, unknown> | null;
  updatedAt: string;
}

export const assetIssuanceApi = {
  get: (empNo: string) =>
    request<{ success: boolean; data?: AssetIssuanceRecord; message?: string }>(
      `/assets/issuance/${encodeURIComponent(empNo)}`,
    ),
  save: (empNo: string, body: { employeeName?: string; employeeEmail?: string | null; status?: string; issuanceForm: unknown }) =>
    request<{ success: boolean; data: AssetIssuanceRecord; message?: string }>(
      `/assets/issuance/${encodeURIComponent(empNo)}`,
      { method: "PUT", body: JSON.stringify(body) },
    ),
};

export const getAllAssetAssignments = async (params?: { search?: string; limit?: number; offset?: number }) => {
  try {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (typeof params?.limit === 'number') qs.set('limit', String(params.limit));
    if (typeof params?.offset === 'number') qs.set('offset', String(params.offset));

    const url = `/api/assets/assignments${qs.toString() ? `?${qs.toString()}` : ''}`;
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Failed to fetch asset assignments:', error);
    return { success: false, data: [], total: 0 };
  }
};

export const getAssetAssignmentByEmployee = async (employeeId: string) => {
  try {
    const response = await fetch(`/api/assets/assignments/${encodeURIComponent(employeeId)}`, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    const data = await response.json();
    return data?.data || null;
  } catch (error) {
    console.error('Failed to fetch asset assignment:', error);
    return null;
  }
};

export const getAllVendorAssetRecords = async (params?: { search?: string; limit?: number; offset?: number }) => {
  try {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (typeof params?.limit === 'number') qs.set('limit', String(params.limit));
    if (typeof params?.offset === 'number') qs.set('offset', String(params.offset));

    const url = `/api/assets/vendor-assets${qs.toString() ? `?${qs.toString()}` : ''}`;
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Failed to fetch vendor asset records:', error);
    return { success: false, data: [], total: 0 };
  }
};

export const getVendorAssetRecordById = async (recordId: string) => {
  try {
    const response = await fetch(`/api/assets/vendor-assets/${encodeURIComponent(recordId)}`, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    const data = await response.json();
    return data?.data || null;
  } catch (error) {
    console.error('Failed to fetch vendor asset record:', error);
    return null;
  }
};

export const submitITAssetAssignment = async (payload: Record<string, unknown>) => {
  try {
    const response = await fetch('/api/assets/assignments', { method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },

      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Failed to submit IT asset assignment:', error);
    throw error;
  }
};

export const submitGeneralAssetRecord = async (payload: Record<string, unknown>) => {
  try {
    const response = await fetch('/api/assets/vendor-assets', {
      method: 'POST',
       credentials: "same-origin",
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Failed to submit general asset record:', error);
    throw error;
  }
};

// F8: My IT Assets self-service (the asset's holder, not HR).
export const listMyAssets = () => request<ApiResponse<ITAssetDetailRow[]>>(`/assets/my-assets`);

export const reportAssetHealth = (id: string, params: { healthStatus: AssetHealthStatus; healthReason?: string; healthNote?: string }) =>
  request<ApiResponse<ITAssetDetailRow>>(`/assets/detail/${encodeURIComponent(id)}/health`, { method: "PATCH", body: JSON.stringify(params) });

export const uploadAssetDetailPhoto = async (id: string, file: File, field: "photoUrl" | "serialPlateUrl"): Promise<ApiResponse<ITAssetDetailRow>> => {
  const form = new FormData();
  form.append("file", file);
  form.append("field", field);
  const res = await fetch(`${API_BASE}/assets/detail/${encodeURIComponent(id)}/photo`, { method: "POST", body: form, credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message ?? `Upload failed (${res.status})`);
  return data as ApiResponse<ITAssetDetailRow>;
};

// F8: HR asset register - every issued asset, to whom, when, status.
export const getAssetRegister = () => request<ApiResponse<AssetRegisterRow[]>>(`/assets/register`);

export const getAssetDetail = (id: string) => request<ApiResponse<AssetDetailFull>>(`/assets/detail/${encodeURIComponent(id)}`);

export const getAssetPhotoUrl = (storagePath: string) =>
  request<{ success: boolean; signedUrl: string }>(`/assets/storage/signed-url?path=${encodeURIComponent(storagePath)}`);
