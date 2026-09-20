import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { DatePicker } from "../ui/date-picker";
import { DateTimePicker } from "../ui/date-time-picker";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { hrmsApi, AttendanceRecord } from "../../services/hrmsApi";

/** ISO-Z instant -> the "YYYY-MM-DDTHH:mm" local string DateTimePicker wants. */
function toLocalInput(iso: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "not recorded";

/**
 * File a request to correct a working day's punch in / out. Pick the day,
 * see what the biometric device recorded, edit the times, add a mandatory
 * note; it goes to the reporting manager and, on approval, the attendance
 * record for that day is updated.
 */
export function RegulariseDrawer({
  open,
  onClose,
  onSubmitted,
  initialDate,
}: {
  open: boolean;
  onClose: () => void;
  onSubmitted: () => void;
  initialDate?: string | null;
}) {
  const [date, setDate] = useState<string | null>(initialDate ?? null);
  const [record, setRecord] = useState<AttendanceRecord | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [punchIn, setPunchIn] = useState<string | undefined>();
  const [punchOut, setPunchOut] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reset each time the drawer opens (setState-in-render).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDate(initialDate ?? null);
      setRecord(null);
      setLoadedFor(null);
      setPunchIn(undefined);
      setPunchOut(undefined);
      setNote("");
    }
  }

  useEffect(() => {
    if (!open || !date) return;
    let cancelled = false;
    hrmsApi
      .listMyAttendance(date.slice(0, 7))
      .then((res) => {
        if (cancelled) return;
        const found = (res.data ?? []).find((r) => r.date.slice(0, 10) === date) ?? null;
        setRecord(found);
        setPunchIn(toLocalInput(found?.punchIn ?? null) ?? (found ? undefined : `${date}T09:30`));
        setPunchOut(toLocalInput(found?.punchOut ?? null) ?? (found ? undefined : `${date}T18:30`));
        setLoadedFor(date);
      })
      .catch(() => { if (!cancelled) { setRecord(null); setLoadedFor(date); } });
    return () => { cancelled = true; };
  }, [open, date]);

  const recordLoading = !!date && loadedFor !== date;

  const submit = async () => {
    if (!date) { notify.error("Pick a working day."); return; }
    if (!note.trim()) { notify.error("Add a note explaining the correction."); return; }
    if (!punchIn && !punchOut) { notify.error("Set at least one of the times."); return; }
    setSubmitting(true);
    try {
      await hrmsApi.createRegularisation({
        date,
        requestedPunchIn: punchIn ?? null,
        requestedPunchOut: punchOut ?? null,
        note: note.trim(),
      });
      notify.success("Regularisation request sent to your reporting manager.");
      onSubmitted();
      onClose();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send the request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResizableDrawer open={open} onClose={onClose} title="Regularise attendance" size="content">
      <div className="space-y-5 p-5">
        <div>
          <Label className="mb-1.5">Working day</Label>
          <DatePicker value={date} onChange={(v) => setDate(v ?? null)} className="w-full" maxDate={new Date()} />
        </div>

        {date && (
          <div className="rounded-field border border-border bg-muted/40 px-3 py-2 text-caption text-muted-foreground">
            {recordLoading ? (
              <span className="inline-flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking the device record...</span>
            ) : record ? (
              <>Biometric device recorded: <span className="font-medium text-foreground">{fmtTime(record.punchIn)}</span> in, <span className="font-medium text-foreground">{fmtTime(record.punchOut)}</span> out.</>
            ) : (
              <>No attendance record on file for that day.</>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3">
          <div>
            <Label className="mb-1.5">Corrected punch in</Label>
            <DateTimePicker value={punchIn ?? null} onChange={setPunchIn} className="w-full" />
          </div>
          <div>
            <Label className="mb-1.5">Corrected punch out</Label>
            <DateTimePicker value={punchOut ?? null} onChange={setPunchOut} className="w-full" />
          </div>
        </div>

        <div>
          <Label className="mb-1.5">Note <span className="text-crit">*</span></Label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Why does this day need correcting? (required)"
            className="w-full rounded-field border border-border bg-input-background p-3 text-body outline-none focus:border-primary"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={submitting || !date || !note.trim()}>
            {submitting ? "Sending..." : "Submit for approval"}
          </Button>
        </div>
      </div>
    </ResizableDrawer>
  );
}
