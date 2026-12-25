import { useEffect, useRef, useState } from "react";
import { Camera, FileText, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { API_BASE, request, refreshOnce } from "../../services/apiClient";
import { formatDisplayDate } from "../../utils/dateFormat";

import { askConfirm } from "../ui/confirm-dialog";
const RELATIONS = ["Father", "Mother", "Wife", "Husband", "Son", "Daughter", "Father-in-law", "Mother-in-law", "Brother", "Sister", "Other"];
const DOC_TYPES = ["Aadhaar", "PAN", "Birth certificate", "Marriage certificate", "Other"];

type Doc = { id: string; type: string; filename: string; url: string; size: number };
type Member = { id: string; relation: string; firstName: string; lastName: string; phone: string | null; dob: string | null; age: number | null; photo: string | null; documents: Doc[] };
type PolicyDoc = { id: string; filename: string; url: string; size: number };
type Policy = { policy_number: string; insurer: string; valid_till: string } | null;

const base = (empNo: string) => `/employee/${encodeURIComponent(empNo)}/medical`;

/** The policy and the people on it. `undefined` = the server refused (not this person's to see), so callers draw nothing. */
function useMedical(empNo: string) {
  const [state, setState] = useState<{ policy: Policy; members: Member[]; documents: PolicyDoc[] } | null | undefined>(undefined);
  const load = () =>
    request<{ success: boolean; data: Policy; members: Member[]; documents: PolicyDoc[] }>(base(empNo))
      .then((r) => setState({ policy: r.data, members: r.members ?? [], documents: r.documents ?? [] }))
      .catch(() => setState(undefined));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [empNo]);
  return { state, reload: load };
}

/** Shrinks a chosen picture to a centred 256px square JPEG so the stored photo stays small. */
async function squareJpeg(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.85);
}

const ageOf = (dob: string) => {
  const d = new Date(dob + "T00:00:00"), n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
};
const fullName = (m: { firstName: string; lastName: string }) => `${m.firstName} ${m.lastName}`.trim();

function Field({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="min-w-0 py-1.5">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words text-body font-medium text-foreground">{value || value === 0 ? value : <span className="font-normal text-muted-foreground/50">Not added</span>}</p>
    </div>
  );
}

const DocLinks = ({ docs }: { docs: Doc[] }) =>
  docs.length === 0 ? <p className="text-caption text-muted-foreground">No documents</p> : (
    <ul className="flex flex-wrap gap-1.5">
      {docs.map((d) => (
        <li key={d.id}><a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-field border border-border px-2 py-1 text-caption text-foreground hover:bg-muted"><FileText className="h-3 w-3 text-muted-foreground" />{d.type}</a></li>
      ))}
    </ul>
  );


/** The policy document(s) for this employee. HR can add and remove them; the employee only opens them. */
function PolicyDocs({ empNo, docs, canEdit, onChanged }: { empNo: string; docs: PolicyDoc[]; canEdit: boolean; onChanged: () => Promise<unknown> | void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const add = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const form = new FormData(); form.append("file", f);
      const send = () => fetch(`${API_BASE}${base(empNo)}/documents`, { method: "POST", body: form, credentials: "same-origin" });
      let r = await send();
      if (r.status === 401 && (await refreshOnce())) r = await send();
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || "The upload didn't go through.");
      notify.success("Policy document added. The employee can see it in their profile.");
      await onChanged();
    } catch (e) { notify.error(e instanceof Error ? e.message : "The upload didn't go through."); }
    finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  const drop = async (id: string) => {
    try { await request(`${base(empNo)}/documents/${id}`, { method: "DELETE" }); await onChanged(); }
    catch { notify.error("We couldn't remove that document just now."); }
  };
  return (
    <div className="py-1.5">
      <p className="text-caption text-muted-foreground">Policy document</p>
      {docs.length === 0 && <p className="mt-0.5 text-body font-normal text-muted-foreground/50">{canEdit ? "None added" : "Not added yet"}</p>}
      <ul className="mt-1 space-y-1">
        {docs.map((d) => (
          <li key={d.id} className="flex items-center gap-2 rounded-field border border-border px-2.5 py-1.5 text-caption">
            <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <a href={d.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-foreground hover:underline">{d.filename}</a>
            {canEdit && <button type="button" aria-label={`Remove ${d.filename}`} onClick={() => drop(d.id)} className="rounded-field p-1 text-crit hover:bg-crit-soft"><Trash2 className="h-3.5 w-3.5" /></button>}
          </li>
        ))}
      </ul>
      {canEdit && (
        <>
          <input ref={ref} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => void add(e.target.files?.[0])} />
          <Button type="button" size="sm" variant="outline" className="mt-2" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload policy document</Button>
        </>
      )}
    </div>
  );
}

