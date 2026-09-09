import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import SubmissionDetailDrawer from "../recruitment/SubmissionDetailDrawer";
import ReminderButton from "../reminders/ReminderButton";
import { hiringApi } from "../../services/hiringApi";
import { RefreshCw, Plus, Send, Mail, ArrowRight, Lock, Check, X, CalendarClock, ArrowLeft, Briefcase } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { OfferLettersPanel } from "./OfferLettersHrms";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import { DEPARTMENT_NAMES } from "../../config/departments";
import {
  recruitmentApi,
  RecruitmentCandidate,
  RecruitmentRole,
  RoleStatus,
  RecruitmentStats,
  CandidateStage,
  FormSubmissionLogRow,
} from "../../services/recruitmentApi";

const ROLE_STATUSES: RoleStatus[] = ["Open", "On Hold", "Filled", "Closed"];
const ROLE_STATUS_VARIANT: Record<RoleStatus, "success" | "warning" | "secondary" | "outline"> = {
  Open: "success", "On Hold": "warning", Filled: "secondary", Closed: "outline",
};

const STAGES: CandidateStage[] = [
  "Applied", "Screening", "Interviewing", "Offer", "Onboarding", "Hired", "Rejected", "Withdrawn",
];
const STAGE_VARIANT: Record<string, "default" | "secondary" | "success" | "warning" | "critical" | "outline"> = {
  Applied: "secondary", Screening: "secondary", Interviewing: "warning",
  Offer: "default", Onboarding: "default", Hired: "success",
  Rejected: "critical", Withdrawn: "outline",
};
const SOURCES = ["Referral", "Job Portal", "Consultant", "Walk-in", "LinkedIn", "Other"];
const MODES = ["In-person", "Video", "Phone"];
const COMMON_POSITIONS = [
  "Structural Engineer", "Design Engineer", "Architect", "Mechanical Engineer",
  "Electrical Engineer", "PHE/FF Engineer", "Project Manager", "BIM Modeller",
  "Draughtsman", "Site Engineer", "QA/QC Engineer", "HR Executive", "Accountant",
];
const TOTAL_ROUNDS = 3;

const roundBadge = (status: string) => {
  switch (status) {
    case "Cleared": return { variant: "success" as const, label: "Cleared" };
    case "Rejected": return { variant: "critical" as const, label: "Rejected" };
    case "Scheduled": return { variant: "warning" as const, label: "Scheduled" };
    case "Completed": return { variant: "secondary" as const, label: "Done, pending" };
    case "Pending": return { variant: "outline" as const, label: "To schedule" };
    default: return { variant: "outline" as const, label: "Locked" };
  }
};

const dt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";

type TrackerView = "roles" | "forms" | "applications" | "feedback" | "offers";
const TRACKER_TABS: { id: TrackerView; label: string }[] = [
  { id: "roles", label: "Roles" },
  { id: "forms", label: "Forms log" },
  { id: "applications", label: "Applications" },
  { id: "feedback", label: "Feedback" },
  { id: "offers", label: "Offer Letters" },
];

