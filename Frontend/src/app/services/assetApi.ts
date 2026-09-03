import { request } from "./apiClient";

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

export const submitITAssetAssignment = async (payload: any) => {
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

export const submitGeneralAssetRecord = async (payload: any) => {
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
