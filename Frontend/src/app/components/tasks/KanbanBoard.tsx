import { useMemo, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Input } from "../ui/input";

/**
 * The presentational Kanban board shared by the Tasks "Board" view and the
 * PMG Weekly Scrum. Data-agnostic: it renders columns, wires drag-and-drop
 * and the inline "add" input, and delegates the card and the persistence to
 * the caller. TaskBoardView and the PMG scrum tab both build their columns
 * and cards, then hand them here so the two boards look identical.
 */

export interface KanbanColumn {
  id: string;
  label: string;
  /** text-colour class for the column-header label (flat, no pill) */
  pillClass: string;
  /** classes for the dot next to the label (optional) */
  dotClass?: string;
  /** faint wash for the whole column */
  tintClass: string;
}

export default function KanbanBoard<T>({
  columns,
  items,
  getId,
  getColumnId,
  renderCard,
  onMove,
  onAdd,
  addPlaceholder = "Task name...",
  columnWidth = "w-72",
  emptyHint,
}: {
  columns: KanbanColumn[];
  items: T[];
  getId: (item: T) => string;
  getColumnId: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  onMove: (columnId: string, itemId: string) => void | Promise<void>;
  onAdd?: (columnId: string, title: string) => void | Promise<void>;
  addPlaceholder?: string;
  columnWidth?: string;
  emptyHint?: string;
}) {
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [dragOver, setDragOver] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const g: Record<string, T[]> = {};
    for (const c of columns) g[c.id] = [];
    for (const it of items) (g[getColumnId(it)] ??= []).push(it);
    return g;
  }, [columns, items, getColumnId]);

  const commitAdd = async (columnId: string) => {
    const t = newTitle.trim();
    setNewTitle("");
    setAddingIn(null);
    if (t && onAdd) await onAdd(columnId, t);
  };

  const drop = async (columnId: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData("text/kanban");
    if (id) await onMove(columnId, id);
  };

  return (
    <div className="flex gap-2.5 overflow-x-auto scroll-thin pb-2">
      {columns.map((col) => (
        <div
          key={col.id}
          onDragOver={(e) => { e.preventDefault(); setDragOver(col.id); }}
          onDragLeave={() => setDragOver((d) => (d === col.id ? null : d))}
          onDrop={(e) => drop(col.id, e)}
          className={`${columnWidth} shrink-0 rounded-card p-1.5 flex flex-col gap-1.5 border ${
            dragOver === col.id ? "border-primary/50 bg-primary/5" : `border-border/60 ${col.tintClass}`
          }`}
        >
          <div className="flex items-center gap-2 px-1 py-1">
            <span className={`text-overline font-semibold flex items-center gap-1.5 ${col.pillClass}`}>
              {col.dotClass && <span className={`w-1.5 h-1.5 rounded-full ${col.dotClass}`} />}
              {col.label}
            </span>
            <span className="text-caption text-muted-foreground">{grouped[col.id]?.length ?? 0}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            {(grouped[col.id] ?? []).map((it) => (
              <div
                key={getId(it)}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/kanban", getId(it))}
              >
                {renderCard(it)}
              </div>
            ))}
            {emptyHint && (grouped[col.id]?.length ?? 0) === 0 && addingIn !== col.id && (
              <p className="px-2 py-3 text-overline text-muted-foreground/70 text-center">{emptyHint}</p>
            )}
          </div>

          {onAdd && (
            addingIn === col.id ? (
              <Input
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitAdd(col.id);
                  if (e.key === "Escape") { setAddingIn(null); setNewTitle(""); }
                }}
                onBlur={() => commitAdd(col.id)}
                placeholder={addPlaceholder}
                className="h-8 text-caption mt-1"
              />
            ) : (
              <button
                onClick={() => setAddingIn(col.id)}
                className="flex items-center gap-1.5 px-2 py-1.5 text-caption text-muted-foreground hover:text-primary transition-colors"
              >
                <Plus className="w-4 h-4" /> Add task
              </button>
            )
          )}
        </div>
      ))}
    </div>
  );
}
