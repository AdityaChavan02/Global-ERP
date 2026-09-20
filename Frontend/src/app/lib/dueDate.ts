/**
 * One relative-due model for the whole product - tasks, PMG deliverables,
 * design register targets, anything with a deadline. Wall-clock dates
 * ("YYYY-MM-DD" or a full ISO string); no timezone maths.
 *
 * Colour ramp (deliberately gentle - only what needs action is loud):
 *
 *   overdue        crit  + alarm icon
 *   today / +1d    crit
 *   +2 / +3 days   warn
 *   +4 .. +7 days  foreground (normal)
 *   +8 days on     muted
 *   done / no date muted
 */

export type DueTone = "overdue" | "urgent" | "soon" | "normal" | "far" | "done";

export interface DueMeta {
  /** "Today", "Tomorrow", "Yesterday", "3 days ago", "in 5 days", "12 Aug 2026". */
  label: string;
  tone: DueTone;
  /** Whole days from today (negative = past). */
  days: number;
  /** Tailwind text-colour class for the label. */
  className: string;
  /** Show an alarm-clock icon next to the label. */
  alarm: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const TONE_CLASS: Record<DueTone, string> = {
  overdue: "text-crit font-semibold",
  urgent: "text-crit",
  soon: "text-warn",
  normal: "text-foreground",
  far: "text-muted-foreground",
  done: "text-muted-foreground",
};

function toDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  const d = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dueMeta(iso?: string | null, opts?: { done?: boolean }): DueMeta | null {
  if (!iso) return null;
  const due = toDate(iso);
  if (!due) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);

  const dateLabel = `${String(due.getDate()).padStart(2, "0")} ${MONTHS[due.getMonth()]} ${due.getFullYear()}`;

  if (opts?.done) {
    const label = days === 0 ? "Today" : days === -1 ? "Yesterday" : days < 0 ? `${-days} days ago` : dateLabel;
    return { label, tone: "done", days, className: TONE_CLASS.done, alarm: false };
  }

  let tone: DueTone;
  let label: string;
  if (days < 0) {
    tone = "overdue";
    label = days === -1 ? "Yesterday" : `${-days} days ago`;
  } else if (days === 0) {
    tone = "urgent";
    label = "Today";
  } else if (days === 1) {
    tone = "urgent";
    label = "Tomorrow";
  } else if (days <= 3) {
    tone = "soon";
    label = `in ${days} days`;
  } else if (days <= 7) {
    tone = "normal";
    label = `in ${days} days`;
  } else {
    tone = "far";
    label = dateLabel;
  }

  return { label, tone, days, className: TONE_CLASS[tone], alarm: tone === "overdue" };
}
