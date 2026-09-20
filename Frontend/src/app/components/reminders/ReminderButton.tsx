import { useEffect, useState } from "react";
import { BellPlus, BellRing } from "lucide-react";
import ReminderDialog from "./ReminderDialog";
import { remindersApi } from "../../services/remindersApi";

/**
 * A small bell that opens the shared ReminderDialog pre-linked to one entity.
 * Drop it into any row menu or detail-panel header:
 *   <ReminderButton entityType="task" entityId={task.id} title={task.name} />
 */
export default function ReminderButton({
  entityType, entityId, title, size = "sm", className = "",
}: {
  entityType: string;
  entityId: string;
  title?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);

  const refresh = () => {
    remindersApi.list({ entityType, entityId, status: "SCHEDULED" })
      .then((r) => setCount(r.success ? r.data.length : 0))
      .catch(() => {});
  };
  useEffect(() => { refresh(); }, [entityType, entityId]); // eslint-disable-line react-hooks/exhaustive-deps

  const icon = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={count > 0 ? `${count} reminder${count > 1 ? "s" : ""} set` : "Set a reminder"}
        className={`inline-flex items-center gap-1 rounded-field px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors ${className}`}
      >
        {count > 0 ? <BellRing className={`${icon} text-primary`} /> : <BellPlus className={icon} />}
        {count > 0 && <span className="text-caption tabular">{count}</span>}
      </button>
      {open && (
        <ReminderDialog
          open
          onClose={() => setOpen(false)}
          entityType={entityType}
          entityId={entityId}
          defaultTitle={title}
          onSaved={() => { setOpen(false); refresh(); }}
        />
      )}
    </>
  );
}
