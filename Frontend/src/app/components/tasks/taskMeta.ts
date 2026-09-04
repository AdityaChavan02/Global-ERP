import type { TaskStatus, TaskPriority, Task } from "../../services/tasksApi";

import { Clock, Clock3, Clock8, ClockAlert, PauseCircle, CheckCircle2, type LucideIcon } from 'lucide-react';

type BadgeVariant = "default" | "secondary" | "success" | "warning" | "critical" | "outline";

export const STATUS_META: Record<TaskStatus, { label: string; variant: BadgeVariant; dot: string; bg: string; text: string; iconBg: string; icon: LucideIcon }> = {
  TO_DO:           { label: "To Do",           variant: "secondary", dot: "bg-gray-400",    bg: "bg-gray-100",    text: "text-gray-700",    iconBg: "bg-gray-400",    icon: Clock },
  PLANNING:        { label: "Planning",        variant: "outline",   dot: "bg-slate-400",   bg: "bg-slate-100",   text: "text-slate-900 font-bold",   iconBg: "bg-slate-400",   icon: Clock3 },
  IN_PROGRESS:     { label: "In Progress",     variant: "default",   dot: "bg-blue-500",    bg: "bg-blue-500",    text: "text-white",       iconBg: "bg-blue-600",    icon: Clock8 },
  AT_RISK:         { label: "At Risk",         variant: "warning",   dot: "bg-red-500",     bg: "bg-red-500",     text: "text-white",       iconBg: "bg-red-600",     icon: ClockAlert },
  UPDATE_REQUIRED: { label: "Update Required", variant: "warning",   dot: "bg-amber-500",   bg: "bg-amber-500",   text: "text-white",       iconBg: "bg-amber-600",   icon: ClockAlert },
  ON_HOLD:         { label: "On Hold",         variant: "secondary", dot: "bg-yellow-500",  bg: "bg-yellow-500",  text: "text-white",       iconBg: "bg-yellow-600",  icon: PauseCircle },
  COMPLETE:        { label: "Complete",        variant: "success",   dot: "bg-emerald-500", bg: "bg-emerald-500", text: "text-white",       iconBg: "bg-emerald-600", icon: CheckCircle2 },
};

/** Column order for the board and list grouping. */
export const STATUS_ORDER: TaskStatus[] = [
  "TO_DO", "PLANNING", "IN_PROGRESS", "AT_RISK", "UPDATE_REQUIRED", "ON_HOLD", "COMPLETE",
];

export const PRIORITY_META: Record<TaskPriority, { label: string; className: string; rank: number; flagColor: string }> = {
  URGENT: { label: "Urgent", className: "text-crit font-bold",       rank: 0, flagColor: "text-red-500 fill-red-500" },
  HIGH:   { label: "High",   className: "text-warn font-bold",       rank: 1, flagColor: "text-orange-500 fill-orange-500" },
  NORMAL: { label: "Normal", className: "text-primary font-bold",    rank: 2, flagColor: "text-blue-500 fill-blue-500" },
  NONE:   { label: "None",   className: "text-muted-foreground font-bold", rank: 3, flagColor: "text-gray-400 fill-gray-400" },
};

export const PRIORITY_ORDER: TaskPriority[] = ["URGENT", "HIGH", "NORMAL", "NONE"];

export function hashColor(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  const COLORS = ["bg-red-100 text-red-700", "bg-blue-100 text-blue-700", "bg-green-100 text-green-700", "bg-amber-100 text-amber-700", "bg-purple-100 text-purple-700", "bg-pink-100 text-pink-700", "bg-indigo-100 text-indigo-700"];
  return COLORS[Math.abs(hash) % COLORS.length];
}

export function isOverdue(t: Pick<Task, "dueDate" | "status">): boolean {
  if (!t.dueDate || t.status === "COMPLETE") return false;
  const d = new Date(t.dueDate + "T23:59:59");
  return d.getTime() < Date.now();
}

/** "Tomorrow", "6 days ago", "8/27/26" - the ClickUp-style relative label. */
export function relativeDue(iso: string | null): { label: string; tone: "over" | "soon" | "normal" } | null {
  if (!iso) return null;
  const due = new Date(iso + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return { label: "Today", tone: "soon" };
  if (days === 1) return { label: "Tomorrow", tone: "soon" };
  if (days === -1) return { label: "Yesterday", tone: "over" };
  if (days < 0) return { label: `${-days} days ago`, tone: "over" };
  if (days <= 7) return { label: `${days} days`, tone: "soon" };
  return { label: due.toLocaleDateString(), tone: "normal" };
}

export function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase() || "?";
}
