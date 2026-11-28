import { useEffect, useState } from "react";
import { Plus, Paperclip, FileText, UserPlus, ChevronDown, ChevronRight, Briefcase } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { uploadFile } from "../../utils/supabaseStorage";
import { hodHiringApi, HodRole, HodCandidate } from "../../services/recruitmentApi";
import HiringTypeFields, { hiringLabel, hiringPayload } from "./HiringTypeFields";
import RoleBriefFields, { BriefForm, emptyBrief, briefPayload } from "./RoleBriefFields";

const SOURCES = ["Referral", "Job Portal", "Consultant", "Walk-in", "Social media", "Other"];
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");
const titleCase = (s: string) => s.replace(/\s+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const ROUND_TONE: Record<string, "success" | "warning" | "secondary" | "critical" | "outline"> = {
  Locked: "outline", Pending: "secondary", Scheduled: "warning", Completed: "warning", Cleared: "success", Rejected: "critical", Cancelled: "outline",
};

/** One line of interview progress: three rounds with their state. */
function Progress({ c }: { c: HodCandidate }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {c.rounds.map((r) => (
        <Badge key={r.roundNumber} variant={ROUND_TONE[r.status] ?? "outline"} title={r.interviewerName ? `Interviewer: ${r.interviewerName}` : undefined}>
          {r.kind || `Round ${r.roundNumber}`}: {r.status}{r.scheduledAt ? ` (${fmtDate(r.scheduledAt)})` : ""}
        </Badge>
      ))}
      {c.applicationDecision && <Badge variant={c.applicationDecision === "Approved" ? "success" : "critical"}>Application {c.applicationDecision.toLowerCase()}</Badge>}
    </div>
  );
}

