import { request } from "./apiClient";

export type ReminderFrequency = "ONCE" | "DAILY" | "WEEKLY" | "MONTHLY";
export type ReminderStatus = "SCHEDULED" | "FIRED" | "DONE" | "CANCELLED";

export interface Reminder {
  id: string;
  ownerEmpno: string;
  title: string;
  note: string | null;
  entityType: string | null;
  entityId: string | null;
  dueAt: string;
  frequency: ReminderFrequency;
  status: ReminderStatus;
  lastFiredAt: string | null;
  nextFireAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderInput {
  title: string;
  note?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  dueAt: string;
  frequency?: ReminderFrequency;
}

export const remindersApi = {
  list: (params: { entityType?: string; entityId?: string; status?: string } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && qs.set(k, v));
    return request<{ success: boolean; data: Reminder[] }>(`/reminders${qs.toString() ? `?${qs}` : ""}`);
  },
  imminent: () => request<{ success: boolean; data: Reminder[] }>(`/reminders/imminent`),
  create: (body: ReminderInput) =>
    request<{ success: boolean; data: Reminder; message?: string }>(`/reminders`, { method: "POST", body: JSON.stringify(body) }),
  update: (id: string, body: Partial<ReminderInput> & { status?: string }) =>
    request<{ success: boolean; data: Reminder; message?: string }>(`/reminders/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  snooze: (id: string, minutes: number) =>
    request<{ success: boolean; data: Reminder }>(`/reminders/${id}/snooze`, { method: "POST", body: JSON.stringify({ minutes }) }),
  remove: (id: string) => request<{ success: boolean }>(`/reminders/${id}`, { method: "DELETE" }),
};
