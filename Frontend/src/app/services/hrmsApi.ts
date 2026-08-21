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

export type LeaveType =
  | "CL"
  | "SL"
  | "EL"
  | "COMP_OFF"
  | "MATERNITY"
  | "PATERNITY"
  | "PMS"
  | "MISCARRIAGE"
  | "PROBATION"
  | "BIRTHDAY_BONUS"
  | "ANNIVERSARY_BONUS";

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  CL: "Casual Leave",
  SL: "Sick Leave",
  EL: "Earned Leave",
  COMP_OFF: "Comp-Off",
  MATERNITY: "Maternity Leave",
  PATERNITY: "Paternity Leave",
  PMS: "Female PMS Leave",
  MISCARRIAGE: "Miscarriage Leave",
  PROBATION: "Probation Leave",
  BIRTHDAY_BONUS: "Birthday Bonus Leave",
  ANNIVERSARY_BONUS: "Anniversary Bonus Leave",
};

export interface LeaveBalance {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  accrued: number;
  used: number;
  pending: number;
  carriedForward: number;
  expiryDate: string | null;
}

export interface LeaveApplication {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  approvalRequestId: string | null;
  isPlannedOverride: boolean;
  compOffCreditId: string | null;
  appliedAt: string;
  decidedAt: string | null;
}

export interface CompOffCredit {
  id: string;
  employeeId: string;
  earnedDate: string;
  status: "PENDING_WORK_APPROVAL" | "CREDITED" | "USED" | "EXPIRED";
  expiryDate: string | null;
  workApprovalRequestId: string | null;
  usedInApplicationId: string | null;
}

export type PendingApprovalItem =
  | {
      approvalRequestId: string;
      entityType: "LEAVE_APPLICATION";
      applicantId: string;
      applicantName: string;
      stage: "MANAGER" | "HR" | "MANAGEMENT_OVERRIDE";
      createdAt: string;
      leaveApplication: LeaveApplication;
    }
  | {
      approvalRequestId: string;
      entityType: "COMP_OFF_WORK_REQUEST";
      applicantId: string;
      applicantName: string;
      stage: "MANAGER" | "HR" | "MANAGEMENT_OVERRIDE";
      createdAt: string;
      compOffCredit: CompOffCredit;
    };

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

  // ── Leave (HRMS spec 5.7 / 6.7) ──────────────────────────────────
  getMyLeaveBalances: () => request<ApiResponse<LeaveBalance[]>>(`/leave/my-balance`),

  listMyLeaveApplications: () => request<ApiResponse<LeaveApplication[]>>(`/leave/my-applications`),

  applyForLeave: (params: { leaveType: LeaveType; startDate: string; endDate: string; halfDay: boolean; reason?: string; compOffCreditId?: string }) =>
    request<ApiResponse<LeaveApplication>>(`/leave/apply`, { method: "POST", body: JSON.stringify(params) }),

  decideLeaveApplication: (id: string, decision: "APPROVED" | "REJECTED", reason?: string) =>
    request<ApiResponse>(`/leave/${encodeURIComponent(id)}/decide`, { method: "PATCH", body: JSON.stringify({ decision, reason }) }),

  // ── Comp-off (HRMS spec 5.7.4) ───────────────────────────────────
  listMyCompOffCredits: () => request<ApiResponse<CompOffCredit[]>>(`/comp-off/my-credits`),

  requestCompOffWork: (workDate: string, reason?: string) =>
    request<ApiResponse<CompOffCredit>>(`/comp-off/request-work`, { method: "POST", body: JSON.stringify({ workDate, reason }) }),

  decideCompOffWork: (id: string, decision: "APPROVED" | "REJECTED", reason?: string) =>
    request<ApiResponse>(`/comp-off/${encodeURIComponent(id)}/decide-work`, { method: "PATCH", body: JSON.stringify({ decision, reason }) }),

  // ── Approval queue (HRMS spec Section 7 / 5.7.6) ─────────────────
  listPendingApprovalQueue: () => request<ApiResponse<PendingApprovalItem[]>>(`/approvals/pending`),
};
