import { useState } from "react";
import { Smartphone } from "lucide-react";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

/** For a lost or changed phone: removes the person's passkeys and authenticator, so they set up again at next sign-in. */
export default function SecondStepResetButton({ empNo, name }: { empNo: string; name: string }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const reset = async () => {
    setBusy(true);
    try {
      await request(`/mfa/reset/${encodeURIComponent(empNo)}`, { method: "POST" });
      notify.success(`${name} will set up a new passkey at the next sign-in.`);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reset it.");
    } finally {
      setBusy(false);
      setSure(false);
    }
  };
  return sure ? (
    <Button write variant="destructive" size="sm" disabled={busy} onClick={reset}>Confirm: they lost their phone</Button>
  ) : (
    <Button write variant="outline" size="sm" onClick={() => setSure(true)}><Smartphone className="w-3.5 h-3.5" /> Reset passkey</Button>
  );
}