export default function RecruitmentTracker() {
  const { pathname } = useLocation();
  const initialView: TrackerView =
    pathname.endsWith("/applications") ? "applications"
    : pathname.endsWith("/feedback") ? "feedback"
    : pathname.endsWith("/offer-letters") ? "offers"
    : "roles";
  const [params, setParams] = useSearchParams();
  const selectedRoleId = params.get("role");
  const setSelectedRoleId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("role", id); else next.delete("role");
    next.delete("c");
    setParams(next);
    setSelectedId(null);
  };

  const [roles, setRoles] = useState<RecruitmentRole[]>([]);
  const [candidates, setCandidates] = useState<RecruitmentCandidate[]>([]);
  const [stats, setStats] = useState<RecruitmentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<TrackerView>(initialView);

  const [addOpen, setAddOpen] = useState(false);
  const [newRoleOpen, setNewRoleOpen] = useState(false);

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? null;

  const fetchAll = (silent: boolean) => {
    if (silent) setRefreshing(true); else setLoading(true);
    return Promise.all([
      recruitmentApi.listRoles(),
      selectedRoleId ? recruitmentApi.listCandidates({ stage: stageFilter, search, roleId: selectedRoleId }) : Promise.resolve(null),
      recruitmentApi.stats(),
    ])
      .then(([rl, list, st]) => {
        if (rl?.success) setRoles(rl.roles);
        if (list?.success) setCandidates(list.candidates); else if (!selectedRoleId) setCandidates([]);
        if (st?.success) setStats(st.stats);
        setError(null);
      })
      .catch(() => setError("Could not load the recruitment pipeline."))
      .finally(() => { setLoading(false); setRefreshing(false); });
  };

  useEffect(() => {
    let alive = true;
    Promise.all([
      recruitmentApi.listRoles(),
      selectedRoleId ? recruitmentApi.listCandidates({ stage: stageFilter, search, roleId: selectedRoleId }) : Promise.resolve(null),
      recruitmentApi.stats(),
    ])
      .then(([rl, list, st]) => {
        if (!alive) return;
        if (rl?.success) setRoles(rl.roles);
        if (list?.success) setCandidates(list.candidates); else if (!selectedRoleId) setCandidates([]);
        if (st?.success) setStats(st.stats);
        setError(null);
      })
      .catch(() => { if (alive) setError("Could not load the recruitment pipeline."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [stageFilter, search, selectedRoleId]);

  /** Replace one candidate in place, no full refetch. */
  const patchLocal = (c: RecruitmentCandidate) => {
    setCandidates((prev) => {
      const i = prev.findIndex((x) => x.id === c.id);
      if (i === -1) return [c, ...prev];
      const next = [...prev];
      next[i] = c;
      return next;
    });
  };

  const selected = candidates.find((c) => c.id === selectedId) ?? null;

  const stat = (label: string, value: number) => (
    <div className="rounded-field border border-border bg-card px-3 py-2">
      <div className="text-metric text-foreground tabular leading-none">{value}</div>
      <div className="text-caption text-muted-foreground mt-0.5">{label}</div>
    </div>
  );

  return (
    <PageContainer title="Recruitment Tracker">
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {stat("Open roles", roles.filter((r) => r.status === "Open").length)}
            {stat("Candidates in play", roles.reduce((n, r) => n + r.activeCount, 0))}
            {stat("Interviews scheduled", stats?.interviewsScheduled ?? 0)}
            {stat("Applications in", stats?.applicationsSubmitted ?? 0)}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => fetchAll(true)} disabled={loading || refreshing}>
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </Button>
            {view === "roles" && !selectedRoleId && (
              <Button size="sm" onClick={() => setNewRoleOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> New role
              </Button>
            )}
            {view === "roles" && selectedRoleId && (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> Add candidate
              </Button>
            )}
          </div>
        </div>

        {view === "roles" && selectedRole && (
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setSelectedRoleId(null)} className="inline-flex items-center gap-1 text-caption text-muted-foreground hover:text-foreground">
              <ArrowLeft className="w-3.5 h-3.5" /> All roles
            </button>
            <span className="text-muted-foreground/50">/</span>
            <span className="text-section text-foreground">{selectedRole.title}</span>
            {selectedRole.department && <span className="text-caption text-muted-foreground">{selectedRole.department}</span>}
            <Badge variant={ROLE_STATUS_VARIANT[selectedRole.status]}>{selectedRole.status}</Badge>
            <span className="text-caption text-muted-foreground">
              {selectedRole.hiredCount}/{selectedRole.headcount} filled
            </span>
            <RoleStatusPicker role={selectedRole} onChanged={() => fetchAll(true)} />
          </div>
        )}

        {view === "roles" && selectedRoleId && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={stageFilter} onValueChange={setStageFilter}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All stages</SelectItem>
              {STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email"
            className="w-72"
          />
        </div>
        )}

        {error && (
          <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
        )}

        {/* View tabs - sit directly above the roles list / logs. */}
        {!(view === "roles" && selectedRoleId) && (
          <div className="flex w-fit rounded-field border border-border bg-muted/40 p-0.5 text-caption">
            {TRACKER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setView(t.id); setSelectedRoleId(null); }}
                className={`px-3 py-1 rounded-[calc(var(--radius-field)-2px)] transition-colors ${
                  view === t.id ? "bg-card text-foreground shadow-flat font-medium" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {view === "forms" ? <FormsLog initialType="All" />
        : view === "applications" ? <FormsLog initialType="interview_application" lockType />
        : view === "feedback" ? <FormsLog initialType="interview_feedback" lockType />
        : view === "offers" ? <OfferLettersPanel />
        : !selectedRoleId ? (
          <RolesTable roles={roles} loading={loading} onOpen={(id) => setSelectedRoleId(id)} onNew={() => setNewRoleOpen(true)} />
        ) : (
        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr>
                  <th className="text-left px-3 py-2">Candidate</th>
                  <th className="text-left px-3 py-2">Department</th>
                  <th className="text-left px-3 py-2">Stage</th>
                  <th className="text-left px-3 py-2">Rounds</th>
                  <th className="text-left px-3 py-2">Updated</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">Loading candidates.</td></tr>
                ) : candidates.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">
                    No candidates on this role yet. Add one, or send an interview application form.
                  </td></tr>
                ) : (
                  candidates.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedId(c.id === selectedId ? null : c.id)}
                      className={`border-t border-border cursor-pointer transition-colors ${
                        c.id === selectedId ? "bg-primary/5" : "hover:bg-muted/40"
                      }`}
                    >
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="text-label text-foreground">{c.name}</span>
                          <Badge variant="outline">{c.positionTitle}</Badge>
                        </div>
                        <div className="text-caption text-muted-foreground">{c.email}</div>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{c.department || "-"}</td>
                      <td className="px-3 py-2"><Badge variant={STAGE_VARIANT[c.stage] ?? "secondary"}>{c.stage}</Badge></td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          {c.rounds.map((r) => {
                            const b = roundBadge(r.status);
                            return (
                              <span
                                key={r.id}
                                title={`Round ${r.roundNumber} (${r.kind}): ${b.label}`}
                                className={`w-6 h-6 rounded-field grid place-items-center text-overline ${
                                  b.variant === "success" ? "bg-good-soft text-good"
                                    : b.variant === "critical" ? "bg-crit-soft text-crit"
                                    : b.variant === "warning" ? "bg-warn-soft text-warn"
                                    : "bg-muted text-muted-foreground"
                                }`}
                              >
                                {r.status === "Locked" ? <Lock className="w-3 h-3" /> : r.roundNumber}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground tabular">
                        {new Date(c.updatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {view === "roles" && selected && (
          <CandidateDetail
            key={selected.id}
            candidate={selected}
            onPatch={patchLocal}
            onRefreshStats={() => recruitmentApi.stats().then((s) => s?.success && setStats(s.stats))}
          />
        )}
      </div>

      <AddCandidateDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        role={selectedRole}
        onCreated={(c) => { patchLocal(c); setSelectedId(c.id); fetchAll(true); }}
      />
      <NewRoleDialog
        open={newRoleOpen}
        onOpenChange={setNewRoleOpen}
        onCreated={(r) => { setNewRoleOpen(false); setRoles((prev) => [{ ...r, candidateCount: 0, activeCount: 0, hiredCount: 0, byStage: {} }, ...prev]); setSelectedRoleId(r.id); }}
      />
    </PageContainer>
  );
}

/* ── roles table ──────────────────────────────────────────────────────────── */

function RolesTable({
  roles, loading, onOpen, onNew,
}: { roles: RecruitmentRole[]; loading: boolean; onOpen: (id: string) => void; onNew: () => void }) {
  return (
    <div className="bg-card border border-border rounded-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-caption">
          <thead>
            <tr>
              <th className="text-left px-3 py-2">Role</th>
              <th className="text-left px-3 py-2">Department</th>
              <th className="text-left px-3 py-2">Headcount</th>
              <th className="text-left px-3 py-2">Candidates</th>
              <th className="text-left px-3 py-2">Status</th>
              <th className="text-left px-3 py-2">Updated</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">Loading roles.</td></tr>
            ) : roles.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">
                No roles yet. <button onClick={onNew} className="text-primary hover:underline">Open your first role</button>.
              </td></tr>
            ) : (
              roles.map((r) => (
                <tr key={r.id} onClick={() => onOpen(r.id)} className="border-t border-border cursor-pointer hover:bg-muted/40 transition-colors">
                  <td className="px-3 py-2">
                    <div className="inline-flex items-center gap-1.5 text-label text-foreground">
                      <Briefcase className="w-3.5 h-3.5 text-muted-foreground" /> {r.title}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{r.department || "-"}</td>
                  <td className="px-3 py-2 text-muted-foreground tabular">{r.hiredCount}/{r.headcount}</td>
                  <td className="px-3 py-2 text-muted-foreground tabular">
                    {r.activeCount} active{r.candidateCount !== r.activeCount ? ` · ${r.candidateCount} total` : ""}
                  </td>
                  <td className="px-3 py-2"><Badge variant={ROLE_STATUS_VARIANT[r.status]}>{r.status}</Badge></td>
                  <td className="px-3 py-2 text-muted-foreground tabular">{new Date(r.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RoleStatusPicker({ role, onChanged }: { role: RecruitmentRole; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Select
      value={role.status}
      onValueChange={async (v) => {
        setBusy(true);
        try { await recruitmentApi.updateRole(role.id, { status: v as RoleStatus }); onChanged(); }
        catch { notify.error("Could not update the role."); }
        finally { setBusy(false); }
      }}
    >
      <SelectTrigger className="h-7 w-32 text-caption" disabled={busy}><SelectValue /></SelectTrigger>
      <SelectContent>{ROLE_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function NewRoleDialog({
  open, onOpenChange, onCreated,
}: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (r: RecruitmentRole) => void }) {
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [headcount, setHeadcount] = useState("1");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!title.trim()) { notify.error("Role title is required."); return; }
    setBusy(true);
    try {
      const res = await recruitmentApi.createRole({
        title: title.trim(),
        department: department.trim() || undefined,
        headcount: Math.max(1, parseInt(headcount) || 1),
        notes: notes.trim() || undefined,
      });
      if (!res.success) { notify.error("Could not open the role."); return; }
      onCreated(res.role);
      setTitle(""); setDepartment(""); setHeadcount("1"); setNotes("");
      notify.success("Role opened.");
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Open a role</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Role title</Label>
            <Combobox value={title} onChange={setTitle} allowCreate options={COMMON_POSITIONS}
              placeholder="Select or type a role" searchPlaceholder="Search or type a role..." />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label>Department</Label>
              <Combobox value={department} onChange={setDepartment} allowCreate options={DEPARTMENT_NAMES}
                placeholder="Select or type" searchPlaceholder="Search or type..." />
            </div>
            <div className="space-y-1">
              <Label>Headcount</Label>
              <Input type="number" min={1} value={headcount} onChange={(e) => setHeadcount(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Notes (optional)</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Context for this opening" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Opening." : "Open role"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── forms log ────────────────────────────────────────────────────────────── */

function FormsLog({ initialType = "All", lockType = false }: { initialType?: string; lockType?: boolean }) {
  const [rows, setRows] = useState<FormSubmissionLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState(initialType);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    recruitmentApi.listSubmissions()
      .then((r) => { if (alive && r.success) setRows(r.submissions); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const shown = typeFilter === "All" ? rows : rows.filter((r) => r.formType === typeFilter);
  const label = (t: string) => (t === "interview_application" ? "Application" : "Feedback");
  const statusVariant = (s: string) =>
    s === "Submitted" ? "success" : s === "Opened" ? "warning" : s === "Expired" ? "critical" : "secondary";

  return (
    <div className="space-y-3">
      {!lockType && (
        <div className="flex items-center gap-2">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All forms</SelectItem>
              <SelectItem value="interview_application">Application forms</SelectItem>
              <SelectItem value="interview_feedback">Feedback forms</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="bg-card border border-border rounded-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-caption">
            <thead>
              <tr className="bg-muted/60 text-overline text-muted-foreground">
                <th className="text-left font-medium px-3 py-2">Form</th>
                <th className="text-left font-medium px-3 py-2">Candidate</th>
                <th className="text-left font-medium px-3 py-2">Sent to</th>
                <th className="text-left font-medium px-3 py-2">Status</th>
                <th className="text-left font-medium px-3 py-2">Sent</th>
                <th className="text-left font-medium px-3 py-2">Submitted</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Loading.</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">No forms sent yet.</td></tr>
              ) : (
                shown.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setOpenId(r.id)}
                    className="border-t border-border cursor-pointer hover:bg-muted/40 transition-colors"
                  >
                    <td className="px-3 py-2">
                      {label(r.formType)}{r.roundNumber ? ` · Round ${r.roundNumber}` : ""}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-foreground">{r.candidateName}</span>
                        <Badge variant="outline">{r.positionTitle}</Badge>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{r.recipientName || r.recipientEmail}</td>
                    <td className="px-3 py-2"><Badge variant={statusVariant(r.status)}>{r.status}</Badge></td>
                    <td className="px-3 py-2 text-muted-foreground tabular">{new Date(r.sentAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-muted-foreground tabular">
                      {r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : "-"}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground"><ArrowRight className="w-3.5 h-3.5" /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <SubmissionDetailDrawer submissionId={openId} open={!!openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/* ── candidate detail + rounds ─────────────────────────────────────────────── */

function CandidateDetail({
  candidate, onPatch, onRefreshStats,
}: {
  candidate: RecruitmentCandidate;
  onPatch: (c: RecruitmentCandidate) => void;
  onRefreshStats: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const allCleared = candidate.rounds.length === TOTAL_ROUNDS && candidate.rounds.every((r) => r.status === "Cleared");
  const appSub = candidate.submissions.find((s) => s.formType === "interview_application");

  const run = async (fn: () => Promise<{ success: boolean; candidate?: RecruitmentCandidate; error?: string }>, ok: string) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res.success) {
        if (res.candidate) onPatch(res.candidate);
        onRefreshStats();
        notify.success(ok);
      } else {
        notify.error(res.error || "That action was rejected.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const sendApplication = () =>
    run(async () => {
      const r = await recruitmentApi.sendApplicationForm({ candidateId: candidate.id });
      const c = await recruitmentApi.getCandidate(candidate.id);
      return { success: r.success && c.success, candidate: c.candidate, error: r.error };
    }, "Interview application form sent.");

  return (
    <div className="bg-card border border-border rounded-card p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-section text-foreground">{candidate.name}</span>
            <Badge variant="outline">{candidate.positionTitle}</Badge>
          </div>
          <div className="text-caption text-muted-foreground">
            {candidate.department ? `${candidate.department} · ` : ""}{candidate.email}
            {candidate.phone ? ` · ${candidate.phone}` : ""}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ReminderButton entityType="RecruitmentCandidate" entityId={candidate.id} title={`${candidate.name} - ${candidate.positionTitle}`} />
          <Button size="xs" variant="secondary" onClick={sendApplication} disabled={busy}>
            <Send className="w-3.5 h-3.5" />
            {appSub ? "Resend application form" : "Send application form"}
          </Button>
          {appSub && (
            <Badge variant={appSub.status === "Submitted" ? "success" : "secondary"}>
              Application {appSub.status.toLowerCase()}
            </Badge>
          )}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {candidate.rounds.map((r) => (
          <RoundCard
            key={r.id}
            candidateId={candidate.id}
            round={r}
            disabled={busy}
            onPatch={onPatch}
            onRefreshStats={onRefreshStats}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {allCleared && candidate.stage !== "Onboarding" && candidate.stage !== "Hired" && (
          <>
            <span className="text-caption text-good font-medium inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> All three rounds cleared
            </span>
            <Button size="xs" variant="secondary" onClick={() => setOfferOpen(true)}>
              <Mail className="w-3.5 h-3.5" /> Send offer letter
            </Button>
          </>
        )}
        {(candidate.stage === "Offer" || candidate.stage === "Onboarding") && (
          <Button
            size="xs"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const r = await recruitmentApi.startOnboarding(candidate.id);
                if (r.success) {
                  navigator.clipboard?.writeText(r.candidatePortalUrl).catch(() => {});
                  notify.info("Candidate portal link copied to clipboard.");
                }
                return r;
              }, "Onboarding started, portal link ready.")
            }
          >
            <ArrowRight className="w-3.5 h-3.5" /> Start onboarding
          </Button>
        )}
        {candidate.onboardingCandidateId && (
          <Badge variant="secondary">In onboarding</Badge>
        )}
      </div>

      {offerOpen && (
        <SendOfferDialog
          candidate={candidate}
          onClose={() => setOfferOpen(false)}
          onSent={() => { setOfferOpen(false); onRefreshStats(); recruitmentApi.getCandidate(candidate.id).then((c) => c.success && onPatch(c.candidate)); }}
        />
      )}
    </div>
  );
}

/* ── send offer ───────────────────────────────────────────────────────────── */
function SendOfferDialog({
  candidate, onClose, onSent,
}: {
  candidate: RecruitmentCandidate;
  onClose: () => void;
  onSent: () => void;
}) {
  const [ctc, setCtc] = useState(String(candidate.offeredCtc ?? candidate.expectedCtc ?? "").replace(/[^\d.]/g, ""));
  const [joining, setJoining] = useState<string | null>(null);
  const [designation, setDesignation] = useState(candidate.positionTitle);
  const [step, setStep] = useState<"form" | "preview">("form");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const r = await hiringApi.sendOffer(candidate.id, {
        annualCtc: ctc, joiningDate: joining ?? "", designation, department: candidate.department ?? undefined,
      });
      if (r.success) {
        notify.success(r.emailed ? "Offer letter sent to the candidate." : "Offer created; email could not be sent.");
        onSent();
      } else {
        notify.error(r.message || "Could not send the offer.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{step === "form" ? "Offer letter" : "Preview"}</DialogTitle></DialogHeader>
        {step === "form" ? (
          <div className="space-y-3">
            <div className="space-y-1"><Label className="text-caption">Designation</Label>
              <Input value={designation} onChange={(e) => setDesignation(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-caption">Annual CTC (INR)</Label>
              <Input value={ctc} onChange={(e) => setCtc(e.target.value)} inputMode="numeric" placeholder="e.g. 1200000" /></div>
            <div className="space-y-1"><Label className="text-caption">Date of joining</Label>
              <DatePicker value={joining} onChange={setJoining} className="w-full" /></div>
          </div>
        ) : (
          <div className="rounded-field border border-border bg-muted/40 p-4 space-y-1.5 text-caption">
            <p className="text-label text-foreground">[Company Name] - Offer of Employment</p>
            <p>Dear {candidate.name},</p>
            <p>We are pleased to offer you the position of <b>{designation}</b>{candidate.department ? ` in ${candidate.department}` : ""} at an annual CTC of <b>INR {ctc || "-"}</b>, with a start date of <b>{joining || "-"}</b>.</p>
            <p className="text-muted-foreground">The candidate receives this by email with a link to accept. Acceptance is recorded with a typed-name signature and timestamp.</p>
          </div>
        )}
        <DialogFooter>
          {step === "form" ? (
            <>
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <Button onClick={() => setStep("preview")} disabled={!ctc || !joining}>Preview</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setStep("form")} disabled={busy}>Back</Button>
              <Button onClick={send} disabled={busy}>{busy ? "Sending." : "Send to candidate"}</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoundCard({
  candidateId, round, disabled, onPatch, onRefreshStats,
}: {
  candidateId: string;
  round: RecruitmentCandidate["rounds"][number];
  disabled: boolean;
  onPatch: (c: RecruitmentCandidate) => void;
  onRefreshStats: () => void;
}) {
  const locked = round.status === "Locked";
  const [name, setName] = useState(round.interviewerName ?? "");
  const [email, setEmail] = useState(round.interviewerEmail ?? "");
  const [when, setWhen] = useState<string | null>(round.scheduledAt ? round.scheduledAt.slice(0, 10) : null);
  const [time, setTime] = useState(round.scheduledAt ? new Date(round.scheduledAt).toTimeString().slice(0, 5) : "10:00");
  const [mode, setMode] = useState(round.mode ?? "Video");
  const [busy, setBusy] = useState(false);
  const b = roundBadge(round.status);

  const reloadCandidate = async () => {
    const c = await recruitmentApi.getCandidate(candidateId);
    if (c.success) { onPatch(c.candidate); onRefreshStats(); }
  };

  const save = async () => {
    setBusy(true);
    try {
      const scheduledAt = when ? new Date(`${when}T${time || "10:00"}`).toISOString() : undefined;
      const res = await recruitmentApi.scheduleRound(candidateId, round.roundNumber, {
        interviewerName: name || undefined,
        interviewerEmail: email || undefined,
        scheduledAt,
        mode,
      });
      if (res.success) { await reloadCandidate(); notify.success(`Round ${round.roundNumber} updated.`); }
      else notify.error("Could not update the round.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  const outcome = async (o: "Selected" | "Hold" | "Rejected") => {
    setBusy(true);
    try {
      const res = await recruitmentApi.setRoundOutcome(candidateId, round.roundNumber, o);
      if (res.success) { onPatch(res.candidate); onRefreshStats(); notify.success(`Round ${round.roundNumber}: ${o}.`); }
      else notify.error("Could not record the outcome.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  const sendFeedback = async () => {
    setBusy(true);
    try {
      const res = await recruitmentApi.sendFeedbackForm(candidateId, round.roundNumber, {
        interviewerEmail: email || undefined,
        interviewerName: name || undefined,
      });
      if (res.success) { await reloadCandidate(); notify.success("Feedback form sent to the interviewer."); }
      else notify.error(res.error || "Could not send the feedback form.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  return (
    <div className={`rounded-field border p-3 space-y-2 ${locked ? "border-dashed border-border opacity-70" : "border-border"}`}>
      <div className="flex items-center justify-between">
        <span className="text-label text-foreground">Round {round.roundNumber} · {round.kind}</span>
        <Badge variant={b.variant}>{b.label}</Badge>
      </div>

      {locked ? (
        <p className="text-caption text-muted-foreground">Opens when the previous round is cleared.</p>
      ) : round.status === "Cleared" || round.status === "Rejected" ? (
        <div className="space-y-1 text-caption text-muted-foreground">
          <div>{round.interviewerName || "Interviewer not recorded"}</div>
          {round.scheduledAt && <div className="inline-flex items-center gap-1"><CalendarClock className="w-3 h-3" /> {dt(round.scheduledAt)}</div>}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="space-y-1">
            <Label className="text-caption">Interviewer</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Interviewer name" className="h-8 text-caption" disabled={busy || disabled} />
            <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="interviewer@company.com" className="h-8 text-caption" disabled={busy || disabled} />
          </div>
          <div className="flex items-center gap-1.5">
            <DatePicker value={when} onChange={(v) => setWhen(v ?? null)} size="sm" className="flex-1" />
            <Input value={time} onChange={(e) => setTime(e.target.value)} placeholder="HH:MM" className="h-8 w-20 text-caption" disabled={busy || disabled} />
          </div>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger className="h-8 text-caption"><SelectValue /></SelectTrigger>
            <SelectContent>{MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Button size="sm" variant="secondary" onClick={save} disabled={busy || disabled}>Save</Button>
            <Button size="sm" variant="ghost" onClick={sendFeedback} disabled={busy || disabled} title="Email the feedback form to this interviewer">
              <Send className="w-3 h-3" /> Feedback form
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-border pt-2">
            <Button size="sm" variant="ghost" className="text-good" onClick={() => outcome("Selected")} disabled={busy || disabled}>
              <Check className="w-3 h-3" /> Clear
            </Button>
            <Button size="sm" variant="ghost" className="text-crit" onClick={() => outcome("Rejected")} disabled={busy || disabled}>
              <X className="w-3 h-3" /> Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── add candidate ────────────────────────────────────────────────────────── */

function AddCandidateDialog({
  open, onOpenChange, onCreated, role,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: (c: RecruitmentCandidate) => void;
  role: RecruitmentRole | null;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [position, setPosition] = useState("");
  const [department, setDepartment] = useState("");
  const [source, setSource] = useState("");
  const [andSend, setAndSend] = useState(true);
  const [busy, setBusy] = useState(false);

  const reset = () => { setName(""); setEmail(""); setPosition(""); setDepartment(""); setSource(""); setAndSend(true); };

  const submit = async () => {
    const title = role?.title ?? position.trim();
    if (!name.trim() || !email.trim() || !title) {
      notify.error("Name, email and a role are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await recruitmentApi.createCandidate({
        name: name.trim(), email: email.trim(),
        roleId: role?.id,
        positionTitle: role ? undefined : title,
        department: role ? undefined : (department.trim() || undefined),
        source: source || undefined,
      });
      if (!res.success) { notify.error("Could not add the candidate."); return; }
      if (andSend) {
        await recruitmentApi.sendApplicationForm({ candidateId: res.candidate.id });
        const fresh = await recruitmentApi.getCandidate(res.candidate.id);
        onCreated(fresh.success ? fresh.candidate : res.candidate);
        notify.success("Candidate added and application form sent.");
      } else {
        onCreated(res.candidate);
        notify.success("Candidate added.");
      }
      reset();
      onOpenChange(false);
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Add candidate</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {role && (
            <div className="rounded-field border border-border bg-muted/40 px-3 py-2 text-caption">
              <span className="text-muted-foreground">For role </span>
              <span className="text-foreground font-medium">{role.title}</span>
              {role.department && <span className="text-muted-foreground"> · {role.department}</span>}
            </div>
          )}
          <div className="space-y-1">
            <Label>Full name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Candidate full name" />
          </div>
          <div className="space-y-1">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="candidate@example.com" />
          </div>
          {!role && (
            <>
              <div className="space-y-1">
                <Label>Position applied for</Label>
                <Combobox value={position} onChange={setPosition} allowCreate options={COMMON_POSITIONS}
                  placeholder="Select or type a role" searchPlaceholder="Search or type a role..." />
              </div>
              <div className="space-y-1">
                <Label>Department</Label>
                <Combobox value={department} onChange={setDepartment} allowCreate options={DEPARTMENT_NAMES}
                  placeholder="Select or type" searchPlaceholder="Search or type..." />
              </div>
            </>
          )}
          <div className="space-y-1">
            <Label>Source</Label>
            <Combobox value={source} onChange={setSource} allowCreate options={SOURCES} placeholder="Select or type" />
          </div>
          <label className="flex items-center gap-2 text-caption text-muted-foreground">
            <input type="checkbox" checked={andSend} onChange={(e) => setAndSend(e.target.checked)} />
            Email the interview application form now
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Saving." : "Add candidate"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
