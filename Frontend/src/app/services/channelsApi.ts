import { request } from "./apiClient";

export type MentionSpan =
  | { type: "mention"; empno: string; name?: string }
  | { type: "task"; taskId: string; title?: string };

export interface ChannelSummary {
  id: string;
  kind: "channel" | "dm";
  name: string | null;
  description: string | null;
  color: string | null;
  icon: string | null;
  myRole: "owner" | "member";
  memberIds: string[];
  lastMessage: { body: string; authorEmpno: string; createdAt: string } | null;
  lastActivityAt: string;
  unread: boolean;
}

export interface ChannelMessage {
  id: string;
  channelId: string;
  authorEmpno: string;
  body: string;
  mentions: MentionSpan[] | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  attachments: { id: string; fileName: string; url: string; mimeType: string | null; sizeBytes: number | null }[];
}

export interface ChannelDetail {
  id: string;
  kind: "channel" | "dm";
  name: string | null;
  description: string | null;
  color: string | null;
  icon: string | null;
  createdBy: string;
  archived: boolean;
  members: { employeeId: string; role: string; lastReadAt: string | null }[];
}

const j = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

export const channelsApi = {
  list: () => request<{ success: boolean; channels: ChannelSummary[] }>(`/channels`),
  create: (body: { name: string; description?: string; color?: string; icon?: string; memberEmpnos?: string[] }) =>
    request<{ success: boolean; channel: ChannelDetail }>(`/channels`, j(body)),
  openDm: (employeeId: string) =>
    request<{ success: boolean; channel: { id: string; kind: "dm"; memberIds: string[] } }>(`/channels/dm`, j({ employeeId })),
  get: (id: string) => request<{ success: boolean; channel: ChannelDetail }>(`/channels/${id}`),
  update: (id: string, body: Partial<Pick<ChannelDetail, "name" | "description" | "color" | "icon" | "archived">>) =>
    request<{ success: boolean; channel: ChannelDetail }>(`/channels/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  addMembers: (id: string, employeeIds: string[]) =>
    request<{ success: boolean; channel: ChannelDetail }>(`/channels/${id}/members`, j({ employeeIds })),
  removeMember: (id: string, empno: string) =>
    request<{ success: boolean }>(`/channels/${id}/members/${empno}`, { method: "DELETE" }),
  messages: (id: string, before?: string) =>
    request<{ success: boolean; messages: ChannelMessage[] }>(`/channels/${id}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`),
  post: (id: string, body: { body: string; mentions?: MentionSpan[]; attachments?: { fileName: string; url: string; mimeType?: string; sizeBytes?: number }[] }) =>
    request<{ success: boolean; message: ChannelMessage }>(`/channels/${id}/messages`, j(body)),
  edit: (msgId: string, body: string) =>
    request<{ success: boolean; message: ChannelMessage }>(`/channels/messages/${msgId}`, { method: "PATCH", body: JSON.stringify({ body }) }),
  remove: (msgId: string) => request<{ success: boolean }>(`/channels/messages/${msgId}`, { method: "DELETE" }),
  markRead: (id: string) => request<{ success: boolean }>(`/channels/${id}/read`, j({})),
};
