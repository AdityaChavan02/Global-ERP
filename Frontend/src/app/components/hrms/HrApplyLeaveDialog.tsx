import { useEffect, useMemo, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Checkbox } from "../ui/checkbox";
import { Combobox } from "../ui/combobox";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { hrmsApi, LeaveType, LEAVE_TYPE_LABELS } from "../../services/hrmsApi";
import { Hint } from "../ui/hint";

const TYPES: LeaveType[] = ["CL", "UNPAID"];

/** HR only: apply leave on someone's behalf. It is approved and applied at once (no manager step). */
export default function HrApplyLeaveDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; onDone: () => void }) {
  const [people, setPeople] = useState<{ empNo: string; name: string }[]>([]);
  const [empNo, setEmpNo] = useState("");
  const [leaveType, setLeaveType] = useState<LeaveType>("CL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [halfDay, setHalfDay] = useState(false);
  const [session, setSession] = useState<"FIRST" | "SECOND">("FIRST");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || people.length > 0) return;
    hrmsApi.listEmployees({ limit: 100 }).then((r) => setPeople((r.data ?? []).map((e: any) => ({ empNo: e.EMPNO, name: e.name })))).catch(() => undefined);
  }, [open, people.length]);

  const options = useMemo(() => people.map((p) => ({ value: p.empNo, label: `${p.name} (${p.empNo})` })), [people]);

  const reset = () => { setEmpNo(""); setLeaveType("CL"); setStartDate(""); setEndDate(""); setHalfDay(false); setSession("FIRST"); setReason(""); setError(null); };

  async function submit() {
    setError(null);
    if (!empNo) { setError("Choose the person."); return; }
    if (!startDate) { setError("Choose the leave date."); return; }
    const end = endDate || startDate;
    if (end < startDate) { setError("The end date is before the start date."); return; }
    if (halfDay && end !== startDate) { setError("A half day is a single date. Make the start and end date the same."); return; }
    setBusy(true);
    try {
      await hrmsApi.applyLeaveForEmployee(empNo, { leaveType, startDate, endDate: end, halfDay, halfDaySession: halfDay ? session : undefined, reason: reason.trim() || undefined });
      notify.success("Leave applied and approved.");
      reset();
      onOpenChange(false);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't apply the leave just now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Apply leave for someone</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="flex justify-end"><Hint>HR only. The leave is approved straight away and applied: the balance goes down, and attendance and payroll count the days as leave. Past dates are allowed.</Hint></div>
          <div className="space-y-1">
            <Label>Person</Label>
            <Combobox value={empNo} onChange={setEmpNo} options={options} placeholder="Choose a person" searchPlaceholder="Search people..." />
          </div>
          <div className="space-y-1">
            <Label>Leave type</Label>
            <Select value={leaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{LEAVE_TYPE_LABELS[t]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>From</Label><DatePicker value={startDate || null} onChange={(v) => setStartDate(v ?? "")} className="w-full" /></div>
            <div className="space-y-1"><Label>To</Label><DatePicker value={endDate || null} onChange={(v) => setEndDate(v ?? "")} className="w-full" /></div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="hr-half" checked={halfDay} onCheckedChange={(v) => setHalfDay(v === true)} />
            <Label htmlFor="hr-half" className="font-normal">Half day</Label>
            {halfDay && (
              <Select value={session} onValueChange={(v) => setSession(v as "FIRST" | "SECOND")}>
                <SelectTrigger className="w-40 h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="FIRST">First half off</SelectItem>
                  <SelectItem value="SECOND">Second half off</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1"><Label>Reason (required)</Label><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          {error && <div className="text-caption text-destructive">{error}</div>}
        </div>
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy || !reason.trim()} onClick={submit}>{busy ? "Applying..." : "Apply and approve"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
