import { useState } from "react";
import { request } from "../../services/apiClient";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";

type Draft = { id: string; subjectName: string; hodQuote: number | null; hrQuote: number | null; verbalNote: string | null };

/** Change or remove a salary decision while it is still a draft; once sent to the director it stays as it is. */
export default function SalaryDraftActions({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hod, setHod] = useState("");
  const [hr, setHr] = useState("");
  const [note, setNote] = useState("");

  const open = () => { setHod(String(draft.hodQuote ?? "")); setHr(String(draft.hrQuote ?? "")); setNote(draft.verbalNote ?? ""); setEditing(true); };
  const run = async (work: () => Promise<unknown>, said: string) => {
    setBusy(true);
    try { await work(); notify.success(said); setEditing(false); setSure(false); onDone(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not do that."); }
    finally { setBusy(false); }
  };
  const save = () => run(() => request(`/salary-proposals/${draft.id}`, { method: "PATCH", body: JSON.stringify({ hodQuote: hod || null, hrQuote: hr || null, verbalNote: note }) }), "Draft saved.");
  const remove = () => run(() => request(`/salary-proposals/${draft.id}`, { method: "DELETE" }), "Draft deleted.");
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/\D/g, ""));

  return (
    <>
      <Button write size="xs" variant="outline" onClick={open}>Edit</Button>
      {sure
        ? <Button write size="xs" variant="destructive" disabled={busy} onClick={remove}>Confirm delete</Button>
        : <Button write size="xs" variant="ghost" onClick={() => setSure(true)}>Delete</Button>}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{draft.subjectName}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Department head's quote (INR/yr)</Label><Input inputMode="numeric" value={hod} onChange={digits(setHod)} /></div>
            <div className="space-y-1"><Label>HR's quote (INR/yr)</Label><Input inputMode="numeric" value={hr} onChange={digits(setHr)} /></div>
            <div className="space-y-1"><Label>Note</Label><Input value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} disabled={busy}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
