import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { Textarea } from "./textarea";
import { Button } from "./button";

function RemarkDialog({ title, about, approve, done }: { title: string; about: string; approve: boolean; done: (remark: string | null) => void }) {
  const [text, setText] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && done(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{about}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim().length >= 3) done(text.trim()); }}>
          <label className="mb-1.5 block text-body font-medium" htmlFor="decision-remark">Remark (required)</label>
          <Textarea id="decision-remark" autoFocus rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => done(null)}>Cancel</Button>
            <Button type="submit" variant={approve ? "default" : "destructive"} disabled={text.trim().length < 3}>{approve ? "Approve" : "Reject"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Asks why before a decision is recorded. Resolves to the remark, or null when the person closes the box. */
export function askRemark(decision: "APPROVED" | "REJECTED", about: string): Promise<string | null> {
  return new Promise((resolve) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const done = (remark: string | null) => {
      resolve(remark);
      root.unmount();
      host.remove();
    };
    const approve = decision === "APPROVED";
    root.render(<RemarkDialog title={approve ? "Approve request" : "Reject request"} about={about} approve={approve} done={done} />);
  });
}
