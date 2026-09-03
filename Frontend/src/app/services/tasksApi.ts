import { request } from "./apiClient";

export type TaskStatus =
  | "TO_DO" | "PLANNING" | "IN_PROGRESS" | "AT_RISK" | "UPDATE_REQUIRED" | "ON_HOLD" | "COMPLETE";
export type TaskPriority = "NONE" | "NORMAL" | "HIGH" | "URGENT";

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  text: string;
  done: boolean;
  orderKey: number;
}
export interface TaskComment {
  id: string;
  taskId: string;
  authorEmpno: string;
  body: string;
  created_at: string;
}
export interface TaskActivity {
  id: string;
  taskId: string;
  actorEmpno: string;
  kind: string;
  fromValue: string | null;
  toValue: string | null;
  created_at: string;
}
export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  projectId: string | null;
  parentTaskId: string | null;
  startDate: string | null;
  dueDate: string | null;
  timeEstimateMinutes: number | null;
  tags: string[];
  orderKey: number;
  createdBy: string;
  completedAt: string | null;
  archivedAt: string | null;
  created_at: string;
  updated_at: string;
  assignees: { employeeId: string; assignedAt: string }[];
  checklist: TaskChecklistItem[];
  _count?: { subtasks: number; comments: number };
  subtasks?: Task[];
  comments?: TaskComment[];
  activity?: TaskActivity[];
  parent?: { id: string; title: string } | null;
}

export interface NewTask {
  title: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  projectId?: string | null;
  parentTaskId?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  description?: string | null;
  assigneeIds?: string[];
  tags?: string[];
}

const q = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const str = s.toString();
  return str ? `?${str}` : "";
};

export interface DirectoryEmployee { EMPNO: string; name: string; department: string | null }

export const tasksApi = {
  directory: () => request<{ success: boolean; employees: DirectoryEmployee[] }>(`/tasks/directory`),
  list: (opts: { projectId?: string; scope?: "mine"; parentTaskId?: string; includeArchived?: string } = {}) =>
    request<{ success: boolean; tasks: Task[] }>(`/tasks${q(opts)}`),
  get: (id: string) => request<{ success: boolean; task: Task }>(`/tasks/${id}`),
  create: (data: NewTask) =>
    request<{ success: boolean; task: Task }>(`/tasks`, { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Task>) =>
    request<{ success: boolean; task: Task }>(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  remove: (id: string) => request<{ success: boolean }>(`/tasks/${id}`, { method: "DELETE" }),
  setAssignees: (id: string, employeeIds: string[]) =>
    request<{ success: boolean; task: Task }>(`/tasks/${id}/assignees`, { method: "PUT", body: JSON.stringify({ employeeIds }) }),
  addChecklist: (id: string, text: string) =>
    request<{ success: boolean; item: TaskChecklistItem }>(`/tasks/${id}/checklist`, { method: "POST", body: JSON.stringify({ text }) }),
  updateChecklist: (itemId: string, data: { text?: string; done?: boolean; orderKey?: number }) =>
    request<{ success: boolean; item: TaskChecklistItem }>(`/tasks/checklist/${itemId}`, { method: "PATCH", body: JSON.stringify(data) }),
  removeChecklist: (itemId: string) =>
    request<{ success: boolean }>(`/tasks/checklist/${itemId}`, { method: "DELETE" }),
  addComment: (id: string, body: string) =>
    request<{ success: boolean; comment: TaskComment }>(`/tasks/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
};
