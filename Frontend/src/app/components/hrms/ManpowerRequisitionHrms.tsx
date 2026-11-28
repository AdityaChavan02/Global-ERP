import Loader from "../ui/loader";
import { useIsMobile } from "../ui/use-mobile";
import { useEffect, useState } from "react";
import { Plus, RefreshCw, Check, X } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { SentActions } from "../ui/sent-actions";
import { getCurrentUser } from "../../utils/auth";
import { request } from "../../services/apiClient";
import { hodHiringApi } from "../../services/recruitmentApi";
import { DEPARTMENT_NAMES } from "../../config/departments";
import { uploadFile } from "../../utils/supabaseStorage";
import HiringTypeFields, { hiringLabel, hiringPayload } from "./HiringTypeFields";

interface Req {
  id: string; reqNo: string; department: string; designation: string; vacancies: number; reason: string; reasonDetail: string | null;
  hiringType: string | null; qualification: string | null; experience: string | null; roleSummary: string | null; responsibilities: string | null;
  requirements: string | null; workMode: string | null; requiredBy: string | null; salaryMin: number | null; salaryMax: number | null;
  jdFileUrl?: string | null; jdFileName?: string | null;
  status: string; raisedByName: string; raisedAt: string; decidedByName: string | null; decidedAt: string | null; decisionNote: string | null; roleId: string | null;
}
const REASONS = [
  { value: "NEW_POSITION", label: "New position" }, { value: "REPLACEMENT", label: "Replacement of someone who left" },
  { value: "EXPANSION", label: "Expansion of work" }, { value: "PROJECT", label: "Project need" }, { value: "OTHER", label: "Other" },
];
const MODES = [{ value: "ONSITE", label: "On site" }, { value: "HYBRID", label: "Hybrid" }, { value: "OFFSITE", label: "Off site" }];
const STATUS: Record<string, { label: string; tone: "warning" | "success" | "critical" | "secondary" }> = {
  PENDING_HR: { label: "Waiting for HR", tone: "warning" }, APPROVED: { label: "Approved", tone: "success" },
  RECRUITMENT_IN_PROGRESS: { label: "Recruitment in progress", tone: "success" }, REJECTED: { label: "Rejected", tone: "critical" }, CLOSED: { label: "Closed", tone: "secondary" },
};
const inr = (n: number | null) => (n ? `INR ${n.toLocaleString("en-IN")}` : "");
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");
const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";

