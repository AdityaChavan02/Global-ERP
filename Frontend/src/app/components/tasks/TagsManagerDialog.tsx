import { useState } from "react";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

let MOCK_TAGS = [
  { id: "1", text: "Urgent", color: "#f87171" },
  { id: "2", text: "Frontend", color: "#60a5fa" },
  { id: "3", text: "Backend", color: "#34d399" },
  { id: "4", text: "Design", color: "#a78bfa" },
];

function SortableTagItem({ tag, onDelete }: { tag: any, onDelete: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: tag.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 p-2 bg-card border border-border rounded-lg mb-2">
      <div {...attributes} {...listeners} className="cursor-grab hover:bg-muted p-1 rounded text-muted-foreground active:cursor-grabbing">
        <GripVertical className="w-4 h-4" />
      </div>
      <div className="w-4 h-4 rounded-full" style={{ backgroundColor: tag.color }} />
      <span className="flex-1 text-sm">{tag.text}</span>
      <button onClick={() => onDelete(tag.id)} className="text-muted-foreground hover:text-red-500 p-1">
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}

export function TagsManagerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tags, setTags] = useState(MOCK_TAGS);
  const [newTagText, setNewTagText] = useState("");
  const [newTagColor, setNewTagColor] = useState("#3b82f6");

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: any) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setTags((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        const newItems = arrayMove(items, oldIndex, newIndex);
        MOCK_TAGS = newItems;
        return newItems;
      });
    }
  };

  const handleAdd = () => {
    if (!newTagText.trim()) return;
    const newTag = { id: Math.random().toString(), text: newTagText.trim(), color: newTagColor };
    const newTags = [...tags, newTag];
    setTags(newTags);
    MOCK_TAGS = newTags;
    setNewTagText("");
  };

  const handleDelete = (id: string) => {
    const newTags = tags.filter((t) => t.id !== id);
    setTags(newTags);
    MOCK_TAGS = newTags;
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Manage My Tags</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Input type="color" value={newTagColor} onChange={(e) => setNewTagColor(e.target.value)} className="w-12 h-10 p-1" />
            <Input value={newTagText} onChange={(e) => setNewTagText(e.target.value)} placeholder="New tag name" className="flex-1" onKeyDown={(e) => e.key === "Enter" && handleAdd()} />
            <Button onClick={handleAdd} size="icon"><Plus className="w-4 h-4" /></Button>
          </div>
          <div className="max-h-[300px] overflow-y-auto">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={tags} strategy={verticalListSortingStrategy}>
                {tags.map((tag) => (
                  <SortableTagItem key={tag.id} tag={tag} onDelete={handleDelete} />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
