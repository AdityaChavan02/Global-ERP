import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { askConfirm } from "../ui/confirm-dialog";
import { request } from "../../services/apiClient";

const fail = (e: unknown) => notify.error(e instanceof Error ? e.message : "That did not save.");
const CONTROL = "h-9 w-full rounded-field border border-border bg-card px-3 text-body text-foreground disabled:opacity-70";

interface Column { key: string; label: string; type: string; options?: string[]; step?: string }
interface FieldDef { key: string; label: string; type: string; step: string; required?: boolean; options?: string[]; columns?: Column[] }
interface Kind { kind: string; label: string; description: string; subject: string; holder: boolean; canStart: string | null; steps: { key: string; label: string; approval?: boolean }[]; fields: FieldDef[] }
interface Row { id: string; kind: string; title: string; subject: string | null; status: string; step: string; waitingForMe: boolean; updatedAt: string }
interface Form {
  id: string; kind: string; title: string; subject: string | null; status: string; stage: number; data: Record<string, any>; names: Record<string, string>;
  history: { by: string; at: string; did: string; step: string; note: string | null }[];
  canEdit: boolean; canReturn: boolean; canReject: boolean; canCancel: boolean;
}
type Option = { id: string; label: string };

const STATUS: Record<string, string> = { IN_PROGRESS: "In progress", DONE: "Completed", REJECTED: "Rejected" };
const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

/** One box, whatever its type. */
function Control({ type, label, value, options, staff, disabled, onChange }: { type: string; label: string; value: any; options?: string[]; staff: Option[]; disabled: boolean; onChange: (v: any) => void }) {
  const common = { "aria-label": label, disabled, className: CONTROL };
  if (type === "select" || type === "yesno" || type === "person") {
    const list: Option[] = type === "person" ? staff : type === "yesno" ? [{ id: "true", label: "Yes" }, { id: "false", label: "No" }] : (options ?? []).map((o) => ({ id: o, label: o }));
    const now = value === null || value === undefined ? "" : String(value);
    return (
      <select {...common} value={now} onChange={(e) => onChange(type === "yesno" && e.target.value ? e.target.value === "true" : e.target.value)}>
        <option value="">{disabled ? "-" : "Choose"}</option>
        {now && !list.some((o) => o.id === now) && <option value={now}>{now}</option>}
        {list.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    );
  }
  if (type === "long") return <textarea {...common} className={CONTROL.replace("h-9", "min-h-20 py-2")} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
  return <Input aria-label={label} disabled={disabled} type={type === "number" ? "number" : type === "date" ? "date" : "text"} min={type === "number" ? 0 : undefined} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
}

function Rows({ field, step, rows, staff, editable, onChange }: { field: FieldDef; step: string | null; rows: any[]; staff: Option[]; editable: boolean; onChange: (r: any[]) => void }) {
  // At the field's own step rows can be added; a later step only fills its own columns.
  const own = editable && field.step === step;
  const set = (i: number, key: string, v: any) => onChange(rows.map((r, k) => (k === i ? { ...r, [key]: v } : r)));
  const columns = field.columns!;
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 rounded-field border border-border p-3 sm:grid-cols-2">
          {columns.map((c) => (
            <div key={c.key} className="space-y-1">
              <Label>{c.label}</Label>
              <Control type={c.type} label={`${c.label}, row ${i + 1}`} value={r[c.key]} options={c.options} staff={staff} disabled={!(editable && (c.step ? c.step === step : own))} onChange={(v) => set(i, c.key, v)} />
            </div>
          ))}
          {own && <div className="sm:col-span-2"><Button variant="ghost" onClick={() => onChange(rows.filter((_, k) => k !== i))}>Remove row {i + 1}</Button></div>}
        </div>
      ))}
      {!rows.length && <p className="text-body text-muted-foreground">None yet.</p>}
      {own && <Button variant="outline" onClick={() => onChange([...rows, {}])}>Add row</Button>}
    </div>
  );
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A paper copy: every filled box, who did each step, and lines to sign on. */
function printForm(kind: Kind, form: Form) {
  const show = (type: string, v: any) => (v === null || v === undefined || v === "" ? "-" : type === "person" ? form.names[v] ?? v : type === "yesno" ? (v ? "Yes" : "No") : v);
  const body = kind.steps.map((s) => {
    const fields = kind.fields.filter((f) => f.step === s.key && form.data[f.key] !== undefined);
    if (!fields.length) return "";
    const plain = fields.filter((f) => f.type !== "rows").map((f) => `<tr><th>${esc(f.label)}</th><td>${esc(show(f.type, form.data[f.key]))}</td></tr>`).join("");
    const tables = fields.filter((f) => f.type === "rows").map((f) => `<h3>${esc(f.label)}</h3><table><tr>${f.columns!.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr>${(form.data[f.key] ?? []).map((r: any) => `<tr>${f.columns!.map((c) => `<td>${esc(show(c.type, r[c.key]))}</td>`).join("")}</tr>`).join("")}</table>`).join("");
    return `<h2>${esc(s.label)}</h2>${plain ? `<table>${plain}</table>` : ""}${tables}`;
  }).join("");
  const done = form.history.map((h) => `<p>${esc(when(h.at))} · ${esc(h.step)}: ${esc(h.did)} by ${esc(form.names[h.by] ?? h.by)}</p>`).join("");
  const signs = kind.steps.map((s) => `<div>${esc(s.label)}<br><br><br>Signature and date</div>`).join("");
  const html = `<!doctype html><title>${esc(kind.label)}</title><style>body{font:12px system-ui;margin:24px;color:#000}h1{font-size:18px}h2{font-size:14px;margin-top:18px}h3{font-size:12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top}.sign{display:flex;gap:16px;margin-top:40px}.sign div{flex:1;border-bottom:1px solid #000}</style><h1>${esc(kind.label)}</h1><p><b>${esc(form.data.formNo ?? "")}</b> ${esc(form.title)} · ${esc(STATUS[form.status] ?? form.status)}</p>${body}<h2>Record</h2>${done || "<p>-</p>"}<div class="sign">${signs}</div>`;
  const page = window.open("", "_blank");
  if (!page) return notify.error("Allow pop-ups for this site to print.");
  page.document.write(html);
  page.document.close();
  page.focus();
  page.print();
}