function RaiseDialog({ open, onClose, onDone, isHr }: { open: boolean; onClose: () => void; onDone: () => void; isHr: boolean }) {
  const [titles, setTitles] = useState<string[]>([]);
  const [f, setF] = useState({ department: "", designation: "", vacancies: "1", reason: "", reasonDetail: "", qualification: "", experience: "", requiredBy: "", salaryMin: "", salaryMax: "", workMode: "", roleSummary: "", responsibilities: "", requirements: "" });
  const [hiring, setHiring] = useState({ hiringType: "", months: "" });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [jd, setJd] = useState<{ url: string; name: string } | null>(null);
  const [jdBusy, setJdBusy] = useState(false);
  const pickJd = async (file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { notify.error("The file is larger than 10 MB."); return; }
    setJdBusy(true);
    try { const { downloadURL } = await uploadFile(file, "requisition-jd"); setJd({ url: downloadURL, name: file.name }); }
    catch { notify.error("The file could not be uploaded. Try again."); }
    finally { setJdBusy(false); }
  };
  useEffect(() => { hodHiringApi.overview().then((r) => r.success && setTitles(r.titles)).catch(() => {}); }, []);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const send = async () => {
    if (!f.designation.trim()) { notify.error("Choose the designation."); return; }
    if (!f.reason) { notify.error("Choose the reason."); return; }
    if (isHr && !f.department) { notify.error("Choose the department."); return; }
    setBusy(true);
    try {
      const r = await request<{ success: boolean; message?: string }>(`/requisitions`, { method: "POST", body: JSON.stringify({ ...f, vacancies: Number(f.vacancies) || 1, ...hiringPayload(hiring.hiringType, hiring.months), salaryMin: f.salaryMin || undefined, salaryMax: f.salaryMax || undefined, jdFileUrl: jd?.url, jdFileName: jd?.name }) });
      if (r.success) { notify.success("Requisition sent to HR."); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Raise a manpower requisition</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {isHr && <div className="space-y-1"><Label>Department</Label><Combobox value={f.department} onChange={(v) => set("department", v)} options={DEPARTMENT_NAMES} placeholder="Select" searchPlaceholder="Search..." /></div>}
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 space-y-1"><Label>Designation</Label><Combobox value={f.designation} onChange={(v) => set("designation", v)} options={titles} allowCreate placeholder="Select or type" searchPlaceholder="Search or type..." /></div>
            <div className="space-y-1"><Label>Vacancies</Label><Input type="number" min={1} value={f.vacancies} onChange={(e) => set("vacancies", e.target.value)} /></div>
          </div>
          <div className="space-y-1"><Label>Reason for the requirement</Label><Combobox value={f.reason} onChange={(v) => set("reason", v)} options={REASONS} placeholder="Select" searchPlaceholder="Search..." /></div>
          <div className="space-y-1"><Label>Needed by</Label><Input type="date" value={f.requiredBy} onChange={(e) => set("requiredBy", e.target.value)} /></div>
          <button type="button" className="text-caption font-semibold text-primary" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Hide extra details" : "Add more details (optional)"}</button>
          {more && <div className="space-y-3">
          <div className="space-y-1"><Label>Details of the reason</Label><textarea className={area} rows={2} value={f.reasonDetail} onChange={(e) => set("reasonDetail", e.target.value)} placeholder="For a replacement, who left and when" /></div>
          <HiringTypeFields hiringType={hiring.hiringType} months={hiring.months} onChange={setHiring} />
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Qualification</Label><Input value={f.qualification} onChange={(e) => set("qualification", e.target.value)} placeholder="e.g. ITI, Diploma, BE Mechanical" /></div>
            <div className="space-y-1"><Label>Experience</Label><Input value={f.experience} onChange={(e) => set("experience", e.target.value)} placeholder="e.g. 2 to 4 years" /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Salary from (INR/yr)</Label><Input inputMode="numeric" value={f.salaryMin} onChange={(e) => set("salaryMin", e.target.value.replace(/\D/g, ""))} /></div>
            <div className="space-y-1"><Label>to (INR/yr)</Label><Input inputMode="numeric" value={f.salaryMax} onChange={(e) => set("salaryMax", e.target.value.replace(/\D/g, ""))} /></div>
          </div>
          <div className="space-y-1"><Label>Work mode</Label><Combobox value={f.workMode} onChange={(v) => set("workMode", v)} options={MODES} placeholder="On site, hybrid or off site" searchPlaceholder="Search..." /></div>
          <div className="space-y-1"><Label>About the role</Label><textarea className={area} rows={2} value={f.roleSummary} onChange={(e) => set("roleSummary", e.target.value)} /></div>
          <div className="space-y-1"><Label>Roles and responsibilities</Label><textarea className={area} rows={3} value={f.responsibilities} onChange={(e) => set("responsibilities", e.target.value)} placeholder="One duty per line" /></div>
          <div className="space-y-1"><Label>What we are looking for</Label><textarea className={area} rows={3} value={f.requirements} onChange={(e) => set("requirements", e.target.value)} /></div>
          <div className="space-y-1">
            <Label>Job description file (optional)</Label>
            {jd ? <div className="flex items-center gap-2 text-caption"><a href={jd.url} target="_blank" rel="noreferrer" className="text-primary underline truncate">{jd.name}</a><Button size="xs" variant="ghost" onClick={() => setJd(null)}>Remove</Button></div>
              : <input type="file" accept=".pdf,.doc,.docx" disabled={jdBusy} onChange={(e) => { pickJd(e.target.files?.[0] ?? null); e.target.value = ""; }} className="block text-caption" />}
            {jdBusy && <p className="text-caption text-muted-foreground">Uploading.</p>}
          </div>
          </div>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={send} disabled={busy}>{busy ? "Sending." : "Send to HR"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ req, onClose, onDone }: { req: Req | null; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!req) return;
    setBusy(true);
    try {
      const r = await request<{ success: boolean; message?: string }>(`/requisitions/${req.id}/decide`, { method: "POST", body: JSON.stringify({ decision: "REJECTED", note }) });
      if (r.success) { notify.success("Rejected."); setNote(""); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={!!req} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Reject {req?.reqNo}</DialogTitle></DialogHeader>
        <div className="space-y-1"><Label>Reason (the department head will see this)</Label><textarea className={area} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <DialogFooter><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={go} disabled={busy || !note.trim()}>Reject</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ManpowerRequisitionHrms() {
  const [rows, setRows] = useState<Req[]>([]);
  const [who, setWho] = useState<string>("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [raise, setRaise] = useState(false);
  const [rejecting, setRejecting] = useState<Req | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const r = await request<{ success: boolean; who: string; data: Req[]; counts: Record<string, number>; message?: string }>(`/requisitions${filter ? `?status=${filter}` : ""}`);
      if (r.success) { setRows(r.data); setWho(r.who); setCounts(r.counts); } else setError(r.message || "Could not load.");
    } catch (e: any) { setError(e?.message || "You do not have access to manpower requisitions."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [filter]);

  const decide = async (r: Req, decision: "APPROVED" | "REJECTED") => {
    setBusy(r.id);
    try {
      const res = await request<{ success: boolean; message?: string }>(`/requisitions/${r.id}/decide`, { method: "POST", body: JSON.stringify({ decision }) });
      if (res.success) { notify.success("Approved. The role is open in Recruitment."); load(); } else notify.error(res.message || "Could not save.");
    } catch (e: any) { notify.error(e?.message || "Could not save."); }
    finally { setBusy(null); }
  };
  const close = async (r: Req) => {
    setBusy(r.id);
    try { const res = await request<{ success: boolean }>(`/requisitions/${r.id}/close`, { method: "POST", body: "{}" }); if (res.success) load(); } catch { notify.error("Could not close."); }
    finally { setBusy(null); }
  };

  const canRaise = who === "HEAD" || who === "HR";
  const phone = useIsMobile();
  const [openId, setOpenId] = useState<string | null>(null);
  const remind = async (r: Req) => {
    setBusy(r.id);
    try {
      const res = await request<{ success: boolean; sent?: number; message?: string }>(`/requisitions/${r.id}/remind`, { method: "POST", body: "{}" });
      if (res.success) { notify.success(`Reminder ${res.sent} of 3 sent to HR.`); load(); } else notify.error(res.message || "Could not send.");
    } catch (e: any) { notify.error(e?.message || "Could not send."); }
    finally { setBusy(null); }
  };
  // The person who raised a requisition can change or withdraw it until HR decides.
  const me = getCurrentUser()?.employee_id;
  const mine = (r: Req) => (r as unknown as { raisedBy?: string }).raisedBy === me;
  const sentActions = (r: Req) => (
    <SentActions kind="requisition" id={r.id} what="requisition" onDone={load}
      fields={[
        { name: "designation", label: "Role", value: r.designation },
        { name: "vacancies", label: "How many", value: r.vacancies, type: "number" },
        { name: "requiredBy", label: "Needed by", value: r.requiredBy ? String(r.requiredBy).slice(0, 10) : "", type: "date" },
      ]} />
  );
  if (phone) {
    // Phone: one line per requisition; tap to see the rest.
    return (
      <PageContainer title="Manpower Requisition">
        {canRaise && <Button className="w-full" onClick={() => setRaise(true)}>Raise requisition</Button>}
        {error ? <p className="mt-3 text-caption text-crit">{error}</p> : loading ? <Loader /> : rows.length === 0 ? <p className="py-8 text-center text-muted-foreground">No requisitions.</p> : (
          <ul className="mt-3 space-y-2">
            {rows.map((r) => {
              const sent = (r as any).reminders ?? 0;
              const last = (r as any).lastReminder ? new Date((r as any).lastReminder).getTime() : 0;
              const wait = last && Date.now() - last < 2 * 86400000 ? new Date(last + 2 * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null;
              const open = openId === r.id;
              return (
                <li key={r.id} className="m-card">
                  <button type="button" className="w-full text-left" aria-expanded={open} onClick={() => setOpenId(open ? null : r.id)}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-semibold">{r.designation} × {r.vacancies}</span>
                      <Badge variant={STATUS[r.status]?.tone ?? "secondary"}>{STATUS[r.status]?.label ?? r.status}</Badge>
                    </span>
                    <span className="block truncate text-[12px] text-muted-foreground">{r.department} · {fmt(r.raisedAt)}</span>
                  </button>
                  {open && (
                    <div className="mt-3 space-y-2 text-[13px]">
                      <div className="grid grid-cols-2 gap-2">
                        <div><div className="text-muted-foreground">Number</div>{r.reqNo}</div>
                        <div><div className="text-muted-foreground">Needed by</div>{r.requiredBy ? fmt(r.requiredBy) : "-"}</div>
                        <div><div className="text-muted-foreground">Reason</div>{REASONS.find((x) => x.value === r.reason)?.label ?? r.reason}</div>
                        <div><div className="text-muted-foreground">Salary</div>{r.salaryMin ? `${inr(r.salaryMin)}${r.salaryMax && r.salaryMax !== r.salaryMin ? ` to ${inr(r.salaryMax)}` : ""}` : "-"}</div>
                        <div><div className="text-muted-foreground">Raised by</div>{r.raisedByName}</div>
                        {r.decisionNote && <div><div className="text-muted-foreground">HR note</div>{r.decisionNote}</div>}
                      </div>
                      {r.status === "PENDING_HR" && mine(r) && sentActions(r)}
                      {r.status === "PENDING_HR" && who === "HR" && (
                        <div className="flex gap-2">
                          <Button size="sm" disabled={busy === r.id} onClick={() => decide(r, "APPROVED")}>Approve</Button>
                          <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => setRejecting(r)}>Reject</Button>
                        </div>
                      )}
                      {r.status === "PENDING_HR" && who === "HEAD" && (
                        <div>
                          <Button size="sm" variant="outline" disabled={busy === r.id || sent >= 3 || !!wait} onClick={() => remind(r)}>Remind HR ({sent} of 3 sent)</Button>
                          {wait && sent < 3 && <p className="mt-1 text-[12px] text-muted-foreground">Next reminder from {wait}.</p>}
                        </div>
                      )}
                      {r.status === "RECRUITMENT_IN_PROGRESS" && who === "HR" && <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => close(r)}>Close</Button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <RaiseDialog open={raise} onClose={() => setRaise(false)} onDone={load} isHr={who === "HR"} />
        <RejectDialog req={rejecting} onClose={() => setRejecting(null)} onDone={load} />
      </PageContainer>
    );
  }

  const stat = (k: string, label: string) => (
    <button key={k} onClick={() => setFilter(filter === k ? "" : k)} className={`rounded-card border px-4 py-2 text-left ${filter === k ? "border-primary bg-primary/5" : "border-border bg-card"}`}>
      <div className="text-section text-foreground">{counts[k] ?? 0}</div><div className="text-caption text-muted-foreground">{label}</div>
    </button>
  );

  return (
    <PageContainer title="Manpower Requisition">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-caption text-muted-foreground">
            {who === "HEAD" ? "Ask HR for new people for your department. HR reviews it, and approval opens the role in Recruitment." : who === "HR" ? "Review requisitions from department heads. Approving opens the role in Recruitment." : "Requisitions across the company (view only)."}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={load} disabled={loading}><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /></Button>
            {canRaise && <Button write size="sm" onClick={() => setRaise(true)}><Plus className="w-3.5 h-3.5" /> Raise requisition</Button>}
          </div>
        </div>
        {error ? <p className="text-caption text-crit">{error}</p> : (
          <>
            <div className="flex flex-wrap gap-2">{stat("PENDING_HR", "Waiting for HR")}{stat("RECRUITMENT_IN_PROGRESS", "In recruitment")}{stat("REJECTED", "Rejected")}{stat("CLOSED", "Closed")}</div>
            <div className="rounded-card border border-border overflow-x-auto">
              <table className="w-full text-caption">
                <thead><tr className="text-left text-muted-foreground bg-muted/40"><th className="px-3 py-2">No.</th><th className="px-3 py-2">Department</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Needed</th><th className="px-3 py-2">Salary range</th><th className="px-3 py-2">Raised by</th><th className="px-3 py-2">Status</th>{(who === "HR" || rows.some((r) => r.status === "PENDING_HR" && mine(r))) && <th className="px-3 py-2">Action</th>}</tr></thead>
                <tbody>
                  {rows.length === 0 ? <tr><td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">{loading ? "Loading." : "No requisitions."}</td></tr> : rows.map((r) => (
                    <tr key={r.id} className="border-t border-border align-top">
                      <td className="px-3 py-2 font-mono text-muted-foreground whitespace-nowrap">{r.reqNo}</td>
                      <td className="px-3 py-2">{r.department}</td>
                      <td className="px-3 py-2"><div className="text-label text-foreground">{r.designation}</div><div className="text-muted-foreground">{REASONS.find((x) => x.value === r.reason)?.label}{r.hiringType ? ` · ${hiringLabel(r.hiringType)}` : ""}</div>{r.reasonDetail && <div className="text-muted-foreground">{r.reasonDetail}</div>}{r.jdFileUrl && <a href={r.jdFileUrl} target="_blank" rel="noreferrer" className="text-primary underline">Job description: {r.jdFileName || "file"}</a>}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.vacancies} vacanc{r.vacancies === 1 ? "y" : "ies"}{r.requiredBy ? <div className="text-muted-foreground">by {fmt(r.requiredBy)}</div> : null}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.salaryMin ? `${inr(r.salaryMin)}${r.salaryMax && r.salaryMax !== r.salaryMin ? ` to ${inr(r.salaryMax)}` : ""}` : "-"}</td>
                      <td className="px-3 py-2">{r.raisedByName}<div className="text-muted-foreground">{fmt(r.raisedAt)}</div></td>
                      <td className="px-3 py-2"><Badge variant={STATUS[r.status]?.tone ?? "secondary"}>{STATUS[r.status]?.label ?? r.status}</Badge>{r.decisionNote && <div className="text-muted-foreground mt-1">{r.decidedByName}: {r.decisionNote}</div>}</td>
                      {who !== "HR" && rows.some((x) => x.status === "PENDING_HR" && mine(x)) && (
                        <td className="px-3 py-2">{r.status === "PENDING_HR" && mine(r) && sentActions(r)}</td>
                      )}
                      {who === "HR" && (
                        <td className="px-3 py-2">
                          {r.status === "PENDING_HR" && mine(r) && sentActions(r)}
                          {r.status === "PENDING_HR" ? (
                            <div className="flex gap-1.5"><Button size="xs" disabled={busy === r.id} onClick={() => decide(r, "APPROVED")}><Check className="w-3 h-3" /> Approve</Button><Button size="xs" variant="ghost" disabled={busy === r.id} onClick={() => setRejecting(r)}><X className="w-3 h-3" /> Reject</Button></div>
                          ) : r.status === "RECRUITMENT_IN_PROGRESS" ? <Button write size="xs" variant="outline" disabled={busy === r.id} onClick={() => close(r)}>Close</Button> : null}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <RaiseDialog open={raise} onClose={() => setRaise(false)} onDone={load} isHr={who === "HR"} />
      <RejectDialog req={rejecting} onClose={() => setRejecting(null)} onDone={load} />
    </PageContainer>
  );
}
