import { useState } from "react";
import { Eye, Send } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { API_BASE, refreshOnce } from "../../services/apiClient";
import { recruitmentApi, RecruitmentCandidate } from "../../services/recruitmentApi";
import { hiringLabel } from "./HiringTypeFields";

/** The details HR confirms before the appointment letter and the joining forms go to the candidate. */
export default function AppointmentLetterDialog({
  candidate, onClose, onSent,
}: { candidate: RecruitmentCandidate; onClose: () => void; onSent: (c: RecruitmentCandidate, emailed: boolean, url: string) => void }) {
  const [joiningDate, setJoiningDate] = useState("");
  const [designation, setDesignation] = useState(candidate.positionTitle);
  const [ctc, setCtc] = useState((candidate.offeredCtc ?? "").replace(/[^\d]/g, ""));
  const [reportingTo, setReportingTo] = useState("");
  const [location, setLocation] = useState("Pune");
  const [busy, setBusy] = useState(false);
  const body = { joiningDate, designation: designation.trim(), annualCtc: ctc || undefined, reportingTo: reportingTo.trim() || undefined, workLocation: location.trim() || undefined };

  const preview = async () => {
    if (!joiningDate) { notify.error("Choose the joining date first."); return; }
    setBusy(true);
    try {
      const send = () => fetch(`${API_BASE}/recruitment/candidates/${candidate.id}/appointment-letter/preview`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body),
      });
      let res = await send();
      if (res.status === 401 && (await refreshOnce())) res = await send();
      if (!res.ok) { notify.error("We couldn't draw the letter just now. Please try again."); return; }
      const url = URL.createObjectURL(await res.blob());
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { notify.error("We couldn't draw the letter just now. Please try again."); }
    finally { setBusy(false); }
  };

  const send = async () => {
    if (!joiningDate) { notify.error("Choose the joining date."); return; }
    setBusy(true);
    try {
      const r = await recruitmentApi.startOnboarding(candidate.id, body);
      if (!r.success) { notify.error((r as any).error || "We couldn't send that just now. Please try again."); return; }
      onSent(r.candidate, r.emailed, r.candidatePortalUrl);
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Appointment letter for {candidate.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-caption text-muted-foreground">
            {hiringLabel(candidate.hiringType) ? `${hiringLabel(candidate.hiringType)}. ` : ""}The letter goes to {candidate.email} together with the joining forms.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Joining date</Label><Input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} /></div>
            <div className="space-y-1"><Label>Annual CTC (INR)</Label><Input inputMode="numeric" value={ctc} onChange={(e) => setCtc(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 480000" /></div>
          </div>
          <div className="space-y-1"><Label>Designation</Label><Input value={designation} onChange={(e) => setDesignation(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Reporting to</Label><Input value={reportingTo} onChange={(e) => setReportingTo(e.target.value)} placeholder="Name of manager" /></div>
            <div className="space-y-1"><Label>Place of work</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} /></div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="outline" onClick={preview} disabled={busy}><Eye className="w-3.5 h-3.5" /> Preview letter</Button>
          <Button onClick={send} disabled={busy}><Send className="w-3.5 h-3.5" /> {busy ? "Sending." : "Send letter and forms"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
