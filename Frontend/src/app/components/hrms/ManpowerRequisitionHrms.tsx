import Loader from "../ui/loader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useIsMobile } from "../ui/use-mobile";
import { useEffect, useState } from "react";
import { Plus, Check, X, UploadCloud, Paperclip, Search } from "lucide-react";
import { InsightsSection } from "../ui/insights-section";
import { Tiles } from "./ReviewKit";
import { Bars } from "../charts/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { SentActions } from "../ui/sent-actions";
import { getCurrentUser, hasArea } from "../../utils/auth";
import { request } from "../../services/apiClient";
import { hodHiringApi } from "../../services/recruitmentApi";
import { DEPARTMENT_NAMES } from "../../config/departments";
import { uploadFile } from "../../utils/supabaseStorage";
import HiringTypeFields, { hiringLabel, hiringPayload } from "./HiringTypeFields";

interface Req {
  headRemarks?: string | null;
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
  DRAFT: { label: "Draft", tone: "secondary" },
  PENDING_HR: { label: "Waiting for senior management", tone: "warning" }, APPROVED: { label: "Approved", tone: "success" },
  RECRUITMENT_IN_PROGRESS: { label: "Recruitment in progress", tone: "success" }, REJECTED: { label: "Rejected", tone: "critical" }, CLOSED: { label: "Closed", tone: "secondary" },
};
const inr = (n: number | null) => (n ? `INR ${n.toLocaleString("en-IN")}` : "");
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");
const QUALIFICATIONS = ["10th pass", "12th pass", "ITI", "Diploma", "BE / BTech", "BSc", "BCom", "BBA", "MBA", "MSc", "MCom", "Any graduate", "Any post graduate"];
const EXPERIENCE = ["Fresher", "Up to 1 year", "1 to 2 years", "2 to 4 years", "4 to 6 years", "6 to 10 years", "10 years or more"];
/** Ready-made role descriptions the requester can start from, then change. */
const ROLE_TEMPLATES: { name: string; about: string; duties: string; wanted: string }[] = [
  { name: "Machine operator (laser, CNC, press)", about: "Runs and looks after a production machine and turns drawings into good parts on time.", duties: "Set up the machine and tools as per the drawing\nRun production to the daily plan\nCheck the first piece and then samples during the run\nKeep the machine clean and report faults early\nKeep the shift log up to date", wanted: "ITI or Diploma in a related trade\nCan read a drawing and use basic measuring tools\nWilling to work in shifts" },
  { name: "Quality inspector", about: "Checks incoming, in-process and final parts so only good work leaves the factory.", duties: "Inspect parts against the drawing and standard\nRecord measurements and keep the inspection reports\nMark and separate rejected parts\nTell the production head about repeated faults\nKeep gauges and instruments in calibration", wanted: "Diploma or ITI in mechanical or a related trade\nKnows vernier, micrometer and height gauge\nCareful and honest with records" },
  { name: "Helper / assistant", about: "Supports the team with material handling and day to day shop floor work.", duties: "Move material to and from the machines\nHelp the operator with loading and unloading\nKeep the work area clean and in order\nFollow the safety rules at all times", wanted: "10th pass or above\nPhysically fit for floor work\nWilling to learn on the job" },
  { name: "Store keeper", about: "Receives, stores and issues material and keeps the stock records right.", duties: "Receive material and check it against the challan\nStore and label items in their place\nIssue material against a slip and record it\nCount stock regularly and report differences\nPrepare daily stock entries", wanted: "12th pass or graduate\nBasic computer and Excel skills\nOrderly and accurate" },
  { name: "Accounts executive", about: "Keeps day to day accounts, bills and payments in order.", duties: "Enter vouchers and bills in the accounts software\nFollow up payments and receipts\nPrepare GST and TDS working papers\nMatch bank statements with the books\nHelp with month end closing", wanted: "BCom or above\nKnows Tally or similar software\nUnderstands GST basics" },
  { name: "HR / admin executive", about: "Supports hiring, attendance, records and general office administration.", duties: "Maintain employee files and attendance records\nCoordinate interviews and joining formalities\nHandle visitors, courier and office supplies\nHelp in payroll inputs and statutory filings", wanted: "Graduate in any stream\nGood communication in English, Hindi and Marathi\nComfortable with Excel and email" },
  { name: "Sales / marketing executive", about: "Finds customers, follows enquiries and brings in orders.", duties: "Follow up enquiries and send quotations\nVisit customers and keep the relationship warm\nTrack orders to dispatch with the factory\nKeep the enquiry and order tracker up to date", wanted: "Graduate, preferably with a technical background\nGood communication\nTwo wheeler and willingness to travel" },
];
const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";