/** Totals the paper form asks for, worked out from the rows. */
function summary(kind: string, data: Record<string, any>): string | null {
  const sum = (rows: any[], key: string) => (rows ?? []).reduce((s, r) => s + (Number(r[key]) || 0), 0);
  if (kind === "training_attendance") {
    const all = data.participants ?? [], present = all.filter((r: any) => r.attendance === "Present").length;
    return all.length ? `${all.length} participants · ${present} present · ${all.filter((r: any) => r.attendance === "Absent").length} absent · ${Math.round((present / all.length) * 100)}%` : null;
  }
  if (kind === "student_fee") {
    const paid = sum(data.payments, "amount"), total = Number(data.totalFee) || 0;
    return total ? `Paid Rs ${paid.toLocaleString("en-IN")} of Rs ${total.toLocaleString("en-IN")} · Balance Rs ${(total - paid).toLocaleString("en-IN")}` : null;
  }
  if (kind === "kra_library") return data.kras?.length ? `Total weightage ${sum(data.kras, "weightage")} of 100` : null;
  if (kind === "appraisal") {
    const score = (key: string) => (data.kras ?? []).reduce((s: number, r: any) => s + ((Number(r[key]) || 0) * (Number(r.weightage) || 0)) / 100, 0);
    const self = score("selfRating"), manager = score("managerRating");
    return self || manager ? `Weighted score out of 5 · Self ${self.toFixed(2)}${manager ? ` · Manager ${manager.toFixed(2)}` : ""}` : null;
  }
  return null;
}

