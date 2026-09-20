import { request } from "./apiClient";

export type ExitSlice = "checklist" | "handover" | "noDues" | "settlement" | "exitInterview";

export interface ExitCase {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string | null;
  department: string | null;
  dateOfJoining: string | null;
  lastWorkingDay: string | null;
  reason: string | null;
  status: string;
  checklist: unknown;
  handover: unknown;
  noDues: unknown;
  settlement: unknown;
  exitInterview: unknown;
  updatedAt: string;
}

export const exitApi = {
  list: (search?: string) =>
    request<{ success: boolean; data: ExitCase[] }>(
      `/exit/cases${search ? `?search=${encodeURIComponent(search)}` : ""}`,
    ),
  get: (empNo: string) =>
    request<{ success: boolean; data?: ExitCase; message?: string }>(`/exit/case/${encodeURIComponent(empNo)}`),
  save: (empNo: string, body: Record<string, unknown>) =>
    request<{ success: boolean; data: ExitCase; message?: string }>(`/exit/case/${encodeURIComponent(empNo)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  sendInterviewToken: (empNo: string, email?: string) =>
    request<{ success: boolean; url: string; emailed: boolean; message?: string }>(
      `/exit/case/${encodeURIComponent(empNo)}/interview-token`,
      { method: "POST", body: JSON.stringify(email ? { email } : {}) },
    ),
  settlementSuggestion: (empNo: string) =>
    request<{ success: boolean; data?: { lines: Record<string, number>; basis: string[] }; message?: string }>(
      `/exit/case/${encodeURIComponent(empNo)}/settlement-suggestion`,
    ),
};