/** Read-only: the policy and every person covered by it, photo on the left, documents underneath. */
export function MedicalPolicyView({ empNo, title = true }: { empNo: string; title?: boolean }) {
  const { state } = useMedical(empNo);
  if (state === undefined) return null;
  const { policy, members } = state;
  return (
    <section className="rounded-xl border border-border bg-card">
      {title && <h3 className="border-b border-border px-4 py-2.5 text-section font-semibold text-foreground">Medical policy</h3>}
      <div className="px-4 pb-3">
        <div className="grid grid-cols-1 gap-x-6 @md:grid-cols-3">
          <Field label="Policy number" value={policy?.policy_number} />
          <Field label="Insurer" value={policy?.insurer} />
          <Field label="Valid till" value={formatDisplayDate(policy?.valid_till)} />
        </div>
        <PolicyDocs empNo={empNo} docs={state.documents} canEdit={false} onChanged={() => undefined} />
        <p className="mt-2 text-caption font-semibold text-muted-foreground">Covered under the policy ({members.length})</p>
        {members.length === 0 ? <p className="py-3 text-body text-muted-foreground">No one has been added yet.</p> : (
          <ul className="mt-2 space-y-3">
            {members.map((m) => (
              <li key={m.id} className="flex gap-4 rounded-field border border-border p-3">
                <Avatar name={fullName(m)} photo={m.photo} size={72} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-foreground">{fullName(m)} <span className="font-normal text-muted-foreground">· {m.relation}</span></p>
                  <div className="grid grid-cols-1 gap-x-6 @md:grid-cols-3">
                    <Field label="Date of birth" value={formatDisplayDate(m.dob)} />
                    <Field label="Age" value={m.age} />
                    <Field label="Contact" value={m.phone} />
                  </div>
                  <DocLinks docs={m.documents} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

type Draft = { id: string | null; relation: string; firstName: string; lastName: string; phone: string; dob: string; age: string; photo: string | null; documents: Doc[] };
const blank = (): Draft => ({ id: null, relation: "", firstName: "", lastName: "", phone: "", dob: "", age: "", photo: null, documents: [] });
const toDraft = (m: Member): Draft => ({ id: m.id, relation: m.relation, firstName: m.firstName, lastName: m.lastName, phone: m.phone ?? "", dob: m.dob ?? "", age: m.age == null ? "" : String(m.age), photo: m.photo, documents: m.documents });

async function upload(empNo: string, memberId: string, type: string, file: File) {
  const form = new FormData();
  form.append("file", file); form.append("type", type);
  const send = () => fetch(`${API_BASE}${base(empNo)}/members/${memberId}/documents`, { method: "POST", body: form, credentials: "same-origin" });
  let r = await send();
  if (r.status === 401 && (await refreshOnce())) r = await send();
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || "The upload didn't go through.");
}

/** One person on the policy: a card the employee (or HR) fills in and saves on its own. */
function MemberCard({ empNo, initial, onChanged, onDiscard }: { empNo: string; initial: Draft; onChanged: () => Promise<unknown> | void; onDiscard: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [docType, setDocType] = useState(DOC_TYPES[0]);
  const [pending, setPending] = useState<{ type: string; file: File }[]>([]); // chosen before the person is saved
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const age = d.dob ? String(ageOf(d.dob)) : d.age;

  const save = async () => {
    setBusy(true);
    try {
      const body = JSON.stringify({ relation: d.relation, firstName: d.firstName, lastName: d.lastName, phone: d.phone, dob: d.dob || null, age: d.dob ? null : d.age, photo: d.photo });
      const r = await request<{ data: { id: string } }>(d.id ? `${base(empNo)}/members/${d.id}` : `${base(empNo)}/members`, { method: d.id ? "PUT" : "POST", body });
      const failed: string[] = [];
      for (const p of d.id ? [] : pending) await upload(empNo, r.data.id, p.type, p.file).catch(() => failed.push(p.file.name));
      if (failed.length) notify.error(`Person added, but these didn't upload: ${failed.join(", ")}. Add them again on the card.`);
      else notify.success(d.id ? "Saved." : "Person added.");
      await onChanged();
      if (!d.id) onDiscard(); // the saved person now shows up as a proper card in the list
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that just now."); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!d.id) return onDiscard();
    if (!(await askConfirm(`Remove ${fullName(d) || "this person"} and their documents from the policy?`))) return;
    setBusy(true);
    try { await request(`${base(empNo)}/members/${d.id}`, { method: "DELETE" }); onChanged(); onDiscard(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't remove that just now."); setBusy(false); }
  };
  const pickPhoto = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return notify.error("Choose a picture.");
    try { set({ photo: await squareJpeg(f) }); } catch { notify.error("We couldn't read that picture."); }
  };
  const addDoc = async (f?: File) => {
    if (!f) return;
    if (!d.id) { setPending((x) => [...x, { type: docType, file: f }]); if (fileRef.current) fileRef.current.value = ""; return; }
    setBusy(true);
    try { await upload(empNo, d.id, docType, f); onChanged(); notify.success("Document added."); await refreshDocs(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "The upload didn't go through."); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const refreshDocs = async () => {
    const r = await request<{ members: Member[] }>(base(empNo));
    const m = r.members.find((x) => x.id === d.id);
    if (m) set({ documents: m.documents });
  };
  const dropDoc = async (id: string) => {
    try { await request(`${base(empNo)}/members/${d.id}/documents/${id}`, { method: "DELETE" }); set({ documents: d.documents.filter((x) => x.id !== id) }); onChanged(); }
    catch { notify.error("We couldn't remove that document just now."); }
  };

  return (
    <div className="flex flex-col gap-3 rounded-field border border-border p-3 @md:flex-row">
      <div className="flex shrink-0 flex-col items-center gap-2">
        <Avatar name={fullName(d) || "New person"} photo={d.photo} size={88} />
        <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
        <Button type="button" size="sm" variant="outline" onClick={() => photoRef.current?.click()}><Camera className="h-3.5 w-3.5" /> {d.photo ? "Change" : "Add photo"}</Button>
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
          <div><Label className="mb-1.5">Relation with employee</Label>
            <Select value={d.relation} onValueChange={(v) => set({ relation: v })}>
              <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
              <SelectContent>{RELATIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label className="mb-1.5">Contact number (optional)</Label><Input inputMode="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value })} /></div>
          <div><Label className="mb-1.5">First name</Label><Input value={d.firstName} onChange={(e) => set({ firstName: e.target.value })} /></div>
          <div><Label className="mb-1.5">Last name</Label><Input value={d.lastName} onChange={(e) => set({ lastName: e.target.value })} /></div>
          <div><Label className="mb-1.5">Date of birth</Label><DatePicker value={d.dob || null} onChange={(v) => set({ dob: v ?? "" })} placeholder="Pick a date" /></div>
          <div><Label className="mb-1.5">Age</Label>
            {d.dob ? <p className="flex h-9 items-center text-body text-foreground">{age} years <span className="ml-1 text-caption text-muted-foreground">(from date of birth)</span></p>
              : <Input inputMode="numeric" value={d.age} onChange={(e) => set({ age: e.target.value.replace(/\D/g, "").slice(0, 3) })} />}
          </div>
        </div>

        <div>
          <Label className="mb-1.5">Documents</Label>
            <div className="space-y-2">
              {pending.length > 0 && (
                <ul className="space-y-1">
                  {pending.map((p, i) => (
                    <li key={i} className="flex items-center gap-2 rounded-field border border-border px-2.5 py-1.5 text-caption">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-foreground">{p.type} · {p.file.name}</span>
                      <button type="button" aria-label={`Remove ${p.file.name}`} onClick={() => setPending((x) => x.filter((_, n) => n !== i))} className="rounded-field p-1 text-crit hover:bg-crit-soft"><Trash2 className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
              {d.documents.length > 0 && (
                <ul className="space-y-1">
                  {d.documents.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 rounded-field border border-border px-2.5 py-1.5 text-caption">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <a href={x.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-foreground hover:underline">{x.type} · {x.filename}</a>
                      <button type="button" aria-label={`Remove ${x.filename}`} onClick={() => dropDoc(x.id)} className="rounded-field p-1 text-crit hover:bg-crit-soft"><Trash2 className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Select value={docType} onValueChange={setDocType}>
                  <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                  <SelectContent>{DOC_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
                <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => void addDoc(e.target.files?.[0])} />
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}><Upload className="h-3.5 w-3.5" /> Upload</Button>
              </div>
            </div>
        </div>

        <div className="flex gap-2">
          <Button size="sm" onClick={save} disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {d.id ? "Save" : "Add person"}</Button>
          <Button size="sm" variant="ghost" onClick={remove} disabled={busy} className="text-crit">{d.id ? "Remove" : "Cancel"}</Button>
        </div>
      </div>
    </div>
  );
}

/** Editable: the policy details (HR only) and one card per covered person with an Add button. */
export function MedicalPolicyEditor({ empNo, canEditPolicy }: { empNo: string; canEditPolicy: boolean }) {
  const { state, reload } = useMedical(empNo);
  const [extra, setExtra] = useState<number[]>([]);
  const [policy, setPolicy] = useState<{ policyNumber: string; insurer: string; validTill: string } | null>(null);
  useEffect(() => { if (state && !policy) setPolicy({ policyNumber: state.policy?.policy_number ?? "", insurer: state.policy?.insurer ?? "", validTill: state.policy?.valid_till ?? "" }); }, [state, policy]);
  if (state === undefined) return <p className="text-caption text-muted-foreground">You don't have access to this person's medical policy.</p>;
  if (state === null) return null;
  const savePolicy = async () => {
    try { await request(base(empNo), { method: "PUT", body: JSON.stringify(policy) }); notify.success("Policy details saved."); reload(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that just now."); }
  };
  return (
    <div className="@container space-y-4">
      {policy && (canEditPolicy ? (
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-4 @md:items-end">
          <div><Label className="mb-1.5">Policy number</Label><Input value={policy.policyNumber} onChange={(e) => setPolicy({ ...policy, policyNumber: e.target.value })} /></div>
          <div><Label className="mb-1.5">Insurer</Label><Input value={policy.insurer} onChange={(e) => setPolicy({ ...policy, insurer: e.target.value })} /></div>
          <div><Label className="mb-1.5">Valid till</Label><DatePicker value={policy.validTill || null} onChange={(v) => setPolicy({ ...policy, validTill: v ?? "" })} /></div>
          <Button variant="outline" onClick={savePolicy}>Save policy details</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 @md:grid-cols-3">
          <Field label="Policy number" value={state.policy?.policy_number} /><Field label="Insurer" value={state.policy?.insurer} /><Field label="Valid till" value={formatDisplayDate(state.policy?.valid_till)} />
        </div>
      ))}
      <PolicyDocs empNo={empNo} docs={state.documents} canEdit={canEditPolicy} onChanged={reload} />
      <p className="text-caption font-semibold text-muted-foreground">People covered under the policy</p>
      {state.members.map((m) => <MemberCard key={m.id} empNo={empNo} initial={toDraft(m)} onChanged={reload} onDiscard={reload} />)}
      {extra.map((k) => <MemberCard key={k} empNo={empNo} initial={blank()} onChanged={reload} onDiscard={() => setExtra((x) => x.filter((n) => n !== k))} />)}
      <Button type="button" variant="outline" onClick={() => setExtra((x) => [...x, Date.now()])}><Plus className="h-4 w-4" /> Add a person</Button>
    </div>
  );
}
