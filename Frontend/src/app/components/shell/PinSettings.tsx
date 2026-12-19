import { useState } from "react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { SecretInput } from "../ui/secret-input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { pinChange } from "../../services/pinApi";

const six = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 6);

/** Change the 6-digit sign-in PIN. */
export default function PinSettings() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin !== again) return notify.error("The two PINs do not match");
    setBusy(true);
    try { await pinChange(current, pin); notify.success("PIN changed."); setOpen(false); setCurrent(""); setPin(""); setAgain(""); }
    catch (err) { notify.error(err instanceof Error ? err.message : "We couldn't change it just now. Please try again."); }
    finally { setBusy(false); }
  };

  const box = (id: string, label: string, value: string, set: (v: string) => void) => (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <SecretInput id={id} value={value} onChange={(e) => set(six(e.target.value))} inputMode="numeric" autoComplete="off" required />
      </div>
    </div>
  );

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Change PIN</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Change PIN</DialogTitle></DialogHeader>
          <form onSubmit={save} className="space-y-3">
            {box("pin-current", "Current PIN", current, setCurrent)}
            {box("pin-new", "New 6-digit PIN", pin, setPin)}
            {box("pin-again", "Type the PIN again", again, setAgain)}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy || pin.length !== 6 || current.length !== 6}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
