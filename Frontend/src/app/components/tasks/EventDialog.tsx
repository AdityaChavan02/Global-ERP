import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { DatePicker } from "../ui/date-picker";
import { TimePicker } from "../ui/time-picker";
import { calendarApi, CalendarEvent } from "../../services/tasksApi";

export default function EventDialog({
  open,
  event,
  defaultDate,
  projectId,
  onClose,
  onSaved,
}: {
  open: boolean;
  event: CalendarEvent | null;
  defaultDate: string | null;
  projectId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(event?.title ?? "");
    setDate(event?.date ?? defaultDate ?? "");
    setStartTime(event?.startTime ?? "");
    setEndTime(event?.endTime ?? "");
    setLocation(event?.location ?? "");
    setDescription(event?.description ?? "");
  }, [open, event, defaultDate]);

  const save = async () => {
    if (!title.trim() || !date) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(), date,
        startTime: startTime || undefined, endTime: endTime || undefined,
        allDay: !startTime, location: location || undefined,
        description: description || undefined,
        projectId: projectId ?? null,
      };
      if (event) await calendarApi.update(event.id, payload);
      else await calendarApi.create(payload);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };
  const del = async () => {
    if (!event) return;
    setSaving(true);
    try { await calendarApi.remove(event.id); onSaved(); onClose(); } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent centered className="sm:max-w-md">
        <DialogHeader><DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label className="mb-1">Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></div>
          <div><Label className="mb-1">Date</Label><DatePicker value={date || null} onChange={(v) => setDate(v ?? "")} className="w-full" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="mb-1">Start time</Label><TimePicker value={startTime || null} onChange={(v) => setStartTime(v ?? "")} step={15} className="w-full" /></div>
            <div><Label className="mb-1">End time</Label><TimePicker value={endTime || null} onChange={(v) => setEndTime(v ?? "")} step={15} minTime={startTime || undefined} className="w-full" /></div>
          </div>
          <div><Label className="mb-1">Location</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Optional" /></div>
          <div><Label className="mb-1">Notes</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></div>
        </div>
        <DialogFooter className="justify-between @md:justify-between">
          {event ? <Button variant="ghost" size="sm" onClick={del} disabled={saving} className="text-crit">Delete</Button> : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={saving || !title.trim() || !date}>{saving ? "Saving..." : "Save"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
