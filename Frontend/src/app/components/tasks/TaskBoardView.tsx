import { Flag, MessageSquare, ListChecks, Tag } from "lucide-react";
import { Task, TaskStatus, tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { STATUS_META, STATUS_ORDER, PRIORITY_META } from "./taskMeta";
import { Avatar } from "../ui/avatar";
import { DueDate } from "../ui/due-date";
import KanbanBoard, { KanbanColumn } from "./KanbanBoard";

function Card({ task, directory, onOpen }: { task: Task; directory: DirectoryEmployee[]; onOpen: (id: string) => void }) {
  const sub = task._count?.subtasks ?? 0;
  return (
    <button
      onClick={() => onOpen(task.id)}
      className="w-full text-left bg-card rounded-field p-2.5 shadow-flat hover:shadow-raised transition-shadow space-y-1.5 cursor-grab active:cursor-grabbing"
    >
      <div className="text-caption text-foreground leading-snug">{task.title}</div>
      <div className="flex items-center gap-2 flex-wrap text-overline text-muted-foreground mb-2">
        {sub > 0 && <span>{sub} subtasks</span>}
        {(task.checklist?.length ?? 0) > 0 && (
          <span className="inline-flex items-center gap-0.5">
            <ListChecks className="w-3 h-3" />{task.checklist.filter((c) => c.done).length}/{task.checklist.length}
          </span>
        )}
        {task._count?.comments ? <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{task._count.comments}</span> : null}
        {task.projectId && <span className="font-mono text-primary">{task.projectId}</span>}
      </div>
      <div className="flex items-center gap-1.5 mt-3">
        {task.assignees.length > 0 && (
          <div className="flex -space-x-1.5" title={task.assignees.map((a) => directory.find((d) => d.EMPNO === a.employeeId)?.name ?? a.employeeId).join(", ")}>
            {task.assignees.slice(0, 3).map((a) => {
              const emp = directory.find((d) => d.EMPNO === a.employeeId);
              return <Avatar key={a.employeeId} name={emp?.name ?? a.employeeId} photo={emp?.photoDataUrl} size={24} className="ring-2 ring-card" />;
            })}
            {task.assignees.length > 3 && (
              <span className="h-6 w-6 rounded-full bg-muted text-muted-foreground text-overline flex items-center justify-center ring-2 ring-card">+{task.assignees.length - 3}</span>
            )}
          </div>
        )}
        {task.dueDate && (
          <DueDate
            iso={task.dueDate}
            done={task.status === "COMPLETE"}
            className="text-overline rounded-full border border-border px-2 py-0.5"
          />
        )}
        {task.priority !== "NONE" && (
          <div className="w-6 h-6 rounded-full border border-border flex items-center justify-center text-muted-foreground" title={PRIORITY_META[task.priority].label}>
            <Flag className={`w-3 h-3 ${PRIORITY_META[task.priority].className}`} />
          </div>
        )}
        {(task.tags?.length ?? 0) > 0 && (
          <div className="w-6 h-6 rounded-full border border-border flex items-center justify-center text-muted-foreground" title={task.tags?.join(", ")}>
            <Tag className="w-3 h-3" />
          </div>
        )}
      </div>
    </button>
  );
}

const COLUMNS: KanbanColumn[] = STATUS_ORDER.map((s) => ({
  id: s,
  label: STATUS_META[s].label,
  pillClass: STATUS_META[s].text,
  dotClass: STATUS_META[s].dot,
  tintClass: STATUS_META[s].tint,
}));

export default function TaskBoardView({
  tasks,
  directory,
  projectId,
  onOpen,
  onReload,
}: {
  tasks: Task[];
  directory: DirectoryEmployee[];
  projectId?: string;
  onOpen: (id: string) => void;
  onReload: () => void;
}) {
  return (
    <KanbanBoard<Task>
      columns={COLUMNS}
      items={tasks}
      getId={(t) => t.id}
      getColumnId={(t) => t.status}
      renderCard={(t) => <Card task={t} directory={directory} onOpen={onOpen} />}
      onMove={async (status, id) => {
        const t = tasks.find((x) => x.id === id);
        if (!t || t.status === status) return;
        await tasksApi.update(id, { status: status as TaskStatus });
        onReload();
      }}
      onAdd={async (status, title) => {
        await tasksApi.create({ title, status: status as TaskStatus, projectId: projectId ?? null });
        onReload();
      }}
    />
  );
}
