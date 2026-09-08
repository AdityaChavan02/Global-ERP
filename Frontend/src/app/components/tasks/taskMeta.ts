import type { TaskStatus, TaskPriority, Task } from "../../services/tasksApi";

import { Clock, Clock3, Clock8, ClockAlert, PauseCircle, CheckCircle2, type LucideIcon } from "lucide-react";

/**
 * Status presentation, on the design tokens (no raw tailwind color scales).
 * - `dot`  a small solid indicator (list group headers, board pills)
 * - `bg` / `text`  the status chip fill + on-fill text. Every status is a
 *   *light tint of its own hue with dark, same-hue text* - no white-on-solid
 *   chips (they read as alerts). "To Do" is a neutral grey tint with dark
 *   text.
 * - `iconColor`  the status icon colour when it sits on a transparent /
 *   ringed circle (list status control, board card, calendar/gantt dots)
 * - `tint`  a faint container wash for the board column
 */
export const STATUS_META: Record<TaskStatus, { label: string; dot: string; bg: string; text: string; iconColor: string; tint: string; icon: LucideIcon }> = {
  TO_DO:           { label: "To Do",           dot: "bg-muted-foreground/60", bg: "bg-muted-foreground/[0.13]", text: "text-foreground/80",   iconColor: "text-muted-foreground", tint: "bg-muted/40",        icon: Clock },
  PLANNING:        { label: "Planning",        dot: "bg-chart-5",             bg: "bg-chart-5/15",             text: "text-chart-5",         iconColor: "text-chart-5",          tint: "bg-chart-5/[0.06]",  icon: Clock3 },
  IN_PROGRESS:     { label: "In Progress",     dot: "bg-primary",             bg: "bg-primary/[0.12]",         text: "text-primary",         iconColor: "text-primary",          tint: "bg-primary/[0.055]", icon: Clock8 },
  AT_RISK:         { label: "At Risk",         dot: "bg-crit",                bg: "bg-crit/[0.13]",            text: "text-crit",            iconColor: "text-crit",             tint: "bg-crit-soft",       icon: ClockAlert },
  UPDATE_REQUIRED: { label: "Update Required", dot: "bg-warn",                bg: "bg-warn/15",                text: "text-warn",            iconColor: "text-warn",             tint: "bg-warn-soft",       icon: ClockAlert },
  ON_HOLD:         { label: "On Hold",         dot: "bg-chart-4",             bg: "bg-chart-4/15",             text: "text-chart-4",         iconColor: "text-chart-4",          tint: "bg-chart-4/[0.07]",  icon: PauseCircle },
  COMPLETE:        { label: "Complete",        dot: "bg-good",                bg: "bg-good/15",                text: "text-good",            iconColor: "text-good",             tint: "bg-good-soft",       icon: CheckCircle2 },
};

/** Column order for the board and list grouping. */
export const STATUS_ORDER: TaskStatus[] = [
  "TO_DO", "PLANNING", "IN_PROGRESS", "AT_RISK", "UPDATE_REQUIRED", "ON_HOLD", "COMPLETE",
];

export const PRIORITY_META: Record<TaskPriority, { label: string; className: string; rank: number; flagColor: string }> = {
  URGENT: { label: "Urgent", className: "text-crit font-bold",            rank: 0, flagColor: "text-crit fill-crit" },
  HIGH:   { label: "High",   className: "text-warn font-bold",            rank: 1, flagColor: "text-warn fill-warn" },
  NORMAL: { label: "Normal", className: "text-primary font-bold",         rank: 2, flagColor: "text-primary fill-primary" },
  NONE:   { label: "None",   className: "text-muted-foreground font-bold", rank: 3, flagColor: "text-muted-foreground/40 fill-muted-foreground/40" },
};

export const PRIORITY_ORDER: TaskPriority[] = ["URGENT", "HIGH", "NORMAL", "NONE"];

export function hashColor(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  const COLORS = [
    "bg-chart-1/15 text-chart-1", "bg-chart-2/15 text-chart-2", "bg-chart-3/15 text-chart-3",
    "bg-chart-4/20 text-chart-4", "bg-chart-5/15 text-chart-5", "bg-chart-6/15 text-chart-6",
    "bg-primary/15 text-primary",
  ];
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
