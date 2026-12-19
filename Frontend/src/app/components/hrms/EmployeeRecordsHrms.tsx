import { formatDisplayDate } from "../../utils/dateFormat";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import ComplianceCapture from "./ComplianceCapture";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { RowActions } from "../ui/row-actions";
import { useIsMobile } from "../ui/use-mobile";
import { useEffect, useState } from "react";
import { Plus, Bell, IdCard, Trash2 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { notify } from "../ui/notify";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";

const TYPES = [{ value: "UNIFORM", label: "Uniform" }, { value: "SAFETY_SHOES", label: "Safety shoes" }, { value: "PPE", label: "Other protective item" }];
const TYPE_LABEL: Record<string, string> = { UNIFORM: "Uniform", SAFETY_SHOES: "Safety shoes", PPE: "Protective item" };
const SIZES: Record<string, string[]> = { UNIFORM: ["XS", "S", "M", "L", "XL", "XXL", "3XL"], SAFETY_SHOES: ["5", "6", "7", "8", "9", "10", "11", "12"], PPE: ["Free size", "S", "M", "L", "XL"] };
const today = () => new Date().toISOString().slice(0, 10);

async function openPdf(path: string) {
  try {
    const send = () => fetch(`${API_BASE}${path}`, { credentials: "same-origin" });
    let r = await send(); if (r.status === 401 && (await refreshOnce())) r = await send();
    if (!r.ok) { notify.error("We couldn't open the file just now. Please try again."); return; }
    const url = URL.createObjectURL(await r.blob()); window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch { notify.error("We couldn't open the file just now. Please try again."); }
}
const useDir = () => { const [d, setD] = useState<DirectoryEmployee[]>([]); useEffect(() => { tasksApi.directory().then((r) => r.success && setD(r.employees)).catch(() => {}); }, []); return d; };
const personOptions = (d: DirectoryEmployee[]) => d.map((x) => ({ value: x.EMPNO, label: x.name, hint: x.department ?? undefined }));

function IdCards({ version }: { version: number }) {
  const dir = useDir();
  const [rows, setRows] = useState<any[]>([]);
  const [emp, setEmp] = useState(""); const [valid, setValid] = useState("");
  const load = () => request<{ success: boolean; data: any[] }>(`/id-cards`).then((r) => r.success && setRows(r.data)).catch(() => {});
  useEffect(() => { load(); }, [version]);
  const issue = async () => { try { const r = await request<{ success: boolean; card?: any; message?: string }>(`/id-cards`, { method: "POST", body: JSON.stringify({ employeeId: emp, validTo: valid || undefined }) }); if (r.success) { notify.success(`Card ${r.card.cardNo} issued.`); setEmp(""); load(); openPdf(`/id-cards/${r.card.id}/pdf`); } else notify.error(r.message || "We couldn't issue that just now. Please try again."); } catch (e: any) { notify.error(e?.message || "We couldn't issue that just now. Please try again."); } };
  const setStatus = async (c: any, status: string) => { try { await request(`/id-cards/${c.id}`, { method: "PATCH", body: JSON.stringify({ status }) }); load(); } catch { notify.error("Could not save."); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2"><div className="w-64 space-y-1"><Label>Employee</Label><Combobox value={emp} onChange={setEmp} options={personOptions(dir)} placeholder="Choose a person" searchPlaceholder="Search people..." /></div><div className="space-y-1"><Label>Valid till (optional)</Label><Input type="date" value={valid} onChange={(e) => setValid(e.target.value)} /></div><Button size="sm" onClick={issue} disabled={!emp}><IdCard className="w-3.5 h-3.5" /> Issue and print</Button></div>
      <div className="rounded-card border border-border overflow-x-auto"><Table className="w-full text-caption"><TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">Card no.</TableHead><TableHead className="px-3 py-2">Person</TableHead><TableHead className="px-3 py-2">Issued</TableHead><TableHead className="px-3 py-2">Status</TableHead><TableHead className="px-3 py-2" /></TableRow></TableHeader>
        <TableBody>{rows.length === 0 ? <TableRow><TableCell colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No cards issued yet.</TableCell></TableRow> : rows.map((c) => (<TableRow key={c.id} className="border-t border-border"><TableCell className="px-3 py-2 font-mono">{c.cardNo}</TableCell><TableCell className="px-3 py-2">{c.name}<div className="text-muted-foreground">{c.department}</div></TableCell><TableCell className="px-3 py-2">{formatDisplayDate(c.issuedOn)}{c.validTo ? ` · till ${formatDisplayDate(c.validTo)}` : ""}</TableCell><TableCell className="px-3 py-2"><Badge variant={c.status === "ACTIVE" ? "success" : "secondary"}>{c.status.charAt(0) + c.status.slice(1).toLowerCase()}</Badge></TableCell><TableCell className="px-3 py-2"><div className="flex gap-1.5"><Button size="xs" variant="outline" onClick={() => openPdf(`/id-cards/${c.id}/pdf`)}>Print</Button>{c.status === "ACTIVE" && <><Button size="xs" variant="ghost" onClick={() => setStatus(c, "LOST")}>Lost</Button><Button size="xs" variant="ghost" onClick={() => setStatus(c, "RETURNED")}>Returned</Button></>}</div></TableCell></TableRow>))}</TableBody></Table></div>
    </div>
  );
}

function Items({ hr, version }: { hr: boolean; version: number }) {
  const dir = useDir();
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ emp: "", type: "UNIFORM", size: "", qty: "1", issued: today(), months: "6", remarks: "" });
  const load = () => request<{ success: boolean; data: any[] }>(`/ppe/items`).then((r) => r.success && setRows(r.data)).catch(() => {});
  useEffect(() => { load(); }, [version]);
  const issue = async () => { try { const r = await request<{ success: boolean; message?: string }>(`/ppe/items`, { method: "POST", body: JSON.stringify({ employeeId: f.emp, itemType: f.type, size: f.size, quantity: Number(f.qty) || 1, issuedOn: f.issued, replaceInMonths: Number(f.months) || undefined, remarks: f.remarks }) }); if (r.success) { notify.success("Recorded."); setF({ ...f, remarks: "" }); load(); } else notify.error(r.message || "Could not save."); } catch (e: any) { notify.error(e?.message || "Could not save."); } };
  const setStatus = async (i: any, status: string) => { try { await request(`/ppe/items/${i.id}`, { method: "PATCH", body: JSON.stringify({ status }) }); load(); } catch { notify.error("Could not save."); } };
  const remind = async () => { try { const r = await request<{ success: boolean; sent: number }>(`/ppe/remind`, { method: "POST", body: "{}" }); notify.success(`${r.sent} reminder${r.sent === 1 ? "" : "s"} sent.`); } catch { notify.error("Could not send."); } };
  return (
    <div className="space-y-4">
      {hr && (
        <div className="rounded-card border border-border p-3 space-y-2">
          <div className="grid gap-2 @lg:grid-cols-4">
            <div className="space-y-1"><Label>Employee</Label><Combobox value={f.emp} onChange={(v) => setF({ ...f, emp: v })} options={personOptions(dir)} placeholder="Choose a person" searchPlaceholder="Search people..." /></div>
            <div className="space-y-1"><Label>Item</Label><Combobox value={f.type} onChange={(v) => setF({ ...f, type: v, size: "" })} options={TYPES} placeholder="Item" searchPlaceholder="Search..." /></div>
            <div className="space-y-1"><Label>Size</Label><Combobox value={f.size} onChange={(v) => setF({ ...f, size: v })} options={SIZES[f.type] ?? []} allowCreate placeholder="Size" searchPlaceholder="Search or type..." /></div>
            <div className="space-y-1"><Label>Quantity</Label><Input type="number" min={1} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></div>
            <div className="space-y-1"><Label>Issued on</Label><Input type="date" value={f.issued} onChange={(e) => setF({ ...f, issued: e.target.value })} /></div>
            <div className="space-y-1"><Label>Replace after (months)</Label><Input inputMode="numeric" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "") })} /></div>
            <div className="space-y-1 @lg:col-span-2"><Label>Remarks (required)</Label><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></div>
          </div>
          <div className="flex gap-2"><Button write size="sm" onClick={issue} disabled={!f.emp || !f.remarks.trim()}><Plus className="w-3.5 h-3.5" /> Record issue</Button><Button size="sm" variant="outline" onClick={remind}><Bell className="w-3.5 h-3.5" /> Remind those due</Button></div>
        </div>
      )}
      <div className="rounded-card border border-border overflow-x-auto"><Table className="w-full text-caption"><TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">Person</TableHead><TableHead className="px-3 py-2">Item</TableHead><TableHead className="px-3 py-2">Issued</TableHead><TableHead className="px-3 py-2">Replace by</TableHead><TableHead className="px-3 py-2">Status</TableHead>{hr && <TableHead className="px-3 py-2" />}</TableRow></TableHeader>
        <TableBody>{rows.length === 0 ? <TableRow><TableCell colSpan={6} className="px-3 py-8 text-center text-muted-foreground">All caught up. Nothing recorded yet.</TableCell></TableRow> : rows.map((i) => (<TableRow key={i.id} className="border-t border-border"><TableCell className="px-3 py-2">{i.name}<div className="text-muted-foreground">{i.department}</div></TableCell><TableCell className="px-3 py-2">{TYPE_LABEL[i.itemType]}{i.size ? ` · ${i.size}` : ""}{i.quantity > 1 ? ` x${i.quantity}` : ""}</TableCell><TableCell className="px-3 py-2">{formatDisplayDate(i.issuedOn)}</TableCell><TableCell className="px-3 py-2">{formatDisplayDate(i.replaceDueOn) || "-"}{i.overdue ? <Badge variant="critical" className="ml-1">Overdue</Badge> : i.due ? <Badge variant="warning" className="ml-1">Due soon</Badge> : null}</TableCell><TableCell className="px-3 py-2"><Badge variant={i.status === "ISSUED" ? "success" : "secondary"}>{i.status.charAt(0) + i.status.slice(1).toLowerCase()}</Badge></TableCell>{hr && <TableCell className="px-3 py-2">{i.status === "ISSUED" && <div className="flex gap-1.5"><Button size="xs" variant="outline" onClick={() => setStatus(i, "REPLACED")}>Replaced</Button><Button size="xs" variant="ghost" onClick={() => setStatus(i, "LOST")}>Lost</Button><Button size="xs" variant="ghost" onClick={() => setStatus(i, "RETURNED")}>Returned</Button></div>}</TableCell>}</TableRow>))}</TableBody></Table></div>
    </div>
  );
}

