import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

const FIELDS: [string, string][] = [
  ["presentAddressLine", "Present address"], ["presentCity", "City"], ["presentState", "State"], ["presentPincode", "Pincode"],
  ["emergencyContactPerson", "Emergency contact name"], ["emergencyContactRelation", "Relation"], ["emergencyMobile", "Emergency phone"],
  ["maritalStatus", "Marital status"], ["bloodGroup", "Blood group"],
];

/** A person's own changes to their ordinary details. HR is told what changed. Name, phone, bank and pay stay with HR. */
export function MyDetailsEditor({ employee, onSaved }: { employee: Record<string, any>; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const start = () => { setVals(Object.fromEntries(FIELDS.map(([k]) => [k, String(employee[k] ?? "")]))); setOpen(true); };
  const save = async () => {
    setBusy(true);
    try {
      const r = await request<{ changed?: string[] }>(`/employee/${encodeURIComponent(employee.EMPNO)}/my-details`, { method: "PATCH", body: JSON.stringify(vals) });
      notify.success(r.changed?.length ? "Saved. HR has been told." : "Nothing changed.");
      setOpen(false); onSaved();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that just now."); }
    finally { setBusy(false); }
  };
  if (!open) return <Button type="button" size="sm" variant="outline" onClick={start}><Pencil className="h-3.5 w-3.5" /> Edit my details</Button>;
  return (
    <div className="rounded-field border border-border p-3">
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        {FIELDS.map(([k, label]) => (
          <div key={k}><Label className="mb-1">{label}</Label><Input value={vals[k] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} /></div>
        ))}
      </div>
      <p className="mt-2 text-caption text-muted-foreground">To change your name, phone, email, bank or pay details, ask HR.</p>
      <div className="mt-3 flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" onClick={save} disabled={busy}>{busy ? "Saving..." : "Save"}</Button></div>
    </div>
  );
}
