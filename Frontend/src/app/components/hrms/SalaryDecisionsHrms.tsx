import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { Plus, FileText, Search } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";

import SalaryDraftActions from "./SalaryDraftActions";

export interface Proposal {
  id: string; kind: string; employeeId: string | null; candidateId: string | null; subjectName: string; department: string | null;
  designationFrom: string | null; designationTo: string | null; previousCtc: number | null; hodQuote: number | null; hrQuote: number | null;
  verbalNote: string | null; effectiveDate: string | null; status: string; directorAmount: number | null; directorNote: string | null;
  financeAmount: number | null; financeNote: string | null; letterNo: string | null; createdAt: string;
}
type Who = { isHr: boolean; isDirector: boolean; isFinance: boolean; isHead: boolean };

const KIND = [{ value: "REVISION", label: "Salary revision (increment)" }, { value: "PROMOTION", label: "Promotion" }];
const KIND_LABEL: Record<string, string> = { NEW_HIRE: "New hire", REVISION: "Revision", PROMOTION: "Promotion" };
const STATUS: Record<string, { label: string; tone: "warning" | "success" | "critical" | "secondary" }> = {
  DRAFT: { label: "Draft with HR", tone: "secondary" }, PENDING_DIRECTOR: { label: "With the director", tone: "warning" },
  PENDING_FINANCE: { label: "With finance", tone: "warning" }, FIXED: { label: "Salary fixed", tone: "success" }, REJECTED: { label: "Rejected", tone: "critical" },
};
const inr = (n: number | null) => (n ? `INR ${n.toLocaleString("en-IN")}` : "-");
const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";