function Compliance({ hr, version }: { hr: boolean; version: number }) {
  const dir = useDir();
  const [data, setData] = useState<{ data: any[]; perPerson: any[] }>({ data: [], perPerson: [] });
  const [f, setF] = useState({ emp: "", type: "SAFETY_SHOES", date: today(), remarks: "" });
  const phone = useIsMobile();
  const [photo, setPhoto] = useState("");
  const [saving, setSaving] = useState(false);
  const logWithPhoto = async () => {
    setSaving(true);
    try {
      const r = await request<{ success: boolean; message?: string }>(`/ppe/compliance`, { method: "POST", body: JSON.stringify({ employeeId: f.emp, itemType: f.type, logDate: f.date, remarks: f.remarks, photo }) });
      if (r.success) { notify.success("Logged."); setF({ ...f, emp: "", remarks: "" }); setPhoto(""); load(); } else notify.error(r.message || "Could not save.");
    } catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
    finally { setSaving(false); }
  };

  const load = () => request<any>(`/ppe/compliance`).then((r) => r.success && setData({ data: r.data, perPerson: r.perPerson })).catch(() => {});
  useEffect(() => { load(); }, [version]);
  const log = async () => { try { const r = await request<{ success: boolean; message?: string }>(`/ppe/compliance`, { method: "POST", body: JSON.stringify({ employeeId: f.emp, itemType: f.type, logDate: f.date, remarks: f.remarks }) }); if (r.success) { notify.success("Logged."); setF({ ...f, remarks: "" }); load(); } else notify.error(r.message || "Could not save."); } catch (e: any) { notify.error(e?.message || "Could not save."); } };
  const del = async (id: string) => { try { await request(`/ppe/compliance/${id}`, { method: "DELETE" }); load(); } catch { notify.error("Could not remove."); } };
  const MISSING = [["SAFETY_SHOES", "No safety shoes"], ["UNIFORM", "No uniform"], ["ID_CARD", "No ID card"], ["HELMET", "No helmet"], ["PPE", "No protective item"]] as const;
  const missingLabel = (t: string) => MISSING.find(([k]) => k === t)?.[1] ?? t;
  if (phone) {
    return (
      <div className="space-y-3">
        <div className="m-card space-y-3">
          <ComplianceCapture photo={photo} onChange={setPhoto} />
          <Combobox value={f.emp} onChange={(v) => setF({ ...f, emp: v })} options={personOptions(dir)} placeholder="Who is it?" searchPlaceholder="Search people..." />
          <div className="flex flex-wrap gap-2">
            {MISSING.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={f.type === k} onClick={() => setF({ ...f, type: k })} className={`h-9 rounded-full px-3 text-label font-medium ${f.type === k ? "bg-primary text-primary-foreground" : "border border-border"}`}>{label}</button>
            ))}
          </div>
          <Input placeholder="Remark (required)" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
          <Button className="w-full" disabled={!f.emp || !f.remarks.trim() || saving} onClick={logWithPhoto}>{saving ? "Saving..." : "Record"}</Button>
        </div>
        {data.data.length === 0 ? <p className="py-4 text-center text-caption text-muted-foreground">Nothing yet in the last 30 days.</p> : data.data.map((e) => (
          <div key={e.id} className="m-card flex items-center gap-3">
            {e.hasPhoto && <a href={`/api/ppe/compliance/${e.id}/photo`} target="_blank" rel="noreferrer" className="shrink-0"><img src={`/api/ppe/compliance/${e.id}/photo`} alt="" className="h-12 w-12 rounded-xl object-cover" /></a>}
            <div className="min-w-0 flex-1">
              <div className="truncate text-label font-semibold">{e.name}</div>
              <div className="text-caption text-muted-foreground">{missingLabel(e.itemType)} · {e.logDate}</div>
            </div>
            {hr && <RowActions moreActions={[{ kind: "delete", label: "Remove", onClick: () => del(e.id) }]} />}
          </div>
        ))}
      </div>
    );
  }
  return (

    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2"><div className="w-60 space-y-1"><Label>Person</Label><Combobox value={f.emp} onChange={(v) => setF({ ...f, emp: v })} options={personOptions(dir)} placeholder="Choose a person" searchPlaceholder="Search people..." /></div><div className="w-44 space-y-1"><Label>What is still needed</Label><Combobox value={f.type} onChange={(v) => setF({ ...f, type: v })} options={TYPES} placeholder="Item" searchPlaceholder="Search..." /></div><div className="space-y-1"><Label>Day</Label><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div><div className="flex-1 min-w-[10rem] space-y-1"><Label>Remarks</Label><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></div><Button size="sm" onClick={log} disabled={!f.emp}>Log</Button></div>
      {data.perPerson.length > 0 && <div className="flex flex-wrap gap-2">{data.perPerson.slice(0, 8).map((p) => <Badge key={p.employeeId} variant={p.count >= 5 ? "critical" : "warning"}>{p.name}: {p.count} day{p.count === 1 ? "" : "s"}</Badge>)}</div>}
      <div className="rounded-card border border-border overflow-x-auto"><Table className="w-full text-caption"><TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">Day</TableHead><TableHead className="px-3 py-2">Person</TableHead><TableHead className="px-3 py-2">Missing</TableHead><TableHead className="px-3 py-2">Remarks</TableHead>{hr && <TableHead className="px-3 py-2" />}</TableRow></TableHeader>
        <TableBody>{data.data.length === 0 ? <TableRow><TableCell colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No non-compliance logged in the last 30 days.</TableCell></TableRow> : data.data.map((e) => (<TableRow key={e.id} className="border-t border-border"><TableCell className="px-3 py-2">{e.logDate}</TableCell><TableCell className="px-3 py-2">{e.name}<div className="text-muted-foreground">{e.department}</div></TableCell><TableCell className="px-3 py-2">{TYPE_LABEL[e.itemType]}</TableCell><TableCell className="px-3 py-2">{e.remarks}</TableCell>{hr && <TableCell className="px-3 py-2"><button className="p-1 text-muted-foreground hover:text-crit" onClick={() => del(e.id)}><Trash2 className="w-3 h-3" /></button></TableCell>}</TableRow>))}</TableBody></Table></div>
    </div>
  );
}

export default function EmployeeRecordsHrms() {
  const hr = worksFor(getCurrentUser(), "records");
  const [tab, setTab] = useState<"ppe" | "compliance" | "cards">(hr ? "ppe" : "compliance");
  const [k, setK] = useState(0);
  useLiveRefresh(() => setK((x) => x + 1));
  return (
    <PageContainer title="Uniform, Safety Shoes and ID Cards">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">{(hr ? ([["ppe", "Uniform and shoes"], ["compliance", "Daily compliance"], ["cards", "ID cards"]] as const) : ([["ppe", "Uniform and shoes"], ["compliance", "Daily compliance"]] as const)).map(([key, label]) => <Button key={key} size="sm" variant={tab === key ? "default" : "outline"} onClick={() => setTab(key as any)}>{label}</Button>)}</div>
        </div>
        {tab === "ppe" ? <Items hr={hr} version={k} /> : tab === "compliance" ? <Compliance hr={hr} version={k} /> : <IdCards version={k} />}
      </div>
    </PageContainer>
  );
}
