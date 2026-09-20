import { AlarmClock } from "lucide-react";

import { cn } from "./utils";
import { dueMeta } from "../../lib/dueDate";

export interface DueDateProps {
  /** "YYYY-MM-DD" or a full ISO string. */
  iso?: string | null;
  /** Task/item is finished - renders muted, no alarm. */
  done?: boolean;
  /** Text shown when there is no date. Default "-". */
  empty?: React.ReactNode;
  /** Extra classes (colour classes here win over the tone class). */
  className?: string;
  /** Hide the alarm icon on overdue. */
  hideAlarm?: boolean;
}

/**
 * A due date rendered as a relative, colour-coded label ("Tomorrow",
 * "3 days ago", "in 5 days"). Overdue is crit + an alarm icon; the next two
 * days are crit; 2-3 days out are warn; further out is normal, then muted.
 * See lib/dueDate.ts for the ramp.
 */
export function DueDate({ iso, done, empty = "-", className, hideAlarm }: DueDateProps) {
  const meta = dueMeta(iso, { done });
  if (!meta) return <span className={cn("text-muted-foreground/40", className)}>{empty}</span>;

  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", meta.className, className)}>
      {meta.alarm && !hideAlarm && <AlarmClock className="size-3.5 shrink-0" />}
      {meta.label}
    </span>
  );
}
