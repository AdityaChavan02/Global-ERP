import { request } from "./apiClient";

export type AccessEventType =
  | "LOGIN_DETAILS_SENT"
  | "FORGOT_PASSWORD_REQUESTED"
  | "ADMIN_FORCE_RESET";

export interface AccessEvent {
  id: string;
  type: AccessEventType;
  empno: string;
  name: string;
  sentToEmail: string;
  initiatedByEmpno: string | null;
  createdAt: string;
  completedAt: string | null;
  /** A forgot-password code that expired unused. */
  expired: boolean;
}

export const accountAccessApi = {
  /** HR + System Admin: the credential-event log. Never a password or code. */
  listLog: () => request<{ success: boolean; data: AccessEvent[] }>(`/account-access/log`),

  /** System Admin only: force a reset for any login. */
  forceReset: (empNo: string) =>
    request<{ success: boolean; emailed: boolean }>(`/account-access/force-reset/${encodeURIComponent(empNo)}`, {
      method: "POST",
    }),
};