function RaiseDialog({ open, onClose, onDone, isHr, draft }: { open: boolean; onClose: () => void; onDone: () => void; isHr: boolean; draft: Req | null }) {
  // Drafts and head remarks are for admin and HR until released to everyone.
  const released = hasArea(getCurrentUser(), "hr_preview");
  const [remarks, setRemarks] = useState("");
  const [titles, setTitles] = useState<string[]>([]);
  const [f, setF] = useState({ department: "", designation: "", vacancies: "1", reason: "", reasonDetail: "", qualification: "", experience: "", requiredBy: "", salaryMin: "", salaryMax: "", workMode: "", roleSummary: "", responsibilities: "", requirements: "" });
  const [hiring, setHiring] = useState({ hiringType: "", months: "" });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [jd, setJd] = useState<{ url: string; name: string } | null>(null);
  const [jdBusy, setJdBusy] = useState(false);
  const [net, setNet] = useState<{ monthlyNet: number | null; monthlyGross?: number; monthlyDeductions?: number } | null>(null);
  const [tpl, setTpl] = useState("");
  const pickJd = async (file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { notify.error("The file is larger than 10 MB."); return; }
    setJdBusy(true);
    try { const { downloadURL } = await uploadFile(file, "requisition-jd"); setJd({ url: downloadURL, name: file.name }); }
    catch { notify.error("The file could not be uploaded. Try again."); }
    finally { setJdBusy(false); }
  };
  // What the annual CTC comes to each month in hand, by the company's own payroll rules.
  useEffect(() => {
    if (!f.salaryMin) { setNet(null); return; }
    const t = setTimeout(() => { request<{ success: boolean; monthlyNet: number | null; monthlyGross?: number; monthlyDeductions?: number }>(`/requisitions/net-pay?ctc=${f.salaryMin}`).then((r) => r.success && setNet(r)).catch(() => setNet(null)); }, 400);
    return () => clearTimeout(t);
  }, [f.salaryMin]);
  const pickTemplate = (name: string) => {
    setTpl(name);
    const t = ROLE_TEMPLATES.find((x) => x.name === name);
    if (t) setF((p) => ({ ...p, roleSummary: t.about, responsibilities: t.duties, requirements: t.wanted }));
  };
  useEffect(() => { hodHiringApi.overview().then((r) => r.success && setTitles(r.titles)).catch(() => {}); }, []);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  // Opening the box starts from the draft being continued, or empty.
  useEffect(() => {
    if (!open) return;
    const d = (draft ?? {}) as Record<string, any>;
    setF((p) => Object.fromEntries(Object.keys(p).map((k) => [k, d[k] != null ? String(d[k]) : k === "vacancies" ? "1" : ""])) as typeof p);
    setRemarks(d.headRemarks ?? "");
    setHiring({ hiringType: d.hiringType ?? "", months: "" });
    setJd(d.jdFileUrl ? { url: d.jdFileUrl, name: d.jdFileName || "file" } : null);
    setTpl(""); setMore(!!draft);
  }, [open, draft]);
  const send = async (asDraft = false) => {
    if (!f.designation.trim()) { notify.error("Choose the designation."); return; }
    if (!f.reason) { notify.error("Choose the reason."); return; }
    if (isHr && !f.department) { notify.error("Choose the department."); return; }
    setBusy(true);
    try {
      const r = await request<{ success: boolean; message?: string }>(`/requisitions`, { method: "POST", body: JSON.stringify({ headRemarks: remarks, draft: asDraft, draftId: draft?.id, ...f, vacancies: Number(f.vacancies) || 1, ...hiringPayload(hiring.hiringType, hiring.months), salaryMin: f.salaryMin || undefined, salaryMax: f.salaryMin || undefined, reasonDetail: undefined, jdFileUrl: jd?.url, jdFileName: jd?.name }) });
      if (r.success) { notify.success(asDraft ? "Draft saved." : "Requisition sent."); onDone(); onClose(); } else notify.error(r.message || "Could not save.");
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
          {released && <div className="space-y-1"><Label>Department head remarks</Label><textarea aria-label="Department head remarks" className={area} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>}
          <button type="button" className="text-caption font-semibold text-primary" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Hide extra details" : "Add more details (optional)"}</button>
          {more && <div className="space-y-3">
          <HiringTypeFields hiringType={hiring.hiringType} months={hiring.months} onChange={setHiring} />
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Qualification</Label><Combobox value={f.qualification} onChange={(v) => set("qualification", v)} options={QUALIFICATIONS} allowCreate placeholder="Select" searchPlaceholder="Search or type..." /></div>
            <div className="space-y-1"><Label>Experience</Label><Combobox value={f.experience} onChange={(v) => set("experience", v)} options={EXPERIENCE} placeholder="Select" searchPlaceholder="Search..." /></div>
          </div>
          <div className="grid grid-cols-2 items-end gap-2">
            <div className="space-y-1"><Label>Annual CTC (INR)</Label><Input inputMode="numeric" value={f.salaryMin} onChange={(e) => set("salaryMin", e.target.value.replace(/\D/g, ""))} placeholder="e.g. 360000" /></div>
            <div className="rounded-field bg-muted px-3 py-2 text-caption" aria-live="polite">
              <div className="text-muted-foreground">Monthly in hand</div>
              <div className="text-body font-semibold text-foreground">{net?.monthlyNet ? `INR ${net.monthlyNet.toLocaleString("en-IN")}` : "-"}</div>
              {net?.monthlyDeductions ? <div className="text-caption text-muted-foreground">after INR {net.monthlyDeductions.toLocaleString("en-IN")} of deductions</div> : null}
            </div>
          </div>
          <div className="space-y-1"><Label>Work mode</Label><Combobox value={f.workMode} onChange={(v) => set("workMode", v)} options={MODES} placeholder="On site, hybrid or off site" searchPlaceholder="Search..." /></div>
          <div className="space-y-1"><Label>About the role</Label>
            <Combobox value={tpl} onChange={pickTemplate} options={ROLE_TEMPLATES.map((t) => t.name)} placeholder="Start from a ready-made description" searchPlaceholder="Search..." />
            <textarea className={area} rows={2} value={f.roleSummary} onChange={(e) => set("roleSummary", e.target.value)} placeholder="Or write your own" />
          </div>
          <div className="space-y-1"><Label>Roles and responsibilities</Label><textarea className={area} rows={3} value={f.responsibilities} onChange={(e) => set("responsibilities", e.target.value)} placeholder="One duty per line" /></div>
          <div className="space-y-1"><Label>What we are looking for</Label><textarea className={area} rows={3} value={f.requirements} onChange={(e) => set("requirements", e.target.value)} /></div>
          <div className="space-y-1">
            <Label>Job description file (optional)</Label>
            {jd ? <div className="flex items-center gap-2 rounded-field border border-border bg-muted/40 px-3 py-2 text-caption"><Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" /><a href={jd.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-primary underline">{jd.name}</a><Button size="xs" variant="ghost" onClick={() => setJd(null)}>Remove</Button></div>
              : <label className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-field border-2 border-dashed border-border bg-muted/30 px-4 py-6 text-center ${jdBusy ? "opacity-60" : "hover:bg-muted/60"}`}>
                  <UploadCloud className="h-6 w-6 text-muted-foreground" />
                  <span className="text-label font-semibold text-foreground">{jdBusy ? "Uploading..." : "Tap to upload a file"}</span>
                  <span className="text-caption text-muted-foreground">PDF or Word, up to 10 MB</span>
                  <input type="file" accept=".pdf,.doc,.docx" disabled={jdBusy} onChange={(e) => { pickJd(e.target.files?.[0] ?? null); e.target.value = ""; }} className="sr-only" />
                </label>}
          </div>
          </div>}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => send()} disabled={busy}>{busy ? "Sending." : "Send"}</Button>
          {released && <Button variant="outline" className="col-span-2" onClick={() => send(true)} disabled={busy}>Save as draft</Button>}
        </div>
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
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [raise, setRaise] = useState(false);
  const [draft, setDraft] = useState<Req | null>(null);
  const [rejecting, setRejecting] = useState<Req | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading((v) => v); setError(null);
    try {
      const r = await request<{ success: boolean; who: string; data: Req[]; counts: Record<string, number>; message?: string }>(`/requisitions${filter ? `?status=${filter}` : ""}`);
      if (r.success) { setRows(r.data); setWho(r.who); setCounts(r.counts); } else setError(r.message || "Could not load.");
    } catch (e: any) { setError(e?.message || "You do not have access to manpower requisitions."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [filter]);
  useLiveRefresh(() => void load());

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
  const draftActions = (r: Req) => r.status === "DRAFT" && (
    <div className="flex gap-1.5">
      <Button size="xs" onClick={() => { setDraft(r); setRaise(true); }}>Continue</Button>
      <Button size="xs" variant="ghost" onClick={async () => { try { await request(`/requisitions/${r.id}`, { method: "DELETE" }); load(); } catch { notify.error("Could not delete."); } }}>Delete draft</Button>
    </div>
  );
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
                      <span className="truncate text-body font-semibold">{r.designation} × {r.vacancies}</span>
                      <Badge variant={STATUS[r.status]?.tone ?? "secondary"}>{STATUS[r.status]?.label ?? r.status}</Badge>
                    </span>
                    <span className="block truncate text-caption text-muted-foreground">{r.department} · {fmt(r.raisedAt)}</span>
                  </button>
                  {open && (
                    <div className="mt-3 space-y-2 text-body">
                      <div className="grid grid-cols-2 gap-2">
                        <div><div className="text-muted-foreground">Number</div>{r.reqNo}</div>
                        <div><div className="text-muted-foreground">Needed by</div>{r.requiredBy ? fmt(r.requiredBy) : "-"}</div>
                        <div><div className="text-muted-foreground">Reason</div>{REASONS.find((x) => x.value === r.reason)?.label ?? r.reason}</div>
                        <div><div className="text-muted-foreground">Salary</div>{r.salaryMin ? `${inr(r.salaryMin)}${r.salaryMax && r.salaryMax !== r.salaryMin ? ` to ${inr(r.salaryMax)}` : ""}` : "-"}</div>
                        <div><div className="text-muted-foreground">Raised by</div>{r.raisedByName}</div>
                        {r.decisionNote && <div><div className="text-muted-foreground">HR note</div>{r.decisionNote}</div>}
                        {r.headRemarks && <div><div className="text-muted-foreground">Department head remarks</div>{r.headRemarks}</div>}
                        {r.qualification && <div><div className="text-muted-foreground">Qualification</div>{r.qualification}</div>}
                        {r.experience && <div><div className="text-muted-foreground">Experience</div>{r.experience}</div>}
                      </div>
                      {r.jdFileUrl && <a href={r.jdFileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-field border border-border bg-muted/40 px-3 py-2 text-primary"><Paperclip className="h-4 w-4 shrink-0" /><span className="truncate underline">Job description: {r.jdFileName || "open the file"}</span></a>}
                      {draftActions(r)}
                      {r.status === "PENDING_HR" && mine(r) && sentActions(r)}
                      {r.status === "PENDING_HR" && who === "SENIOR" && (
                        <div className="flex gap-2">
                          <Button size="sm" disabled={busy === r.id} onClick={() => decide(r, "APPROVED")}>Approve</Button>
                          <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => setRejecting(r)}>Reject</Button>
                        </div>
                      )}
                      {r.status === "PENDING_HR" && who === "HEAD" && (
                        <div>
                          <Button size="sm" variant="outline" disabled={busy === r.id || sent >= 3 || !!wait} onClick={() => remind(r)}>Remind HR ({sent} of 3 sent)</Button>
                          {wait && sent < 3 && <p className="mt-1 text-caption text-muted-foreground">Next reminder from {wait}.</p>}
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
        <RaiseDialog open={raise} draft={draft} onClose={() => { setRaise(false); setDraft(null); }} onDone={load} isHr={who === "HR"} />
        <RejectDialog req={rejecting} onClose={() => setRejecting(null)} onDone={load} />
      </PageContainer>
    );
  }

  const q = search.trim().toLowerCase();
  const view = q ? rows.filter((x) => `${x.reqNo} ${x.department} ${x.designation} ${x.raisedByName}`.toLowerCase().includes(q)) : rows;
  const openVacancies = rows.filter((x) => x.status === "RECRUITMENT_IN_PROGRESS").reduce((t, x) => t + (x.vacancies || 0), 0);
  const decided = rows.filter((x) => x.decidedAt && x.raisedAt);
  const avgDecide = decided.length ? Math.round((decided.reduce((t, x) => t + (new Date(x.decidedAt!).getTime() - new Date(x.raisedAt).getTime()), 0) / decided.length / 86400000) * 10) / 10 : null;
  const byDept = [...rows.reduce((m, x) => m.set(x.department, (m.get(x.department) ?? 0) + 1), new Map<string, number>())].map(([name, n]) => ({ name, n })).sort((x, y) => y.n - x.n).slice(0, 8);

  return (
    <PageContainer title="Manpower Requisition">
      <div className="space-y-5">
        <InsightsSection id="requisitions">
          <div className="space-y-4">
            <Tiles items={[
              { label: "Waiting for a decision", value: counts.PENDING_HR ?? 0, tone: (counts.PENDING_HR ?? 0) ? "text-warn" : "text-foreground" },
              { label: "In recruitment", value: counts.RECRUITMENT_IN_PROGRESS ?? 0, hint: `${openVacancies} vacanc${openVacancies === 1 ? "y" : "ies"} open` },
              { label: "Rejected", value: counts.REJECTED ?? 0 },
              { label: "Closed", value: counts.CLOSED ?? 0, hint: avgDecide != null ? `Decided in ${avgDecide} days on average` : undefined },
            ]} />
            {byDept.length > 0 && (
              <div>
                <div className="mb-1 text-body font-semibold text-foreground">Requisitions by department</div>
                <Bars data={byDept} xKey="name" series={[{ key: "n", name: "Requisitions", tone: "indigo" }]} height={160} />
              </div>
            )}
          </div>
        </InsightsSection>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input aria-label="Search" placeholder="Search role, department or person" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
            </div>
            <Select value={filter || "ALL"} onValueChange={(v) => setFilter(v === "ALL" ? "" : v)}>
              <SelectTrigger className="w-44" aria-label="Status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="PENDING_HR">Waiting for a decision</SelectItem>
                <SelectItem value="RECRUITMENT_IN_PROGRESS">In recruitment</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {canRaise && <Button write size="sm" onClick={() => setRaise(true)}><Plus className="w-3.5 h-3.5" /> Raise requisition</Button>}
        </div>
        {error ? <p className="text-caption text-crit">{error}</p> : (
          <>
            <div className="rounded-card border border-border overflow-x-auto">
              <Table className="w-full text-caption">
                <TableHeader><TableRow className="text-left text-muted-foreground bg-muted/40"><TableHead className="px-3 py-2">No.</TableHead><TableHead className="px-3 py-2">Department</TableHead><TableHead className="px-3 py-2">Role</TableHead><TableHead className="px-3 py-2">Needed</TableHead><TableHead className="px-3 py-2">Salary range</TableHead><TableHead className="px-3 py-2">Raised by</TableHead><TableHead className="px-3 py-2">Status</TableHead>{(who === "HR" || who === "SENIOR" || rows.some((r) => r.status === "PENDING_HR" && mine(r))) && <TableHead className="px-3 py-2">Action</TableHead>}</TableRow></TableHeader>
                <TableBody>
                  {view.length === 0 ? <TableRow><TableCell colSpan={8} className="px-3 py-10 text-center text-muted-foreground">{loading ? "Loading." : "No requisitions."}</TableCell></TableRow> : view.map((r) => (
                    <TableRow key={r.id} className="border-t border-border align-top">
                      <TableCell className="px-3 py-2 font-mono text-muted-foreground whitespace-nowrap">{r.reqNo}</TableCell>
                      <TableCell className="px-3 py-2">{r.department}</TableCell>
                      <TableCell className="px-3 py-2"><div className="text-label text-foreground">{r.designation}</div><div className="text-muted-foreground">{REASONS.find((x) => x.value === r.reason)?.label}{r.hiringType ? ` · ${hiringLabel(r.hiringType)}` : ""}</div>{r.reasonDetail && <div className="text-muted-foreground">{r.reasonDetail}</div>}{r.jdFileUrl && <a href={r.jdFileUrl} target="_blank" rel="noreferrer" className="text-primary underline">Job description: {r.jdFileName || "file"}</a>}</TableCell>
                      <TableCell className="px-3 py-2 whitespace-nowrap">{r.vacancies} vacanc{r.vacancies === 1 ? "y" : "ies"}{r.requiredBy ? <div className="text-muted-foreground">by {fmt(r.requiredBy)}</div> : null}</TableCell>
                      <TableCell className="px-3 py-2 whitespace-nowrap">{r.salaryMin ? `${inr(r.salaryMin)}${r.salaryMax && r.salaryMax !== r.salaryMin ? ` to ${inr(r.salaryMax)}` : ""}` : "-"}</TableCell>
                      <TableCell className="px-3 py-2">{r.raisedByName}<div className="text-muted-foreground">{fmt(r.raisedAt)}</div></TableCell>
                      <TableCell className="px-3 py-2"><Badge variant={STATUS[r.status]?.tone ?? "secondary"}>{STATUS[r.status]?.label ?? r.status}</Badge>{r.decisionNote && <div className="text-muted-foreground mt-1">{r.decidedByName}: {r.decisionNote}</div>}{r.headRemarks && <div className="text-muted-foreground mt-1">Head: {r.headRemarks}</div>}{r.status === "DRAFT" && <div className="mt-1">{draftActions(r)}</div>}</TableCell>
                      {who !== "HR" && who !== "SENIOR" && rows.some((x) => x.status === "PENDING_HR" && mine(x)) && (
                        <TableCell className="px-3 py-2">{r.status === "PENDING_HR" && mine(r) && sentActions(r)}</TableCell>
                      )}
                      {who === "HR" && (
                        <TableCell className="px-3 py-2">
                          {r.status === "PENDING_HR" && mine(r) && sentActions(r)}
                          {r.status === "PENDING_HR" ? (
                            <div className="flex gap-1.5"><Button size="xs" disabled={busy === r.id} onClick={() => decide(r, "APPROVED")}><Check className="w-3 h-3" /> Approve</Button><Button size="xs" variant="ghost" disabled={busy === r.id} onClick={() => setRejecting(r)}><X className="w-3 h-3" /> Reject</Button></div>
                          ) : r.status === "RECRUITMENT_IN_PROGRESS" ? <Button write size="xs" variant="outline" disabled={busy === r.id} onClick={() => close(r)}>Close</Button> : null}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
      <RaiseDialog open={raise} draft={draft} onClose={() => { setRaise(false); setDraft(null); }} onDone={load} isHr={who === "HR"} />
      <RejectDialog req={rejecting} onClose={() => setRejecting(null)} onDone={load} />
    </PageContainer>
  );
}
