import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { SecretInput } from "../ui/secret-input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { pinRemove, pinSet, pinStatus } from "../../services/pinApi";

const six = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 6);

/** Set, change or remove the 6-digit sign-in PIN, from any browser. */
export default function PinSettings() {
  const [has, setHas] = useState(false);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { pinStatus().then((r) => setHas(r.set)).catch(() => {}); }, []);

  const run = async (work: () => Promise<unknown>, said: string, now: boolean) => {
    setBusy(true);
    try { await work(); notify.success(said); setHas(now); setOpen(false); setPassword(""); setPin(""); setAgain(""); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not do that."); }
    finally { setBusy(false); }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin !== again) return notify.error("The two PINs do not match");
    void run(() => pinSet(pin, password), "PIN saved. You can sign in with it on this device.", true);
  };

  const box = (id: string, label: string, value: string, set: (v: string) => void, numeric: boolean) => (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <SecretInput id={id} value={value} onChange={(e) => set(numeric ? six(e.target.value) : e.target.value)} inputMode={numeric ? "numeric" : "text"} autoComplete={numeric ? "new-password" : "current-password"} required />
      </div>
    </div>
  );

  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{has ? "Change PIN" : "Set PIN"}</Button>
      {has && <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(pinRemove, "PIN removed.", false)}>Remove</Button>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{has ? "Change PIN" : "Set PIN"}</DialogTitle></DialogHeader>
          <form onSubmit={save} className="space-y-3">
            {box("pin-current", "Current password", password, setPassword, false)}
            {box("pin-new", "New 6-digit PIN", pin, setPin, true)}
            {box("pin-again", "Type the PIN again", again, setAgain, true)}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy || pin.length !== 6}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
