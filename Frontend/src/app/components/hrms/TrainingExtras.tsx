import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

interface Event { id: string; title: string; startDate: string; endDate: string | null; venue: string | null; trainer: string | null; status: string }
const pad = (n: number) => String(n).padStart(2, "0");
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

/** The month's trainings: a small month with the training days marked, and the list under it. */
export function TrainingCalendar() {
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState("");
  const key = `${month.y}-${pad(month.m + 1)}`;

  useEffect(() => {
    request<{ success: boolean; data: Event[] }>(`/training/calendar?month=${key}`)
      .then((r) => { setEvents(r.data ?? []); setError(""); })
      .catch((e) => setError(e instanceof Error ? e.message : "We couldn't load the calendar just now. Please try again in a moment."));
  }, [key]);

  const days = new Date(month.y, month.m + 1, 0).getDate();
  const lead = (new Date(month.y, month.m, 1).getDay() + 6) % 7; // weeks start on Monday
  const move = (by: number) => { const d = new Date(month.y, month.m + by, 1); setMonth({ y: d.getFullYear(), m: d.getMonth() }); };
  const on = (day: number) => { const k = `${key}-${pad(day)}`; return events.some((e) => e.startDate <= k && (e.endDate ?? e.startDate) >= k); };

  return (
    <div className="max-w-md space-y-3 rounded-card border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="text-body font-semibold text-foreground">{new Date(month.y, month.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
        <Button size="icon" variant="ghost" aria-label="Next month" onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-caption">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} className="text-muted-foreground">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => (
          <span key={i} className={`flex h-8 items-center justify-center rounded-field ${on(i + 1) ? "bg-primary font-semibold text-primary-foreground" : "text-foreground"}`}>{i + 1}</span>
        ))}
      </div>
      {error && <div className="text-caption text-destructive">{error}</div>}
      <ul className="divide-y divide-border">
        {!error && events.length === 0 && <li className="py-3 text-center text-caption text-muted-foreground">No training this month.</li>}
        {events.map((e) => (
          <li key={e.id} className="py-2">
            <div className="text-body font-medium text-foreground">{e.title}</div>
            <div className="text-caption text-muted-foreground">
              {short(e.startDate)}{e.endDate && e.endDate !== e.startDate ? ` to ${short(e.endDate)}` : ""}{e.venue ? ` · ${e.venue}` : ""}{e.trainer ? ` · ${e.trainer}` : ""}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface TeamRequest { id: string; title: string; startDate: string | null; status: string; people: number }
const STATE: Record<string, string> = { REQUESTED: "With senior management", DECLINED: "Declined", PLANNED: "Planned", ONGOING: "Ongoing", COMPLETED: "Done", CANCELLED: "Cancelled" };

/** A department head asks HR to arrange a training for people in the department. Hidden from everyone else. */
export function RequestTraining() {
  const [data, setData] = useState<{ allowed: boolean; people: { EMPNO: string; name: string }[]; requests: TeamRequest[] } | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [date, setDate] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = () => request<{ success: boolean; allowed: boolean; people: { EMPNO: string; name: string }[]; requests: TeamRequest[] }>(`/training/requests/mine`).then(setData).catch(() => setData(null));
  useEffect(() => { void load(); }, []);
  if (!data?.allowed) return null;

  const send = async () => {
    setBusy(true);
    try {
      await request(`/training/requests`, { method: "POST", body: JSON.stringify({ title, description: about, startDate: date || undefined, employeeIds: chosen }) });
      notify.success("Sent to HR.");
      setTitle(""); setAbout(""); setDate(""); setChosen([]); setOpen(false);
      void load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button className="max-md:w-full" onClick={() => setOpen(true)}>Request training for my team</Button>
      {data.requests.length > 0 && (
        <ul className="divide-y divide-border rounded-card border border-border">
          {data.requests.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="truncate text-body text-foreground">{r.title}</div>
                <div className="text-caption text-muted-foreground">{r.people} {r.people === 1 ? "person" : "people"}{r.startDate ? ` · ${short(r.startDate)}` : ""}</div>
              </div>
              <Badge variant="outline">{STATE[r.status] ?? r.status}</Badge>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={(v) => !v && setOpen(false)}>
        <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto">
          <DialogHeader><DialogTitle>Request training</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="mb-1">Training needed</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><Label className="mb-1">Why (required)</Label><Textarea rows={2} value={about} onChange={(e) => setAbout(e.target.value)} /></div>
            <div><Label className="mb-1">Preferred date (optional)</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div>
              <Label className="mb-1">Who should attend</Label>
              <Combobox value="" onChange={(v) => v && setChosen((p) => [...new Set([...p, v])])} options={data.people.map((p) => ({ value: p.EMPNO, label: p.name }))} placeholder="Add people" searchPlaceholder="Search people..." />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {chosen.map((id) => <Badge key={id} variant="secondary" className="cursor-pointer" onClick={() => setChosen(chosen.filter((x) => x !== id))}>{data.people.find((p) => p.EMPNO === id)?.name ?? id} ×</Badge>)}
              </div>
            </div>
            <Button className="w-full" disabled={busy || !title.trim() || !about.trim() || chosen.length === 0} onClick={send}>{busy ? "Sending..." : "Send to HR"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