/** HR starts a salary decision: revision or promotion for an employee, or the offer salary for a candidate. */
export function NewSalaryDialog({ open, onClose, onDone, candidate }: { open: boolean; onClose: () => void; onDone: () => void; candidate?: { id: string; name: string; positionTitle: string } | null }) {
  const [dir, setDir] = useState<DirectoryEmployee[]>([]);
  const [kind, setKind] = useState(candidate ? "NEW_HIRE" : "REVISION");
  const [emp, setEmp] = useState("");
  const [to, setTo] = useState("");
  const [hod, setHod] = useState("");
  const [hr, setHr] = useState("");
  const [verbal, setVerbal] = useState("");
  const [eff, setEff] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!candidate) tasksApi.directory().then((r) => r.success && setDir(r.employees)).catch(() => {}); }, [candidate]);
  const go = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { kind: candidate ? "NEW_HIRE" : kind, hodQuote: hod || undefined, hrQuote: hr || undefined, verbalNote: verbal || undefined, effectiveDate: eff || undefined };
      if (candidate) body.candidateId = candidate.id; else body.employeeId = emp;
      if (kind === "PROMOTION") body.designationTo = to;
      const r = await request<{ success: boolean; message?: string }>(`/salary-proposals`, { method: "POST", body: JSON.stringify(body) });
      if (r.success) { notify.success("Saved as a draft. Send it to the director when the quotes are ready."); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{candidate ? `Salary for ${candidate.name} (offer)` : "New salary decision"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {!candidate && (
            <>
              <div className="space-y-1"><Label>Kind</Label><Combobox value={kind} onChange={setKind} options={KIND} placeholder="Select" searchPlaceholder="Search..." /></div>
              <div className="space-y-1"><Label>Employee</Label><Combobox value={emp} onChange={setEmp} options={dir.map((d) => ({ value: d.EMPNO, label: d.name, hint: d.department ?? undefined }))} placeholder="Choose a person" searchPlaceholder="Search people..." /></div>
              {kind === "PROMOTION" && <div className="space-y-1"><Label>New designation</Label><Input value={to} onChange={(e) => setTo(e.target.value)} /></div>}
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Department head's quote (INR/yr)</Label><Input inputMode="numeric" value={hod} onChange={(e) => setHod(e.target.value.replace(/\D/g, ""))} /></div>
            <div className="space-y-1"><Label>HR's quote (INR/yr)</Label><Input inputMode="numeric" value={hr} onChange={(e) => setHr(e.target.value.replace(/\D/g, ""))} /></div>
          </div>
          <div className="space-y-1"><Label>If it was agreed in a conversation, note it</Label><textarea className={area} rows={2} value={verbal} onChange={(e) => setVerbal(e.target.value)} placeholder="Who agreed what, and when" /></div>
          {!candidate && <div className="space-y-1"><Label>Effective from</Label><Input type="date" value={eff} onChange={(e) => setEff(e.target.value)} /></div>}
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={go} disabled={busy || (!candidate && !emp)}>Save draft</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DecisionDialog({ p, who, onClose, onDone }: { p: Proposal | null; who: Who; onClose: () => void; onDone: () => void }) {
  const stage = p?.status === "PENDING_FINANCE" ? "finance" : "director";
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (p) { setAmount(String(p.directorAmount ?? Math.max(p.hodQuote ?? 0, p.hrQuote ?? 0) ?? "")); setNote(""); } }, [p?.id]);
  const send = async (decision: "APPROVED" | "REJECTED") => {
    if (!p) return;
    setBusy(true);
    try {
      const r = await request<{ success: boolean; message?: string }>(`/salary-proposals/${p.id}/${stage}`, { method: "POST", body: JSON.stringify({ decision, amount: stage === "director" ? amount : undefined, note }) });
      if (r.success) { notify.success(decision === "APPROVED" ? (stage === "finance" ? "Confirmed. The salary is fixed." : "Approved. It is now with finance.") : "Rejected."); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(false); }
  };
  if (!p) return null;
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{stage === "finance" ? "Confirm salary" : "Approve salary"} - {p.subjectName}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-caption">
          <div className="rounded-field border border-border p-3 space-y-1">
            {p.previousCtc ? <div className="flex justify-between"><span className="text-muted-foreground">Previous CTC</span><span className="font-medium">{inr(p.previousCtc)}</span></div> : null}
            <div className="flex justify-between"><span className="text-muted-foreground">Department head quoted</span><span className="font-medium">{inr(p.hodQuote)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">HR quoted</span><span className="font-medium">{inr(p.hrQuote)}</span></div>
            {p.designationTo ? <div className="flex justify-between"><span className="text-muted-foreground">New designation</span><span className="font-medium">{p.designationTo}</span></div> : null}
            {p.verbalNote ? <div className="text-muted-foreground">Agreed in conversation: {p.verbalNote}</div> : null}
            {stage === "finance" && <div className="flex justify-between"><span className="text-muted-foreground">Director approved</span><span className="font-semibold text-good">{inr(p.directorAmount)}</span></div>}
          </div>
          {stage === "director" && <div className="space-y-1"><Label>Approved annual CTC (INR)</Label><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></div>}
          <div className="space-y-1"><Label>Note (needed to decline)</Label><textarea className={area} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          {stage === "finance" && <p className="text-muted-foreground">Confirming fixes this salary in the Employee Master and payroll, and can't yet be undone here.</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="outline" onClick={() => send("REJECTED")} disabled={busy || !note.trim()}>Reject</Button>
          <Button onClick={() => send("APPROVED")} disabled={busy || (stage === "director" && !amount)}>{stage === "finance" ? "Confirm and fix salary" : "Approve"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function SalaryDecisionsHrms() {
  const [rows, setRows] = useState<Proposal[]>([]);
  const [who, setWho] = useState<Who>({ isHr: false, isDirector: false, isFinance: false, isHead: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [deciding, setDeciding] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading((v) => v); setError(null);
    try {
      const r = await request<{ success: boolean; who: Who; data: Proposal[]; message?: string }>(`/salary-proposals`);
      if (r.success) { setRows(r.data); setWho(r.who); } else setError(r.message || "Could not load.");
    } catch (e: any) { setError(e?.message || "You do not have access to salary decisions."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  useLiveRefresh(() => void load());

  const submit = async (p: Proposal) => {
    setBusy(p.id);
    try { const r = await request<{ success: boolean; message?: string }>(`/salary-proposals/${p.id}/submit`, { method: "POST", body: "{}" }); if (r.success) { notify.success("Sent to the director."); load(); } else notify.error(r.message || "Could not send."); }
    catch (e: any) { notify.error(e?.message || "Could not send."); } finally { setBusy(null); }
  };
  const openLetter = async (p: Proposal) => {
    try {
      const send = () => fetch(`${API_BASE}/salary-proposals/${p.id}/letter`, { credentials: "same-origin" });
      let res = await send();
      if (res.status === 401 && (await refreshOnce())) res = await send();
      if (!res.ok) { notify.error("Could not draw the letter."); return; }
      const url = URL.createObjectURL(await res.blob());
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { notify.error("Could not draw the letter."); }
  };

  const showPrev = who.isFinance || who.isDirector;
  const q = search.trim().toLowerCase();
  const view = q ? rows.filter((p) => `${p.subjectName} ${p.department ?? ""} ${p.letterNo ?? ""} ${p.designationTo ?? ""}`.toLowerCase().includes(q)) : rows;
  return (
    <PageContainer title="Salary Decisions">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input aria-label="Search" placeholder="Search by name, department or letter no." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
          {who.isHr && <Button write size="sm" onClick={() => setAdding(true)}><Plus className="w-3.5 h-3.5" /> New decision</Button>}
        </div>
        {error ? <p className="text-caption text-crit">{error}</p> : (
          <>
          <ul className="space-y-3 md:hidden">
            {view.length === 0 && <li className="rounded-card border border-dashed border-border bg-card px-4 py-10 text-center text-caption text-muted-foreground">{loading ? "Loading." : "No salary decisions."}</li>}
            {view.map((p) => {
              const headOnly = who.isHead && !who.isHr && !who.isDirector && !who.isFinance;
              const stat = (label: string, value: React.ReactNode) => <div className="min-w-0"><div className="text-caption uppercase tracking-wide text-muted-foreground">{label}</div><div className="text-body font-medium text-foreground">{value}</div></div>;
              return (
                <li key={p.id} className="rounded-card border border-border bg-card p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-body font-semibold text-foreground">{p.subjectName}</div>
                      <div className="truncate text-caption text-muted-foreground">{[p.department, p.designationTo ? `to ${p.designationTo}` : ""].filter(Boolean).join(" · ")}</div>
                    </div>
                    <Badge variant={STATUS[p.status]?.tone ?? "secondary"} className="shrink-0">{STATUS[p.status]?.label ?? p.status}</Badge>
                  </div>
                  <p className="mt-1 text-caption text-muted-foreground">{KIND_LABEL[p.kind] ?? p.kind}{p.letterNo ? <span className="font-mono"> · {p.letterNo}</span> : null}</p>
                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3">
                    {showPrev && stat("Previous CTC", inr(p.previousCtc))}
                    {stat("Approved", p.financeAmount ? <span className="font-semibold text-good">{inr(p.financeAmount)}</span> : p.directorAmount ? inr(p.directorAmount) : "-")}
                    {stat("Head quote", inr(p.hodQuote))}
                    {!headOnly && stat("HR quote", inr(p.hrQuote))}
                  </div>
                  {p.verbalNote && <p className="mt-3 text-caption text-muted-foreground">{p.verbalNote}</p>}
                  {(p.directorNote || p.financeNote) && <p className="mt-1 text-caption text-muted-foreground">{p.directorNote}{p.directorNote && p.financeNote ? " · " : ""}{p.financeNote}</p>}
                  <div className="mt-3 flex flex-wrap items-center justify-start gap-2">
                    {p.status === "DRAFT" && who.isHr && <Button write size="sm" disabled={busy === p.id} onClick={() => submit(p)}>Send to director</Button>}
                    {p.status === "DRAFT" && who.isHr && <SalaryDraftActions draft={p} onDone={() => void load()} />}
                    {p.status === "PENDING_DIRECTOR" && who.isDirector && <Button size="sm" onClick={() => setDeciding(p)}>Review</Button>}
                    {p.status === "PENDING_FINANCE" && who.isFinance && <Button size="sm" onClick={() => setDeciding(p)}>Confirm</Button>}
                    {p.status === "FIXED" && p.employeeId && (who.isHr || who.isFinance || who.isDirector) && <Button size="sm" variant="outline" onClick={() => openLetter(p)}><FileText className="w-3.5 h-3.5" /> Letter</Button>}
                    {p.status === "FIXED" && p.candidateId && <span className="text-caption text-muted-foreground">Ready for the offer in Recruitment</span>}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden rounded-card border border-border overflow-x-auto md:block">
            <Table className="w-full text-caption">
              <TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">Person</TableHead><TableHead className="px-3 py-2">Kind</TableHead>{showPrev && <TableHead className="px-3 py-2">Previous CTC</TableHead>}<TableHead className="px-3 py-2">Quotes</TableHead><TableHead className="px-3 py-2">Approved</TableHead><TableHead className="px-3 py-2">Status</TableHead><TableHead className="px-3 py-2">Action</TableHead></TableRow></TableHeader>
              <TableBody>
                {view.length === 0 ? <TableRow><TableCell colSpan={showPrev ? 7 : 6} className="px-3 py-10 text-center text-muted-foreground">{loading ? "Loading." : "No salary decisions."}</TableCell></TableRow> : view.map((p) => (
                  <TableRow key={p.id} className="border-t border-border align-top">
                    <TableCell className="px-3 py-2"><div className="text-label text-foreground">{p.subjectName}</div><div className="text-muted-foreground">{p.department}{p.designationTo ? ` · to ${p.designationTo}` : ""}</div></TableCell>
                    <TableCell className="px-3 py-2">{KIND_LABEL[p.kind] ?? p.kind}{p.letterNo ? <div className="font-mono text-muted-foreground">{p.letterNo}</div> : null}</TableCell>
                    {showPrev && <TableCell className="px-3 py-2 whitespace-nowrap">{inr(p.previousCtc)}</TableCell>}
                    <TableCell className="px-3 py-2 whitespace-nowrap">Head {inr(p.hodQuote)}{who.isHead && !who.isHr && !who.isDirector && !who.isFinance ? "" : <><br />HR {inr(p.hrQuote)}</>}{p.verbalNote ? <div className="text-muted-foreground max-w-[14rem] whitespace-normal">{p.verbalNote}</div> : null}</TableCell>
                    <TableCell className="px-3 py-2 whitespace-nowrap">{p.financeAmount ? <span className="font-semibold text-good">{inr(p.financeAmount)}</span> : p.directorAmount ? inr(p.directorAmount) : "-"}{p.directorNote ? <div className="text-muted-foreground whitespace-normal max-w-[14rem]">{p.directorNote}</div> : null}{p.financeNote ? <div className="text-muted-foreground whitespace-normal max-w-[14rem]">{p.financeNote}</div> : null}</TableCell>
                    <TableCell className="px-3 py-2"><Badge variant={STATUS[p.status]?.tone ?? "secondary"}>{STATUS[p.status]?.label ?? p.status}</Badge></TableCell>
                    <TableCell className="px-3 py-2">
                      {p.status === "DRAFT" && who.isHr && <Button write size="xs" disabled={busy === p.id} onClick={() => submit(p)}>Send to director</Button>}
                      {p.status === "DRAFT" && who.isHr && <SalaryDraftActions draft={p} onDone={() => void load()} />}
                      {p.status === "PENDING_DIRECTOR" && who.isDirector && <Button size="xs" onClick={() => setDeciding(p)}>Review</Button>}
                      {p.status === "PENDING_FINANCE" && who.isFinance && <Button size="xs" onClick={() => setDeciding(p)}>Confirm</Button>}
                      {p.status === "FIXED" && p.employeeId && (who.isHr || who.isFinance || who.isDirector) && <Button size="xs" variant="outline" onClick={() => openLetter(p)}><FileText className="w-3 h-3" /> Letter</Button>}
                      {p.status === "FIXED" && p.candidateId && <span className="text-muted-foreground">Ready for the offer in Recruitment</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          </>
        )}
      </div>
      <NewSalaryDialog open={adding} onClose={() => setAdding(false)} onDone={load} />
      <DecisionDialog p={deciding} who={who} onClose={() => setDeciding(null)} onDone={load} />
    </PageContainer>
  );
}
