import * as React from "react";
import { Pencil } from "lucide-react";
import { RowActions } from "./row-actions";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import { Textarea } from "./textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { notify } from "./notify";

export type SentKind = "leave" | "claim" | "issue" | "late-stay" | "regularisation" | "requisition";

export interface SentField {
  name: string;
  label: string;
  value: string | number | null | undefined;
  type?: "text" | "long" | "number" | "date";
}

async function send(method: "PATCH" | "DELETE", kind: SentKind, id: string, body?: unknown) {
  const res = await fetch(`/api/my-requests/${kind}/${encodeURIComponent(id)}`, {
    method,
    credentials: "same-origin",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || "We couldn't change the request just now. Please try again.");
}

/**
 * Edit and delete for something you have sent and nobody has acted on yet. Two icons on a computer, the three-dot menu on
 * a phone (RowActions decides). The server checks the same rule again.
 */
export function SentActions({ kind, id, what, fields, onDone }: { kind: SentKind; id: string; what: string; fields: SentField[]; onDone: () => void }) {
  const [mode, setMode] = React.useState<"edit" | "delete" | null>(null);
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const openEdit = () => {
    setValues(Object.fromEntries(fields.map((f) => [f.name, f.value == null ? "" : String(f.value)])));
    setMode("edit");
  };

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await work();
      notify.success(done);
      setMode(null);
      onDone();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't change the request just now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const changed = Object.fromEntries(fields.filter((f) => values[f.name] !== (f.value == null ? "" : String(f.value))).map((f) => [f.name, values[f.name]]));
      if (Object.keys(changed).length) await send("PATCH", kind, id, changed);
    }, "Saved.");

  return (
    <span onClick={(e) => e.stopPropagation()}>
      <RowActions
        className="justify-end"
        actions={[
          { kind: "custom", label: "Edit", icon: Pencil, onClick: openEdit },
          { kind: "delete", label: "Delete", onClick: () => setMode("delete") },
        ]}
      />
      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{mode === "delete" ? `Delete this ${what}?` : `Edit ${what}`}</DialogTitle>
          </DialogHeader>
          {mode === "delete" ? (
            <p className="text-caption text-muted-foreground">It is taken back from whoever it was waiting for. A record that you withdrew it is kept.</p>
          ) : (
            <div className="space-y-3">
              {fields.map((f) => (
                <div key={f.name} className="space-y-1">
                  <Label htmlFor={`sent-${id}-${f.name}`}>{f.label}</Label>
                  {f.type === "long" ? (
                    <Textarea id={`sent-${id}-${f.name}`} value={values[f.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} />
                  ) : (
                    <Input id={`sent-${id}-${f.name}`} type={f.type ?? "text"} value={values[f.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} />
                  )}
                </div>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMode(null)} disabled={busy}>Cancel</Button>
            {mode === "delete" ? (
              <Button variant="destructive" disabled={busy} onClick={() => run(() => send("DELETE", kind, id), "Deleted.")}>Delete</Button>
            ) : (
              <Button disabled={busy} onClick={save}>Save</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}
