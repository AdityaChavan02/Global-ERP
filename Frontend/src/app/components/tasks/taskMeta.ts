import type { TaskStatus, TaskPriority, Task } from "../../services/tasksApi";

type BadgeVariant = "default" | "secondary" | "success" | "warning" | "critical" | "outline";

export const STATUS_META: Record<TaskStatus, { label: string; variant: BadgeVariant; dot: string }> = {
  TO_DO:           { label: "To Do",           variant: "secondary", dot: "bg-muted-foreground" },
  PLANNING:        { label: "Planning",        variant: "outline",   dot: "bg-muted-foreground/60" },
  IN_PROGRESS:     { label: "In Progress",     variant: "default",   dot: "bg-primary" },
  AT_RISK:         { label: "At Risk",         variant: "warning",   dot: "bg-warn" },
  UPDATE_REQUIRED: { label: "Update Required", variant: "warning",   dot: "bg-warn" },
  ON_HOLD:         { label: "On Hold",         variant: "secondary", dot: "bg-muted-foreground/50" },
  COMPLETE:        { label: "Complete",        variant: "success",   dot: "bg-good" },
};

/** Column order for the board and list grouping. */
export const STATUS_ORDER: TaskStatus[] = [
  "TO_DO", "PLANNING", "IN_PROGRESS", "AT_RISK", "UPDATE_REQUIRED", "ON_HOLD", "COMPLETE",
];

export const PRIORITY_META: Record<TaskPriority, { label: string; className: string; rank: number }> = {
  URGENT: { label: "Urgent", className: "text-crit", rank: 0 },
  HIGH:   { label: "High",   className: "text-warn", rank: 1 },
  NORMAL: { label: "Normal", className: "text-primary", rank: 2 },
  NONE:   { label: "None",   className: "text-muted-foreground/50", rank: 3 },
};

export const PRIORITY_ORDER: TaskPriority[] = ["URGENT", "HIGH", "NORMAL", "NONE"];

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
