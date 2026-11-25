import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

/** HR records that a candidate turned the offer down: the reason, what was said, and what HR did about it. */
export default function OfferWithdrawDialog({ candidateId, name, onClose, onDone }: { candidateId: string; name: string; onClose: () => void; onDone: (candidate: any) => void }) {
  const [reasons, setReasons] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { request<{ success: boolean; data: string[] }>(`/recruitment/rescission-reasons`).then((r) => r.success && setReasons(r.data)).catch(() => {}); }, []);
  const save = async () => {
    setBusy(true);
    try {
      const r = await request<{ success: boolean; candidate?: any; error?: string }>(`/recruitment/candidates/${candidateId}/offer-rescinded`, { method: "POST", body: JSON.stringify({ reason, note, followUp }) });
      if (r.success) { notify.success("Recorded. The offer link no longer works."); onDone(r.candidate); } else notify.error(r.error || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{name} withdrew after the offer</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Reason</Label><Combobox value={reason} onChange={setReason} options={reasons} placeholder="Select the main reason" searchPlaceholder="Search..." /></div>
          <div className="space-y-1"><Label>What the candidate said</Label><textarea className={area} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <div className="space-y-1"><Label>What HR did or will do (for example a counter-offer, or keeping them for later)</Label><textarea className={area} rows={2} value={followUp} onChange={(e) => setFollowUp(e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy || !reason}>Record</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
