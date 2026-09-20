import { X } from "lucide-react";

import { cn } from "../ui/utils";
import type { TaskStatus } from "../../services/tasksApi";
import { STATUS_META, tagColor } from "./taskMeta";

/**
 * Flat chips - the text is the colour, no pill, no fill. Status carries a
 * small same-hue dot; tags are just coloured words. Used everywhere a task
 * status / tag is shown.
 */

export function StatusChip({
  status,
  className,
  hideDot,
}: {
  status: TaskStatus;
  className?: string;
  hideDot?: boolean;
}) {
  const m = STATUS_META[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap font-medium", m.text, className)}>
      {!hideDot && <span className={cn("size-1.5 shrink-0 rounded-full", m.dot)} />}
      {m.label}
    </span>
  );
}

export function TagChip({
  tag,
  onRemove,
  className,
}: {
  tag: string;
  onRemove?: () => void;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5 whitespace-nowrap font-medium", tagColor(tag), className)}>
      {tag}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${tag}`}
          onClick={onRemove}
          className="text-current/60 hover:text-crit"
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}
