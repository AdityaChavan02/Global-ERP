import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

type Row = Record<string, string>;
const GROUPS: [string, [string, string, string?][]][] = [
  ["Personal", [["name", "Full name"], ["dateOfBirth", "Date of birth", "date"], ["gender", "Gender", "gender"], ["bloodGroup", "Blood group"], ["maritalStatus", "Marital status"], ["weddingAnniversary", "Wedding anniversary", "date"], ["nationality", "Nationality"], ["hobbies", "Hobbies"]]],
  ["Contact", [["presentMobile", "Mobile (you sign in with it)"], ["presentEmail", "Email"], ["permanentMobile", "Permanent mobile"], ["permanentEmail", "Permanent email"], ["presentTelephone", "Landline"]]],
  ["Emergency contact", [["emergencyContactPerson", "Name"], ["emergencyContactRelation", "Relation"], ["emergencyMobile", "Phone"], ["emergencyAddress", "Address"]]],
  ["Present address", [["presentAddressLine", "Address"], ["presentCity", "City"], ["presentState", "State"], ["presentPincode", "Pincode"]]],
  ["Permanent address", [["permanentAddressLine", "Address"], ["permanentCity", "City"], ["permanentState", "State"], ["permanentPincode", "Pincode"]]],
  ["Bank and statutory", [["bankName", "Bank"], ["bankAccountNumber", "Account number"], ["bankIfscCode", "IFSC"], ["panNo", "PAN"], ["aadhaar", "Aadhaar"], ["uanNumber", "UAN (PF)"]]],
  ["Passport and licence", [["passportNo", "Passport"], ["passportIssuedAt", "Passport issued at"], ["passportIssueDate", "Passport issued on", "date"], ["passportExpiry", "Passport valid till", "date"], ["licenseNo", "Driving licence"], ["licenseIssuedAt", "Licence issued at"], ["licenseIssueDate", "Licence issued on", "date"], ["licenseExpiry", "Licence valid till", "date"]]],
  ["Skills", [["computerProficiency", "Computer skills"], ["specialTraining", "Special training"]]],
];
const LISTS: [string, string, [string, string, string?][]][] = [
  ["family", "Family", [["name", "Name"], ["relation", "Relation"], ["dateOfBirth", "Date of birth", "date"]]],
  ["education", "Education", [["qualification", "Qualification"]]],
];
const text = (v: unknown, type?: string) => (type === "date" ? String(v ?? "").slice(0, 10) : String(v ?? ""));

/** A person's own changes to their personal details. Only what was touched is sent; HR and their head are told. */
export function MyDetailsEditor({ employee, onClose, onSaved }: { employee: Record<string, any>; onClose: () => void; onSaved: () => void }) {
  const [changed, setChanged] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const rows = (key: string): Row[] => changed[key] ?? (Array.isArray(employee[key]) ? employee[key] : []);
  const set = (key: string, v: unknown) => setChanged((c) => ({ ...c, [key]: v }));
  const save = async () => {
    setBusy(true);
    try {
      const r = await request<{ changed?: string[] }>(`/employee/${encodeURIComponent(employee.EMPNO)}/my-details`, { method: "PATCH", body: JSON.stringify(changed) });
      notify.success(r.changed?.length ? "Saved. HR and your head have been told." : "Nothing changed.");
      onSaved();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that just now."); }
    finally { setBusy(false); }
  };
  const input = (value: string, type: string | undefined, onChange: (v: string) => void, label: string) =>
    type === "gender" ? (
      <select aria-label={label} className="h-10 w-full rounded-field border border-border bg-card px-3 text-body" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not added</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
      </select>
    ) : <Input aria-label={label} type={type ?? "text"} value={value} onChange={(e) => onChange(e.target.value)} />;
  return (
    <div className="space-y-4">
      {GROUPS.map(([title, fields]) => (
        <section key={title} className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-3 text-section font-semibold text-foreground">{title}</h3>
          <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
            {fields.map(([k, label, type]) => <div key={k}><Label className="mb-1">{label}</Label>{input(changed[k] ?? text(employee[k], type), type, (v) => set(k, v), label)}</div>)}
          </div>
        </section>
      ))}
      {LISTS.map(([key, title, fields]) => (
        <section key={key} className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-3 text-section font-semibold text-foreground">{title}</h3>
          {rows(key).map((row, i) => (
            <div key={i} className="mb-3 grid grid-cols-1 gap-3 @md:grid-cols-3">
              {fields.map(([k, label, type]) => <div key={k}><Label className="mb-1">{label}</Label>{input(text(row[k], type), type, (v) => set(key, rows(key).map((r, j) => (j === i ? { ...r, [k]: v } : r))), label)}</div>)}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => set(key, [...rows(key), {}])}>Add {title.toLowerCase()}</Button>
        </section>
      ))}
      <p className="text-caption text-muted-foreground">Pay, job, department and reporting details are changed by HR.</p>
      <div className="sticky bottom-0 flex justify-end gap-2 bg-muted/90 py-2">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="button" onClick={save} disabled={busy || !Object.keys(changed).length}>{busy ? "Saving..." : "Save"}</Button>
      </div>
    </div>
  );
}