function OpenRoleDialog({ open, onOpenChange, titles, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; titles: string[]; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [headcount, setHeadcount] = useState("1");
  const [notes, setNotes] = useState("");
  const [hiring, setHiring] = useState({ hiringType: "", months: "" });
  const [brief, setBrief] = useState<BriefForm>(emptyBrief);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!title.trim()) { notify.error("Choose or type the role."); return; }
    if (!hiring.hiringType) { notify.error("Choose the kind of hiring."); return; }
    if (file && file.size > 15 * 1024 * 1024) { notify.error("The file must be under 15 MB."); return; }
    setBusy(true);
    try {
      let jd: { jdFileUrl?: string; jdFileName?: string } = {};
      if (file) { const { downloadURL } = await uploadFile(file, "recruitment-jd"); jd = { jdFileUrl: downloadURL, jdFileName: file.name }; }
      const res = await hodHiringApi.createRole({ title: titleCase(title), headcount: Math.max(1, parseInt(headcount) || 1), notes: notes.trim() || undefined, ...hiringPayload(hiring.hiringType, hiring.months), ...briefPayload(brief), ...jd });
      if (!res.success) { notify.error(res.error || "Could not open the role."); return; }
      notify.success("Role opened.");
      setTitle(""); setHeadcount("1"); setNotes(""); setHiring({ hiringType: "", months: "" }); setBrief(emptyBrief); setFile(null);
      onOpenChange(false); onDone();
    } catch { notify.error("Could not open the role. Try again."); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Open a role</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Role</Label>
            <Combobox value={title} onChange={(v) => setTitle(titleCase(v))} allowCreate options={titles} placeholder="Select or type a role" searchPlaceholder="Search or type a role..." />
          </div>
          <HiringTypeFields hiringType={hiring.hiringType} months={hiring.months} onChange={setHiring} />
          <RoleBriefFields value={brief} onChange={setBrief} />
          <div className="space-y-1">
            <Label>Number of people needed</Label>
            <Input type="number" min={1} value={headcount} onChange={(e) => setHeadcount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Notes (optional)</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything HR should know" />
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-field border border-dashed border-border px-3 py-3 text-caption text-muted-foreground hover:border-primary hover:text-foreground">
            <Paperclip className="w-4 h-4" />
            {file ? file.name : "Attach the job description (PDF or Word)"}
            <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
          </label>
          <p className="text-caption text-muted-foreground">The role opens straight away. You can add or replace the job description later.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Opening." : "Open role"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddCandidateDialog({ role, onClose, onDone }: { role: HodRole | null; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("");
  const [ctc, setCtc] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!role) return;
    setBusy(true);
    try {
      const res = await hodHiringApi.addCandidate(role.id, { name: name.trim(), email: email.trim(), phone: phone.trim() || undefined, source: source || undefined, expectedCtc: ctc.trim() || undefined });
      if (!res.success) { notify.error(res.error || "Could not add the candidate."); return; }
      notify.success("Candidate added. HR has been told.");
      setName(""); setEmail(""); setPhone(""); setSource(""); setCtc("");
      onClose(); onDone();
    } catch { notify.error("Could not add the candidate. Try again."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={!!role} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Add a candidate for {role?.title}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Full name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1"><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Source</Label><Combobox value={source} onChange={setSource} options={SOURCES} placeholder="Where from" searchPlaceholder="Search..." /></div>
            <div className="space-y-1"><Label>Expected CTC (optional)</Label><Input value={ctc} onChange={(e) => setCtc(e.target.value)} placeholder="e.g. 4,80,000" /></div>
          </div>
          <p className="text-caption text-muted-foreground">HR then sends the application form and schedules the interviews. You can follow every step here.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !name.trim() || !email.trim()}>{busy ? "Adding." : "Add candidate"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoleCard({ role, onChanged, onAdd }: { role: HodRole; onChanged: () => void; onAdd: (r: HodRole) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File | null) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { notify.error("The file must be under 15 MB."); return; }
    setBusy(true);
    try {
      const { downloadURL } = await uploadFile(file, "recruitment-jd");
      const res = await hodHiringApi.setJd(role.id, { fileUrl: downloadURL, fileName: file.name });
      if (res.success) { notify.success("Job description saved."); onChanged(); } else notify.error(res.error || "Could not save the file.");
    } catch { notify.error("The file could not be uploaded."); }
    finally { setBusy(false); }
  };
  const kind = hiringLabel(role.hiringType);
  const detail = (role.hiringType === "INTERN" || role.hiringType === "APPRENTICE") && role.contractMonths ? `${role.contractMonths}-month ${role.hiringType === "APPRENTICE" ? "apprenticeship" : "contract"}` : role.hiringType === "JUNIOR" && role.probationMonths ? `${role.probationMonths}-month probation` : "";
  return (
    <div className="rounded-card border border-border bg-card">
      <button className="w-full flex items-center justify-between gap-3 p-4 text-left" onClick={() => setOpen((v) => !v)}>
        <div className="flex items-center gap-2 min-w-0">
          {open ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
          <Briefcase className="w-4 h-4 text-muted-foreground shrink-0" />
          <div className="min-w-0">
            <div className="text-label text-foreground truncate">{role.title}</div>
            <div className="text-caption text-muted-foreground">{[kind, detail, `${role.headcount} needed`, `${role.candidates.length} candidate${role.candidates.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
        <Badge variant={role.status === "Open" ? "success" : role.status === "JD Pending" ? "warning" : "secondary"}>{role.status}</Badge>
      </button>
      {open && (
        <div className="border-t border-border p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            {role.jdFileUrl ? (
              <a href={role.jdFileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-caption text-primary hover:underline">
                <FileText className="w-3.5 h-3.5" /> {role.jdFileName || "Job description"}{role.jdSubmittedAt ? ` · ${fmtDate(role.jdSubmittedAt)}` : ""}
              </a>
            ) : <span className="text-caption text-warn">No job description yet</span>}
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-caption text-muted-foreground hover:text-foreground">
              <Paperclip className="w-3.5 h-3.5" /> {busy ? "Uploading." : role.jdFileUrl ? "Replace" : "Add job description"}
              <input type="file" accept=".pdf,.doc,.docx" className="hidden" disabled={busy} onChange={(e) => { upload(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            </label>
            <Button write size="xs" variant="secondary" className="ml-auto" onClick={() => onAdd(role)}><UserPlus className="w-3.5 h-3.5" /> Add candidate</Button>
          </div>
          {role.candidates.length === 0 ? (
            <p className="text-caption text-muted-foreground">No candidates yet.</p>
          ) : (
            <div className="space-y-2">
              {role.candidates.map((c) => (
                <div key={c.id} className="rounded-field border border-border p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-label text-foreground">{c.name}</div>
                      <div className="text-caption text-muted-foreground">{c.email}{c.phone ? ` · ${c.phone}` : ""}{c.source ? ` · ${c.source}` : ""}</div>
                    </div>
                    <Badge variant={c.stage === "Hired" ? "success" : c.stage === "Rejected" || c.stage === "Withdrawn" ? "critical" : "secondary"}>{c.stage}</Badge>
                  </div>
                  <Progress c={c} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Shown to department heads on the Recruitment Requests page. Renders nothing for anyone else. */
export default function HodHiringSection() {
  const [data, setData] = useState<{ department: string | null; roles: HodRole[]; titles: string[] } | null>(null);
  const [isHead, setIsHead] = useState(false);
  const [openRole, setOpenRole] = useState(false);
  const [addFor, setAddFor] = useState<HodRole | null>(null);

  const load = () =>
    hodHiringApi.overview()
      .then((r) => { if (r.success && r.isHead) { setIsHead(true); setData({ department: r.department, roles: r.roles, titles: r.titles }); } })
      .catch(() => {});
  useEffect(() => { load(); }, []);

  if (!isHead || !data) return null;
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-section text-foreground">Hiring for {data.department}</h2>
          <p className="text-caption text-muted-foreground">Open a role, add its job description, add candidates and follow their interviews. You see your own department only.</p>
        </div>
        <Button write size="sm" onClick={() => setOpenRole(true)}><Plus className="w-3.5 h-3.5" /> Open a role</Button>
      </div>
      {data.roles.length === 0 ? (
        <div className="rounded-card border border-dashed border-border p-8 text-center text-caption text-muted-foreground">No roles open for your department yet.</div>
      ) : (
        <div className="space-y-2">{data.roles.map((r) => <RoleCard key={r.id} role={r} onChanged={load} onAdd={setAddFor} />)}</div>
      )}
      <OpenRoleDialog open={openRole} onOpenChange={setOpenRole} titles={data.titles} onDone={load} />
      <AddCandidateDialog role={addFor} onClose={() => setAddFor(null)} onDone={load} />
    </section>
  );
}
