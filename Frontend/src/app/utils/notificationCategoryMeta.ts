import { AtSign, CheckSquare, Clock, ListTodo, Info, type LucideIcon } from "lucide-react";
import type { NotificationCategory } from "../services/hrmsApi";

/**
 * Shared per-category presentation (icon, label, accent) for every place a
 * notification renders - the popover (NotificationBell) and /inbox
 * (InboxPage), F0.4. One source so the two never drift.
 *
 * "system" would be grey per the spec, but the design system's gray/slate/
 * zinc ramps are banned in src/app (RUNBOOK section 4) - muted-foreground
 * is this app's existing neutral role, so it stands in for grey.
 */
export const CATEGORIES: { key: NotificationCategory; label: string; icon: LucideIcon }[] = [
  { key: "mentions", label: "Mentions", icon: AtSign },
  { key: "approvals", label: "Approvals", icon: CheckSquare },
  { key: "reminders", label: "Reminders", icon: Clock },
  { key: "tasks", label: "Tasks", icon: ListTodo },
  { key: "system", label: "System", icon: Info },
];

export const ICON_FOR: Record<NotificationCategory, LucideIcon> = {
  mentions: AtSign,
  approvals: CheckSquare,
  reminders: Clock,
  tasks: ListTodo,
  system: Info,
};

export interface CategoryAccent {
  text: string;
  dot: string;
  rule: string;
}

export const CATEGORY_ACCENT: Record<NotificationCategory, CategoryAccent> = {
  approvals: { text: "text-amber-600", dot: "bg-amber-500", rule: "border-amber-500" },
  tasks: { text: "text-blue-600", dot: "bg-blue-500", rule: "border-blue-500" },
  mentions: { text: "text-violet-600", dot: "bg-violet-500", rule: "border-violet-500" },
  reminders: { text: "text-teal-600", dot: "bg-teal-500", rule: "border-teal-500" },
  system: { text: "text-muted-foreground", dot: "bg-muted-foreground", rule: "border-border" },
};

export const EMPTY_COUNTS: Record<NotificationCategory, number> = {
  mentions: 0,
  approvals: 0,
  reminders: 0,
  tasks: 0,
  system: 0,
};
