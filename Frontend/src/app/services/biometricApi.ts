/* src/app/services/biometricApi.ts
 *
 * HR-facing biometric (eSSL / ZKTeco ADMS) management: the device registry
 * and health, the device-user roster classification, the enroll-number map,
 * the unmapped-punch queue, remap and reconcile. Backed by the
 * /api/attendance/biometric/* routes (PR #90). HR department only.
 */
import { request, ApiResponse } from "./apiClient";

export type DeviceConnectionMode = "PUSH" | "PULL_TCP";

export interface BiometricDevice {
  id: string;
  serialNumber: string;
  name: string;
  location: string | null;
  lastSeenAt: string | null;
  isActive: boolean;
  clockSkewSeconds: number | null;
  clockCheckedAt: string | null;
  // PULL_TCP: Global-ERP connects out to the device on its own LAN (ZKTeco
  // TCP SDK, e.g. eTimeTrackLite/MB160) instead of the device pushing to us.
  connectionMode: DeviceConnectionMode;
  ipAddress: string | null;
  port: number;
  pollIntervalSec: number;
  lastPolledAt: string | null;
  lastPollError: string | null;
  createdBy: string | null;
  created_at: string;
  updated_at: string;
}

export type DeviceUserStatus = "matched" | "matched-inactive" | "device-admin" | "unmatched";

export interface BiometricDeviceUser {
  deviceSerial: string;
  deviceUserId: string;
  deviceName: string | null;
  privilege: string | null;
  isDeviceAdmin: boolean;
  cardNo: string | null;
  lastSeenAt: string | null;
  status: DeviceUserStatus;
  mappedEmpno: string | null;
  employeeName: string | null;
  nameMismatch: boolean;
}

export interface BiometricEnrollment {
  id: string;
  deviceSerial: string;
  deviceUserId: string;
  employeeId: string;
  isActive: boolean;
  created_at: string;
  employee?: { EMPNO: string; name: string; department: string | null } | null;
}

export interface UnmappedPunchGroup {
  deviceSerial: string;
  deviceUserId: string;
  count: number;
  firstAt: string;
  lastAt: string;
  deviceName?: string | null;
  suggestedEmpno?: string;
  countOnDay?: number;
  firstOnDay?: string | null;
  lastOnDay?: string | null;
}

export interface UnenrolledEmployee {
  EMPNO: string;
  name: string;
  department: string | null;
}

export interface ReconcileResult {
  reResolved: number;
  foldedDays: number;
}

export type TerminalChangeKind = "RENAME" | "ADD" | "SET_PRIVILEGE" | "SET_CARD" | "BLOCK" | "UNBLOCK" | "DELETE" | "SET_CLOCK";

export interface TerminalCommand {
  id: string;
  deviceSerial: string;
  kind: TerminalChangeKind;
  code: string;
  name: string;
  value?: string | null;
  attempts?: number;
  retryAt?: string | null;
  status: "PENDING" | "DONE" | "FAILED";
  error: string | null;
  requestedBy: string;
  requestedAt: string;
  finishedAt: string | null;
}

export const biometricApi = {
  listCommands: () => request<ApiResponse<TerminalCommand[]>>("/attendance/biometric/commands"),

  createCommand: (body: { serial: string; kind: TerminalChangeKind; code?: string; name?: string; value?: string; confirm?: string }) =>
    request<ApiResponse<{ id: string; status: string }>>("/attendance/biometric/commands", { method: "POST", body: JSON.stringify(body) }),

  retryCommand: (id: string) =>
    request<ApiResponse<{ id: string; status: string }>>(`/attendance/biometric/commands/${encodeURIComponent(id)}/retry`, { method: "POST" }),

  listDevices: () =>
    request<ApiResponse<BiometricDevice[]>>("/attendance/biometric/devices"),

  saveDevice: (body: {
    serialNumber: string; name: string; location?: string | null; isActive?: boolean;
    connectionMode?: DeviceConnectionMode; ipAddress?: string | null; port?: number; pollIntervalSec?: number;
  }) =>
    request<ApiResponse<BiometricDevice>>("/attendance/biometric/devices", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateDevice: (id: string, body: {
    name?: string; location?: string | null; isActive?: boolean;
    connectionMode?: DeviceConnectionMode; ipAddress?: string | null; port?: number; pollIntervalSec?: number;
  }) =>
    request<ApiResponse<BiometricDevice>>(`/attendance/biometric/devices/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  repullRoster: (id: string) =>
    request<ApiResponse>(`/attendance/biometric/devices/${encodeURIComponent(id)}/repull-roster`, {
      method: "POST",
    }),

  testPollDevice: (id: string) =>
    request<ApiResponse & { ingested?: number; error?: string }>(`/attendance/biometric/devices/${encodeURIComponent(id)}/test-poll`, {
      method: "POST",
    }),

  listDeviceUsers: () =>
    request<ApiResponse<BiometricDeviceUser[]>>("/attendance/biometric/device-users"),

  listUnenrolledEmployees: () =>
    request<ApiResponse<UnenrolledEmployee[]>>("/attendance/biometric/unenrolled-employees"),

  listEnrollments: () =>
    request<ApiResponse<BiometricEnrollment[]>>("/attendance/biometric/enrollments"),

  createEnrollment: (body: { deviceUserId: string; employeeId: string; deviceSerial?: string }) =>
    request<ApiResponse<BiometricEnrollment>>("/attendance/biometric/enrollments", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  deleteEnrollment: (id: string) =>
    request<ApiResponse>(`/attendance/biometric/enrollments/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  listUnmapped: (date?: string) =>
    request<ApiResponse<UnmappedPunchGroup[]>>(`/attendance/biometric/unmapped${date ? `?date=${encodeURIComponent(date)}` : ""}`),

  unmappedHistory: (deviceSerial: string, deviceUserId: string) =>
    request<ApiResponse<{ day: string; first: string; last: string; n: number }[]>>(`/attendance/biometric/unmapped/history?deviceSerial=${encodeURIComponent(deviceSerial)}&deviceUserId=${encodeURIComponent(deviceUserId)}`),

  remap: (body: { fromCode: string; toEmpno: string; deviceSerial?: string }) =>
    request<ApiResponse & { reconcile?: ReconcileResult }>("/attendance/biometric/remap", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  reconcile: (body: { from?: string; to?: string } = {}) =>
    request<ApiResponse<ReconcileResult>>("/attendance/biometric/reconcile", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
