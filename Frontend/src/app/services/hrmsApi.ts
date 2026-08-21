/* src/app/services/hrmsApi.ts */
import { request, ApiResponse } from "./apiClient";

export interface HrmsEmployee {
  EMPNO: string;
  name: string;
  designation?: string | null;
  department?: string | null;
  dateOfJoining?: string | null;
  status?: "ACTIVE" | "ON_LEAVE" | "EXITED";
  employmentType?: "PERMANENT" | "PROBATION" | "INTERN" | "CONTRACT";
  presentEmail?: string | null;
  presentMobile?: string | null;
  reportingManagerId?: string | null;
  aadhaar?: string | null;
  panNo?: string | null;
}

export interface SalaryStructure {
  id: string;
  employeeId: string;
  ctcAnnual: number;
  basicAnnual: number;
  hraAnnual: number;
  conveyanceAnnual: number;
  medicalAnnual: number;
  flexiAnnual: number;
  grossAnnual: number;
  ptAnnual: number;
  pfEmployeeAnnual: number;
  pfEmployerAnnual: number;
  gratuityAnnual: number;
  esiApplicable: boolean;
  esiEmployeeAnnual: number;
  esiEmployerAnnual: number;
  netAnnual: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  revisionReason: string | null;
  createdBy: string | null;
}

export interface HrmsNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "critical";
  requiresAction: boolean;
  createdAt: string;
  readAt: string | null;
}

export const hrmsApi = {
  listEmployees: (params: { search?: string; limit?: number; offset?: number; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.offset) qs.set("offset", String(params.offset));
    if (params.status) qs.set("status", params.status);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request<ApiResponse<HrmsEmployee[]>>(`/employees${query}`);
  },

  getEmployee: (empNo: string) => request<HrmsEmployee>(`/employee/${encodeURIComponent(empNo)}`),

  revealPii: (empNo: string, field: "aadhaar" | "panNo") =>
    request<{ field: string; value: string | null }>(`/employee/${encodeURIComponent(empNo)}/reveal-pii`, {
      method: "POST",
      body: JSON.stringify({ field }),
    }),

  getSalaryStructure: (empNo: string, history = false) =>
    request<{ success: boolean; data: SalaryStructure | SalaryStructure[] }>(
      `/employee/${encodeURIComponent(empNo)}/salary-structure${history ? "?history=true" : ""}`
    ),

  reviseSalaryStructure: (empNo: string, ctcAnnual: number, reason?: string) =>
    request<{ success: boolean; data: SalaryStructure }>(`/employee/${encodeURIComponent(empNo)}/salary-structure`, {
      method: "POST",
      body: JSON.stringify({ ctcAnnual, reason }),
    }),

  listNotifications: (unreadOnly = false) =>
    request<ApiResponse<HrmsNotification[]>>(`/notifications${unreadOnly ? "?unreadOnly=true" : ""}`),

  unreadCount: () => request<{ success: boolean; count: number }>(`/notifications/unread-count`),

  markNotificationRead: (id: string) =>
    request<ApiResponse>(`/notifications/${id}/read`, { method: "PATCH" }),
};
