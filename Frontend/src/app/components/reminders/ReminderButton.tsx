import { useEffect, useState } from "react";
import { BellPlus, BellRing } from "lucide-react";
import ReminderDialog from "./ReminderDialog";
import { remindersApi, type Reminder } from "../../services/remindersApi";

// Every bell on a page reads the same list, asked for once.
let shared: Promise<Reminder[]> | null = null;
let askedAt = 0;
function scheduled(fresh = false): Promise<Reminder[]> {
  if (fresh || !shared || Date.now() - askedAt > 15_000) {
    askedAt = Date.now();
    shared = remindersApi.list({ status: "SCHEDULED" })
      .then((r) => (r.success ? r.data : []))
      .catch(() => { shared = null; return []; });
  }
  return shared;
}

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

  const refresh = (fresh = false) => {
    void scheduled(fresh).then((all) => setCount(all.filter((r) => r.entityType === entityType && r.entityId === entityId).length));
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
          onSaved={() => { setOpen(false); refresh(true); }}
        />
      )}
    </>
  );
}
