import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

/**
 * For a person who forgot their password and has no mailbox a code could go to: a one-time, 15-minute code to tell them
 * in person. They enter it on the sign-in page and choose their own password.
 */
export default function PasswordCodeButton({ empNo, name }: { empNo: string; name: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const r = await request<{ success: boolean; code: string }>(`/account-access/reset-code/${encodeURIComponent(empNo)}`, { method: "POST" });
      setCode(r.code);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't make a code just now. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="outline" size="sm" disabled={busy} onClick={make}><KeyRound className="w-3.5 h-3.5" /> Password code</Button>
      <Dialog open={code !== null} onOpenChange={(o) => !o && setCode(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Code for {name}</DialogTitle></DialogHeader>
          <p className="text-center font-mono text-display tracking-[0.3em] text-foreground">{code}</p>
          <p className="text-body text-muted-foreground">
            Make sure it is really them, then tell them. On the sign-in page they press <b>Forgot password</b>, enter their email, then this code, and choose a new password. It works once, for 15 minutes.
          </p>
          <DialogFooter><Button onClick={() => setCode(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
