import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { DatePicker } from "../ui/date-picker";
import { TimePicker } from "../ui/time-picker";
import { notify } from "../ui/notify";
import { remindersApi, Reminder, ReminderFrequency } from "../../services/remindersApi";

const FREQ: { value: ReminderFrequency; label: string }[] = [
  { value: "ONCE", label: "Once" },
  { value: "DAILY", label: "Every day" },
  { value: "WEEKLY", label: "Every week" },
  { value: "MONTHLY", label: "Every month" },
];

// Default: tomorrow 09:00 local.
function defaultDue() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

/**
 * Shared "set a reminder" drawer. Used from the notification panel's 3-dot
 * menu and from the per-row bell buttons across tasks / projects / leave /
 * candidates / exit cases.
 */
export default function ReminderDialog({
  open, onClose, entityType, entityId, defaultTitle, existing, onSaved,
}: {
  open: boolean;
  onClose: () => void;
  entityType?: string | null;
  entityId?: string | null;
  defaultTitle?: string;
  existing?: Reminder | null;
  onSaved?: (r: Reminder) => void;
}) {
  const [title, setTitle] = useState(() => existing?.title ?? defaultTitle ?? "");
  const [note, setNote] = useState(() => existing?.note ?? "");
  const seed = existing ? new Date(existing.dueAt) : defaultDue();
  const [date, setDate] = useState<string>(() => seed.toISOString().slice(0, 10));
  const [time, setTime] = useState<string>(() => seed.toTimeString().slice(0, 5));
  const [frequency, setFrequency] = useState<ReminderFrequency>(() => existing?.frequency ?? "ONCE");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!title.trim()) { notify.error("Give the reminder a title."); return; }
    const dueAt = new Date(`${date}T${time || "09:00"}`);
    if (Number.isNaN(dueAt.getTime())) { notify.error("Pick a valid date and time."); return; }
    setBusy(true);
    try {
      const body = { title: title.trim(), note: note.trim() || null, dueAt: dueAt.toISOString(), frequency,
        entityType: entityType ?? existing?.entityType ?? null, entityId: entityId ?? existing?.entityId ?? null };
      const res = existing
        ? await remindersApi.update(existing.id, body)
        : await remindersApi.create(body);
      if (res.success) {
        notify.success(existing ? "Reminder updated." : "Reminder set.");
        onSaved?.(res.data);
        onClose();
      } else {
        notify.error(res.message || "Could not save the reminder.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader>
          <DialogTitle>{existing ? "Edit reminder" : "Set a reminder"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-caption">Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What to remember" autoFocus />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Note (optional)</Label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Any detail"
              className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-caption">Date</Label>
              <DatePicker value={date || null} onChange={(v) => setDate(v ?? "")} size="sm" className="w-full" />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Time</Label>
              <TimePicker value={time || null} onChange={(v) => setTime(v ?? "")} step={15} size="sm" className="w-full" />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Repeat</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as ReminderFrequency)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{FREQ.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving." : existing ? "Save" : "Set reminder"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
