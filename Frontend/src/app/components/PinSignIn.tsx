import { useState } from "react";
import { Lock, Smartphone, KeyRound } from "lucide-react";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { SecretInput } from "./ui/secret-input";
import { pinSignIn, pinWithCode } from "../services/pinApi";
import type { LoginResponse } from "../services/authApi";

const six = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 6);

/** Sign in with email or mobile number and a 6-digit PIN; or make a PIN on a new device with the code HR gives. */
export default function PinSignIn({ onSignedIn }: { onSignedIn: (data: LoginResponse) => Promise<void> | void }) {
  const [setup, setSetup] = useState(false);
  const [who, setWho] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (setup && pin !== again) return setError("The two PINs do not match");
    setBusy(true);
    try {
      if (setup) await pinWithCode(who.trim(), code, pin);
      await onSignedIn(await pinSignIn(who.trim(), pin));
    } catch (err) { setError(err instanceof Error ? err.message : "That did not work."); }
    finally { setBusy(false); }
  };

  const field = (id: string, label: string, icon: React.ReactNode, input: React.ReactNode) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">{icon}{input}</div>
    </div>
  );
  const iconClass = "absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none";

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">{error}</div>}
      {field("pinwho", "Email or mobile number", <Smartphone className={iconClass} />,
        <Input id="pinwho" value={who} onChange={(e) => setWho(e.target.value)} autoComplete="username" className="pl-9" required />)}
      {setup && field("pincode", "Code from HR", <KeyRound className={iconClass} />,
        <Input id="pincode" value={code} onChange={(e) => setCode(six(e.target.value))} inputMode="numeric" autoComplete="one-time-code" className="pl-9 tracking-widest" required />)}
      {field("pin", setup ? "New 6-digit PIN" : "6-digit PIN", <Lock className={iconClass} />,
        <SecretInput id="pin" value={pin} onChange={(e) => setPin(six(e.target.value))} inputMode="numeric" pattern="[0-9]{6}" autoComplete={setup ? "new-password" : "current-password"} className="pl-9 tracking-widest" required />)}
      {setup && field("pin2", "Type the PIN again", <Lock className={iconClass} />,
        <SecretInput id="pin2" value={again} onChange={(e) => setAgain(six(e.target.value))} inputMode="numeric" pattern="[0-9]{6}" autoComplete="new-password" className="pl-9 tracking-widest" required />)}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in..." : setup ? "Save PIN and sign in" : "Sign in"}</Button>
      <button type="button" className="w-full text-center text-caption text-primary hover:underline" onClick={() => { setSetup((v) => !v); setError(""); setPin(""); setAgain(""); }}>
        {setup ? "I already have a PIN" : "First time on this device? Set a PIN"}
      </button>
    </form>
  );
}
