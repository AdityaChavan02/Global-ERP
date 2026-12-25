import { useEffect, useState } from "react";
import { FileDown, FileText, Plus } from "lucide-react";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { notify } from "../ui/notify";
import { API_BASE, request } from "../../services/apiClient";

export type FormKind = "gg" | "death";
export const FORM_CHOICES: { kind: FormKind; label: string }[] = [
  { kind: "gg", label: "Retirement / resignation form" },
  { kind: "death", label: "Death claim form" },
];
interface Field { key: string; label: string; value: string; type: "text" | "date" | "select"; options?: string[] }

/** Fills one LIC claim form for one person: what the system knows is already in, the rest is asked here and not stored. */
export default function GratuityForms({ empNo, name, kind, onKind, onClose }: { empNo: string; name: string; kind: FormKind; onKind: (k: FormKind) => void; onClose: () => void }) {
  const [fields, setFields] = useState<Field[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaveRows, setLeaveRows] = useState(1);
  const base = `/gratuity/forms/${encodeURIComponent(empNo)}`;

  useEffect(() => {
    setFields(null); setPreview("");
    request<{ fields: Field[]; note: string }>(`${base}?form=${kind}`)
      .then((r) => { setFields(r.fields); setNote(r.note); setValues(Object.fromEntries(r.fields.map((x) => [x.key, x.value])));
        setLeaveRows(Math.max(1, ...r.fields.filter((x) => x.value && /^l\d_/.test(x.key)).map((x) => Number(x.key[1]) + 1))); })
      .catch((e) => notify.error(e instanceof Error ? e.message : "Could not load."));
  }, [base, kind]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const change = (key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value })); setPreview("");
    // A different last day means different years and a different amount.
    if (key === "exit" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      request<{ fields: Field[] }>(`${base}?form=${kind}&exit=${value}`)
        .then((r) => setValues((v) => ({ ...v, ...Object.fromEntries(r.fields.filter((x) => x.key === "years" || x.key === "total").map((x) => [x.key, x.value])) })))
        .catch(() => undefined);
    }
  };

  const make = async (format: "pdf" | "docx") => {
    const res = await fetch(`${API_BASE}${base}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form: kind, format, values }) });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? "Could not make the form.");
    return res.blob();
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) { notify.error(e instanceof Error ? e.message : "Could not make the form."); } finally { setBusy(false); }
  };
  const download = (format: "pdf" | "docx") => run(async () => {
    const url = URL.createObjectURL(await make(format));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${kind === "gg" ? "GG-CA-2" : "Death-claim"}-${empNo}.${format}` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  });
  const show = () => run(async () => setPreview(URL.createObjectURL(await make("pdf"))));

  const maxLeaves = (fields ?? []).filter((x) => /^l\d_from$/.test(x.key)).length;
  const empty = (fields ?? []).filter((x) => !values[x.key] && !/^l\d_/.test(x.key)).length;
  return (
    <ResizableDrawer open onClose={onClose} title={name} subtitle={empNo} size="wide">
      <div className="space-y-4 px-5 py-4">
        <div className="flex flex-wrap gap-2">
          {FORM_CHOICES.map((c) => <Button key={c.kind} size="sm" variant={c.kind === kind ? "default" : "outline"} onClick={() => onKind(c.kind)}>{c.label}</Button>)}
        </div>
        {!fields ? <p className="text-body text-muted-foreground">Loading...</p> : (
          <>
            <p className="text-caption text-muted-foreground">{empty ? `${empty} answer(s) are not in the system. Fill them here, or leave them to write by hand.` : "Everything is filled in."} {note}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.filter((x) => !/^l\d_/.test(x.key) || Number(x.key[1]) < leaveRows).map((x) => (
                <label key={x.key} className={`space-y-1 text-caption ${!values[x.key] && !/^l\d_/.test(x.key) ? "text-warn" : "text-muted-foreground"}`}>
                  <span>{x.label}</span>
                  {x.type === "select" ? (
                    <select className="h-9 w-full rounded-field border border-border bg-card px-2 text-body text-foreground" value={values[x.key] ?? ""} onChange={(e) => change(x.key, e.target.value)}>
                      <option value="">Select</option>
                      {x.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : <Input type={x.type} value={values[x.key] ?? ""} onChange={(e) => change(x.key, e.target.value)} />}
                </label>
              ))}
            </div>
            {maxLeaves > 0 && (leaveRows < maxLeaves
              ? <Button size="sm" variant="outline" onClick={() => setLeaveRows((n) => n + 1)}><Plus className="mr-1 h-4 w-4" />Add leave</Button>
              : <p className="text-caption text-muted-foreground">The form has {maxLeaves} lines for leave.</p>)}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={busy} onClick={show}><FileText className="mr-1.5 h-4 w-4" />Preview</Button>
              <Button disabled={busy} onClick={() => download("docx")}><FileDown className="mr-1.5 h-4 w-4" />Download Word</Button>
              <Button disabled={busy} onClick={() => download("pdf")}><FileDown className="mr-1.5 h-4 w-4" />Download PDF</Button>
            </div>
            {preview && <iframe title="Form preview" src={preview} className="h-[70vh] w-full rounded-field border border-border" />}
          </>
        )}
      </div>
    </ResizableDrawer>
  );
}
