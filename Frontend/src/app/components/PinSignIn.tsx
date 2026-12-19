import { useState } from "react";
import { Lock, Smartphone } from "lucide-react";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { SecretInput } from "./ui/secret-input";
import { pinForgot, pinForgotReset, pinNew, pinSignIn } from "../services/pinApi";
import type { LoginResponse } from "../services/authApi";

const six = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 6);
const ten = (v: string) => v.replace(/[^0-9]/g, "").slice(-10);
const ICON = "absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none";

/** Mobile number and PIN. With the starting PIN: choose your own (typed twice), then sign in with it. */
export default function PinSignIn({ onSignedIn }: { onSignedIn: (data: LoginResponse) => Promise<void> | void }) {
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [ticket, setTicket] = useState("");
  const [forgot, setForgot] = useState<"" | "ask" | "code">("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setDone("");
    if ((ticket || forgot === "code") && pin !== again) return setError("The two PINs do not match");
    setBusy(true);
    try {
      if (forgot === "ask") {
        const r = await pinForgot(mobile);
        setForgot("code"); setPin(""); setAgain(""); setDone(r.message);
        return;
      }
      if (forgot === "code") {
        await pinForgotReset(mobile, code, pin);
        setForgot(""); setCode(""); setPin(""); setAgain("");
        setDone("PIN saved. Sign in with your new PIN.");
        return;
      }
      if (ticket) {
        await pinNew(ticket, pin);
        setTicket(""); setPin(""); setAgain("");
        setDone("PIN saved. Sign in with your new PIN.");
        return;
      }
      const data = await pinSignIn(mobile, pin);
      if (data.code === "NEW_PIN_REQUIRED" && data.ticket) { setTicket(data.ticket); setPin(""); return; }
      await onSignedIn(data);
    } catch (err) { setError(err instanceof Error ? err.message : "That did not work."); }
    finally { setBusy(false); }
  };

  const field = (id: string, label: string, icon: React.ReactNode, input: React.ReactNode) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">{icon}{input}</div>
    </div>
  );
  const pinBox = (id: string, label: string, value: string, set: (v: string) => void, auto: string) =>
    field(id, label, <Lock className={ICON} />,
      <SecretInput id={id} key={id} value={value} onChange={(e) => set(six(e.target.value))} inputMode="numeric" pattern="[0-9]{6}" autoComplete={auto} className="pl-9 tracking-widest" required />);

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">{error}</div>}
      {done && <div className="bg-ok-soft border border-ok/30 text-foreground px-3 py-2.5 rounded-field text-caption">{done}</div>}
      {forgot === "code" ? (
        <>
          <h2 className="text-section text-foreground">Enter the code from your email</h2>
          {field("code", "6-digit code", <Lock className={ICON} />,
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(six(e.target.value))} className="pl-9 tracking-widest" required />)}
          {pinBox("fpin", "New 6-digit PIN", pin, setPin, "new-password")}
          {pinBox("fpin2", "Type the PIN again", again, setAgain, "new-password")}
        </>
      ) : ticket ? (
        <>
          <h2 className="text-section text-foreground">Set your new PIN</h2>
          {pinBox("newpin", "New 6-digit PIN", pin, setPin, "new-password")}
          {pinBox("newpin2", "Type the PIN again", again, setAgain, "new-password")}
        </>
      ) : (
        <>
          {field("mobile", "Mobile number", <Smartphone className={ICON} />,
            <Input id="mobile" type="tel" inputMode="numeric" value={mobile} onChange={(e) => setMobile(ten(e.target.value))} autoComplete="username" className="pl-9" required />)}
          {!forgot && pinBox("pin", "6-digit PIN", pin, setPin, "current-password")}
        </>
      )}
      <Button type="submit" className="w-full" disabled={busy || (forgot === "ask" ? mobile.length !== 10 : pin.length !== 6)}>{busy ? "Please wait..." : forgot === "ask" ? "Email me a code" : ticket || forgot ? "Save PIN" : "Sign in"}</Button>
      {!ticket && (
        <button type="button" className="text-caption text-muted-foreground underline hover:text-foreground min-h-11" onClick={() => { setForgot(forgot ? "" : "ask"); setError(""); setDone(""); setPin(""); setAgain(""); setCode(""); }}>
          {forgot ? "Back to sign in" : "Forgot PIN?"}
        </button>
      )}
    </form>
  );
}
