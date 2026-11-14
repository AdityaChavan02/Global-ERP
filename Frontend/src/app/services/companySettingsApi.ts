/* src/app/services/companySettingsApi.ts */
import { request, ApiResponse } from "./apiClient";

// ─────────────────────────────────────────────────────────────────
// Organization (tenant-wide defaults: identity, code format, work week,
// default shift/attendance rules).
// ─────────────────────────────────────────────────────────────────
export interface Organization {
  id: string;
  name: string;
  gstin: string | null;
  address: string | null;
  logoUrl: string | null;
  employeeCodePrefix: string;
  /** ISO weekday numbers, 1 = Monday .. 7 = Sunday. */
  weekOffDays: number[];
  defaultShiftStartTime: string;
  defaultShiftEndTime: string;
  defaultGraceMinutes: number;
  defaultMinDailyHours: number;
  attendanceDayCutoffHour: number;
}

export type OrganizationUpdate = Partial<
  Pick<
    Organization,
    | "name"
    | "gstin"
    | "address"
    | "logoUrl"
    | "employeeCodePrefix"
    | "weekOffDays"
    | "defaultShiftStartTime"
    | "defaultShiftEndTime"
    | "defaultGraceMinutes"
    | "defaultMinDailyHours"
    | "attendanceDayCutoffHour"
  >
>;

// ─────────────────────────────────────────────────────────────────
// Departments
// ─────────────────────────────────────────────────────────────────
export interface Department {
  organizationId: string;
  id: string;
  name: string;
  code: string | null;
}

// ─────────────────────────────────────────────────────────────────
// Shift profiles
// ─────────────────────────────────────────────────────────────────
export type ShiftType = "DAY" | "NIGHT" | "GENERAL";

export interface ShiftProfile {
  id: string;
  name: string;
  type: ShiftType;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  graceMinutes: number;
  minDailyHours: number;
  isActive: boolean;
}

export interface ShiftProfileCreate {
  name: string;
  type?: ShiftType;
  startTime: string;
  endTime: string;
  crossesMidnight?: boolean;
  graceMinutes?: number;
  minDailyHours?: number;
}

export type ShiftProfileUpdate = Partial<ShiftProfileCreate & { isActive: boolean }>;

// ─────────────────────────────────────────────────────────────────
// Roster (per-employee, per-date shift assignments)
// ─────────────────────────────────────────────────────────────────
export interface ShiftAssignment {
  id: string;
  employeeId: string;
  date: string;
  shiftProfileId: string;
  isException: boolean;
  assignedBy: string | null;
  shiftProfile: ShiftProfile;
  employee: { EMPNO: string; name: string; department: string | null };
}

// ─────────────────────────────────────────────────────────────────
// Contractors (labor / man-day billing)
// ─────────────────────────────────────────────────────────────────
export type ContractorBillingType = "MAN_DAY_PLUS_OT";

export interface Contractor {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  address: string | null;
  billingType: ContractorBillingType;
  ratePerManDay: number;
  otRatePerHour: number;
  isActive: boolean;
  _count: { employees: number };
}

export interface ContractorCreate {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  address?: string;
  ratePerManDay: number;
  otRatePerHour: number;
}

export type ContractorUpdate = Partial<ContractorCreate & { isActive: boolean }>;

export interface ContractorBillingLine {
  employeeId: string;
  name: string;
  presentDays: number;
  otHours: number;
  amount: number;
}

export interface ContractorBillingSummary {
  contractor: Contractor;
  from: string;
  to: string;
  lines: ContractorBillingLine[];
  totalAmount: number;
}

export const companySettingsApi = {
  // ── Organization ──────────────────────────────────────────────
  getOrganization: () => request<ApiResponse<Organization>>(`/company-settings/organization`),

  updateOrganization: (data: OrganizationUpdate) =>
    request<ApiResponse<Organization>>(`/company-settings/organization`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  // ── Departments ───────────────────────────────────────────────
  listDepartments: () => request<ApiResponse<Department[]>>(`/company-settings/departments`),

  createDepartment: (data: { id: string; name: string; code?: string }) =>
    request<ApiResponse<Department>>(`/company-settings/departments`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateDepartment: (id: string, data: { name?: string; code?: string }) =>
    request<ApiResponse<Department>>(`/company-settings/departments/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteDepartment: (id: string) =>
    request<ApiResponse>(`/company-settings/departments/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // ── Shift profiles ────────────────────────────────────────────
  listShiftProfiles: () => request<ApiResponse<ShiftProfile[]>>(`/company-settings/shift-profiles`),

  createShiftProfile: (data: ShiftProfileCreate) =>
    request<ApiResponse<ShiftProfile>>(`/company-settings/shift-profiles`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateShiftProfile: (id: string, data: ShiftProfileUpdate) =>
    request<ApiResponse<ShiftProfile>>(`/company-settings/shift-profiles/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  /** Hard-deletes when the profile has no roster history; otherwise the
   *  backend deactivates it instead and returns a message to that effect -
   *  callers should surface that as an info toast, not an error. */
  deleteShiftProfile: (id: string) =>
    request<ApiResponse<ShiftProfile>>(`/company-settings/shift-profiles/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // ── Roster ────────────────────────────────────────────────────
  listRoster: (params: { employeeId?: string; from?: string; to?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.employeeId) qs.set("employeeId", params.employeeId);
    if (params.from) qs.set("from", params.from);
    if (params.to) qs.set("to", params.to);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request<ApiResponse<ShiftAssignment[]>>(`/company-settings/roster${query}`);
  },

  /** Upsert: assigns/reassigns one employee's shift for one date - the
   *  impromptu roster-change action. */
  assignRoster: (data: { employeeId: string; date: string; shiftProfileId: string; isException?: boolean }) =>
    request<ApiResponse<ShiftAssignment>>(`/company-settings/roster`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deleteRosterAssignment: (id: string) =>
    request<ApiResponse>(`/company-settings/roster/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // ── Contractors ───────────────────────────────────────────────
  listContractors: () => request<ApiResponse<Contractor[]>>(`/company-settings/contractors`),

  createContractor: (data: ContractorCreate) =>
    request<ApiResponse<Contractor>>(`/company-settings/contractors`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateContractor: (id: string, data: ContractorUpdate) =>
    request<ApiResponse<Contractor>>(`/company-settings/contractors/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteContractor: (id: string) =>
    request<ApiResponse<{ workersExited: number }>>(`/company-settings/contractors/${encodeURIComponent(id)}`, { method: "DELETE" }),

  getContractorBillingSummary: (id: string, from: string, to: string) =>
    request<ApiResponse<ContractorBillingSummary>>(
      `/company-settings/contractors/${encodeURIComponent(id)}/billing-summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
};
