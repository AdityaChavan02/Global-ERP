import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./alert-dialog";
import { Button } from "./button";

/**
 * The product's one "are you sure?" popup, used in place of the browser's own box.
 *   if (!(await askConfirm("Delete this task?"))) return;
 * It looks for words like Delete / Remove in the message to colour the button red; pass options to choose the wording.
 */
export interface ConfirmOptions { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }
type Pending = { message: string; opts: ConfirmOptions; resolve: (v: boolean) => void };

let show: ((p: Pending) => void) | null = null;

export function askConfirm(message: string, opts: ConfirmOptions = {}): Promise<boolean> {
  // No host mounted (for example a public page): fall back to the browser box rather than skipping the question.
  if (!show) return Promise.resolve(typeof window !== "undefined" ? window.confirm(message) : false);
  return new Promise((resolve) => show!({ message, opts, resolve }));
}

export function ConfirmHost() {
  const [queue, setQueue] = useState<Pending[]>([]);
  useEffect(() => {
    show = (p) => setQueue((q) => [...q, p]);
    return () => { show = null; };
  }, []);
  const cur = queue[0];
  const done = (v: boolean) => { cur?.resolve(v); setQueue((q) => q.slice(1)); };
  const danger = cur ? (cur.opts.danger ?? /\b(delete|remove|withdraw|undo|take away|discard|leave)\b/i.test(cur.message)) : false;
  return (
    <AlertDialog open={!!cur} onOpenChange={(o) => { if (!o) done(false); }}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="flex items-start gap-3">
            <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${danger ? "bg-crit-soft text-crit" : "bg-primary/10 text-primary"}`}><AlertTriangle className="h-5 w-5" /></span>
            <div className="space-y-1">
              <AlertDialogTitle className="text-section font-semibold">{cur?.opts.title ?? (danger ? "Please confirm" : "Are you sure?")}</AlertDialogTitle>
              <AlertDialogDescription className="whitespace-pre-line text-body">{cur?.message}</AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <Button variant="outline" autoFocus={!danger} onClick={() => done(false)}>{cur?.opts.cancelLabel ?? "Cancel"}</Button>
          <Button variant={danger ? "destructive" : "default"} onClick={() => done(true)}>{cur?.opts.confirmLabel ?? (danger ? "Yes, continue" : "Confirm")}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