function Editor({ kind, id, staff, onClose, onChanged }: { kind: Kind; id: string; staff: Option[]; onClose: () => void; onChanged: () => void }) {
  const [form, setForm] = useState<Form | null>(null);
  const [data, setData] = useState<Record<string, any>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => request<any>(`/hr-forms/${id}`).then((r) => { setForm(r.form); setData(r.form.data); }).catch((e) => { fail(e); onClose(); }), [id, onClose]);
  useEffect(() => { void load(); }, [load]);

  const step = form && form.status === "IN_PROGRESS" ? kind.steps[form.stage] : null;
  const send = async (action: string) => {
    if (action === "reject" && !(await askConfirm("Reject this form? It cannot be reopened.", { danger: true }))) return;
    if (action === "cancel" && !(await askConfirm("Cancel this form?"))) return;
    setBusy(true);
    try {
      await request(`/hr-forms/${id}`, { method: "PATCH", body: JSON.stringify({ action, data, note }) });
      notify.success(action === "save" ? "Saved" : "Done");
      onChanged(); setNote("");
      if (action === "save") await load(); else onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const total = form ? summary(form.kind, data) : null;

  return (
    <ResizableDrawer open onClose={onClose} title={form?.title ?? kind.label}>
      {!form ? <p className="p-4 text-body text-muted-foreground">Loading...</p> : (
        <div className="space-y-5 p-4">
          <ol className="flex flex-wrap gap-2 text-meta">
            {kind.steps.map((s, i) => (
              <li key={s.key} className={`rounded-full border px-3 py-1 ${form.status === "IN_PROGRESS" && i === form.stage ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground"}`}>
                {i + 1}. {s.label}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-meta text-muted-foreground">{form.data.formNo}</p>
            <Button variant="outline" onClick={() => printForm(kind, form)}>Print or save as PDF</Button>
          </div>
          {form.status !== "IN_PROGRESS" && <p className="text-body font-medium text-foreground">{STATUS[form.status] ?? form.status}</p>}
          {kind.steps.map((s) => {
            const fields = kind.fields.filter((f) => f.step === s.key && (form.data[f.key] !== undefined || (form.canEdit && step?.key === s.key)));
            if (!fields.length) return null;
            return (
              <section key={s.key} className="space-y-3">
                <h3 className="text-section font-semibold text-foreground">{s.label}</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {fields.map((f) => (
                    <div key={f.key} className={`space-y-1 ${f.type === "rows" || f.type === "long" ? "sm:col-span-2" : ""}`}>
                      <Label>{f.label}{f.required ? " *" : ""}</Label>
                      {f.type === "rows"
                        ? <Rows field={f} step={step?.key ?? null} rows={data[f.key] ?? []} staff={staff} editable={form.canEdit} onChange={(rows) => setData((d) => ({ ...d, [f.key]: rows }))} />
                        : <Control type={f.type} label={f.label} value={data[f.key]} options={f.options} staff={staff} disabled={!form.canEdit || step?.key !== f.step} onChange={(v) => setData((d) => ({ ...d, [f.key]: v }))} />}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {total && <p className="rounded-field bg-muted px-3 py-2 text-body font-medium text-foreground">{total}</p>}
          {form.canEdit && (
            <div className="space-y-2">
              <Label>Note with your decision (optional)</Label>
              <Input aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => send("submit")}>{step?.approval ? "Approve" : form.stage === kind.steps.length - 1 ? "Finish" : "Submit"}</Button>
                <Button variant="outline" disabled={busy} onClick={() => send("save")}>Save for later</Button>
                {form.canReturn && <Button variant="outline" disabled={busy} onClick={() => send("return")}>Send back</Button>}
                {form.canReject && <Button variant="outline" disabled={busy} onClick={() => send("reject")}>Reject</Button>}
                {form.canCancel && <Button variant="ghost" disabled={busy} onClick={() => send("cancel")}>Cancel form</Button>}
              </div>
            </div>
          )}
          {!!form.history.length && (
            <section className="space-y-1">
              <h3 className="text-section font-semibold text-foreground">History</h3>
              {form.history.map((h, i) => <p key={i} className="text-meta text-muted-foreground">{when(h.at)} · {h.step}: {h.did} by {form.names[h.by] ?? h.by}{h.note ? ` · "${h.note}"` : ""}</p>)}
            </section>
          )}
        </div>
      )}
    </ResizableDrawer>
  );
}

export default function FormsPage() {
  const { kind: wanted } = useParams();
  const [params, setParams] = useSearchParams();
  const [kinds, setKinds] = useState<Kind[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState<Option[]>([]);
  const [staff, setStaff] = useState<Option[]>([]);
  const [starting, setStarting] = useState(false);
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");

  const kind = kinds?.find((k) => k.kind === wanted);
  const open = params.get("form");
  const openRow = rows.find((r) => r.id === open);
  const openKind = kinds?.find((k) => k.kind === (openRow?.kind ?? wanted));
  const load = useCallback(() => request<any>(`/hr-forms${wanted ? `?kind=${wanted}` : ""}`).then((r) => setRows(r.forms)).catch(fail), [wanted]);
  const close = useCallback(() => setParams({}), [setParams]);

  useEffect(() => { request<any>("/hr-forms/kinds").then((r) => setKinds(r.kinds)).catch(fail); }, []);
  useEffect(() => {
    setRows([]); setStarting(false); setSubject(""); setSearch("");
    void load();
    request<any>(`/hr-forms/subjects/${wanted ?? "handover"}`).then((r) => { setPeople(r.people); setStaff(r.staff); }).catch(fail);
  }, [wanted, load]);

  const create = async () => {
    if (!kind) return;
    if (kind.subject !== "none" && !subject) return notify.error("Choose who it is about.");
    try {
      const r = await request<any>("/hr-forms", { method: "POST", body: JSON.stringify({ kind: kind.kind, subjectId: subject }) });
      setStarting(false); setSubject(""); await load(); setParams({ form: r.id });
    } catch (e) { fail(e); }
  };

  const shown = rows.filter((r) => `${r.title} ${r.subject ?? ""}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(b.waitingForMe) - Number(a.waitingForMe));

  return (
    <PageContainer title={kind?.label ?? "My forms"} actions={kind?.canStart ? <Button onClick={() => (kind.subject === "none" ? void create() : setStarting(!starting))}>New</Button> : undefined}>
      <div className="space-y-4">
        <p className="text-body text-muted-foreground">{kind?.description ?? "Forms you can see, with the ones waiting for you first."}</p>
        {!wanted && !!kinds?.some((k) => k.canStart && !k.holder && k.subject !== "none") && (
          <div className="flex flex-wrap gap-2">
            {kinds.filter((k) => k.canStart && !k.holder).map((k) => <Button key={k.kind} asChild variant="outline"><Link to={`/hrms/forms/${k.kind}`}>Start or view: {k.label}</Link></Button>)}
          </div>
        )}
        {starting && kind && (
          <div className="flex flex-wrap items-end gap-2 rounded-field border border-border p-3">
            <div className="min-w-64 space-y-1">
              <Label>{kind.subject === "student" ? "Student" : kind.subject === "candidate" ? "Candidate" : "Employee"}</Label>
              <select aria-label="Who it is about" className={CONTROL} value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">Choose</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            <Button onClick={create}>Start</Button>
          </div>
        )}
        <Input aria-label="Search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        {!shown.length ? <p className="text-body text-muted-foreground">Nothing here yet.</p> : (
          <div className="overflow-x-auto rounded-field border border-border">
            <table className="w-full text-body">
              <thead><tr className="border-b border-border text-left text-meta text-muted-foreground">
                <th className="px-3 py-2">Form</th>{!wanted && <th className="px-3 py-2">Type</th>}<th className="px-3 py-2">Step</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Updated</th>
              </tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="cursor-pointer border-b border-border last:border-0" onClick={() => setParams({ form: r.id })}>
                    <td className="px-3 py-2"><button type="button" className="text-left text-foreground">{r.title}</button></td>
                    {!wanted && <td className="px-3 py-2 text-muted-foreground">{kinds?.find((k) => k.kind === r.kind)?.label}</td>}
                    <td className="px-3 py-2">{r.status === "IN_PROGRESS" ? r.step : "-"}</td>
                    <td className="px-3 py-2">{r.waitingForMe ? <span className="font-medium text-primary">Waiting for you</span> : STATUS[r.status] ?? r.status}</td>
                    <td className="px-3 py-2 text-muted-foreground">{when(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {open && openKind && <Editor key={open} kind={openKind} id={open} staff={staff} onClose={close} onChanged={load} />}
    </PageContainer>
  );
}
