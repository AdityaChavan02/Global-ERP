import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { WriteButton } from "../ui/view-only";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { InsightsSection } from "../ui/insights-section";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import ReminderButton from "../reminders/ReminderButton";
import { hiringApi } from "../../services/hiringApi";
import { hrmsApi } from "../../services/hrmsApi";
import { Search, Plus, Send, Mail, ArrowRight, Lock, Check, X, CalendarClock, Briefcase, FileText, Clock, ThumbsUp, ThumbsDown } from "lucide-react";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import PageContainer from "../shell/PageContainer";
import { StatCard } from "../ui/stat-card";
import { Bars } from "../charts/kit";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Combobox } from "../ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { useIsMobile } from "../ui/use-mobile";
import ContactLinks from "./ContactLinks";
import { notify } from "../ui/notify";
import { DEPARTMENT_NAMES } from "../../config/departments";
import { buildOfferSalaryRows } from "../../utils/ctcCalculator";
import { usePayrollPolicy } from "../../hooks/usePayrollPolicy";
import OfferSalaryTable from "../hiring/OfferSalaryTable";
import HiringTypeFields, { hiringPayload, hiringLabel } from "./HiringTypeFields";
import { RoundExtras, RoundPlanBar, CandidateNotes } from "./InterviewPlanParts";
import AppointmentLetterDialog from "./AppointmentLetterDialog";
import { NewSalaryDialog } from "./SalaryDecisionsHrms";
import OfferWithdrawDialog from "./OfferWithdrawDialog";
import RoleBriefFields, { BriefForm, emptyBrief, briefPayload, briefFromRole } from "./RoleBriefFields";
import { Hint } from "../ui/hint";
import {
  recruitmentApi,
  RecruitmentCandidate,
  RecruitmentRole,
  RoleStatus,
  RecruitmentStats,
  CandidateStage,
} from "../../services/recruitmentApi";

// The manual status picker never offers "JD Pending" - a role reaches it only
// by requesting the JD, and leaves it the moment the JD is uploaded.
const ROLE_STATUS_OPTIONS: RoleStatus[] = ["Open", "On Hold", "Filled", "Closed"];
const ROLE_STATUS_VARIANT: Record<RoleStatus, "success" | "warning" | "secondary" | "outline"> = {
  "JD Pending": "warning", Open: "success", "On Hold": "warning", Filled: "secondary", Closed: "outline",
};

/** Shared employee directory (name + EMPNO), loaded once per mount. */
function useDirectory() {
  const [dir, setDir] = useState<DirectoryEmployee[]>([]);
  useEffect(() => {
    let alive = true;
    tasksApi.directory().then((r) => { if (alive && r.success) setDir(r.employees); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return dir;
}

const STAGES: CandidateStage[] = [
  "Applied", "Screening", "Interviewing", "Offer", "Onboarding", "Hired", "Rejected", "Withdrawn",
];
const STAGE_VARIANT: Record<string, "default" | "secondary" | "success" | "warning" | "critical" | "outline"> = {
  Applied: "secondary", Screening: "secondary", Interviewing: "warning",
  Offer: "default", Onboarding: "default", Hired: "success",
  Rejected: "critical", Withdrawn: "outline",
};
const SOURCES = ["Referral", "ApnaHire", "Website", "Job Portal", "Consultant", "Walk-in", "LinkedIn", "Other"];
const MODES = ["In-person", "Video", "Phone"];
/** Capitalise the first letter of every word, as the server does when it saves a role. */
const titleCase = (s: string) => s.trim().replace(/\s+/g, " ").replace(/(^|[\s/\-(])([a-z])/g, (_m, pre: string, ch: string) => pre + ch.toUpperCase());

/** The role titles HR has saved (the dropdown choices). Starts empty; HR adds their own. */
function useRoleTitles() {
  const [titles, setTitles] = useState<string[]>([]);
  const load = () => recruitmentApi.listRoleTitles().then((r) => { if (r.success) setTitles(r.titles); }).catch(() => {});
  useEffect(() => { load(); }, []);
  return { titles, reload: load };
}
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

export default function RecruitmentTracker() {
  const [params, setParams] = useSearchParams();
  const selectedRoleId = params.get("role");
  const setSelectedRoleId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("role", id); else next.delete("role");
    next.delete("c");
    setParams(next);
    setSelectedId(null);
  };

  const [mailStatus, setMailStatus] = useState<{ configured: boolean; message: string } | null>(null);
  useEffect(() => { hrmsApi.getMailStatus().then((r) => setMailStatus(r)).catch(() => setMailStatus(null)); }, []);
  const [roles, setRoles] = useState<RecruitmentRole[]>([]);
  const [candidates, setCandidates] = useState<RecruitmentCandidate[]>([]);
  const [stats, setStats] = useState<RecruitmentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [detailsRole, setDetailsRole] = useState<RecruitmentRole | null>(null);
  const [roleSearch, setRoleSearch] = useState("");
  const [roleDept, setRoleDept] = useState("");

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? null;
  const phone = useIsMobile();

  const fetchAll = (silent: boolean) => {
    if (silent) setRefreshing(true); else setLoading((v) => v);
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
      .catch(() => setError("We couldn't load the recruitment pipeline just now. Please try again in a moment."))
      .finally(() => { setLoading(false); setRefreshing(false); });
  };
  useLiveRefresh(() => void fetchAll(true));

  // The roles and the numbers load once (and on live refresh). Typing in a search or picking a stage only asks for candidates, so the page no longer reloads everything on each key press.
  useEffect(() => {
    let alive = true;
    Promise.all([recruitmentApi.listRoles(), recruitmentApi.stats()])
      .then(([rl, st]) => {
        if (!alive) return;
        if (rl?.success) setRoles(rl.roles);
        if (st?.success) setStats(st.stats);
        setError(null);
      })
      .catch(() => { if (alive) setError("We couldn't load the recruitment pipeline just now. Please try again in a moment."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!selectedRoleId) { setCandidates([]); return; }
    let alive = true;
    const t = setTimeout(() => {
      recruitmentApi.listCandidates({ stage: stageFilter, search, roleId: selectedRoleId })
        .then((list) => { if (alive && list?.success) setCandidates(list.candidates); })
        .catch(() => { if (alive) setError("We couldn't load the candidates just now. Please try again in a moment."); });
    }, search ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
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

  // Numbers for the insights: time to fill runs from the day the role was opened to the day its last vacancy was filled.
  const DAY = 86_400_000;
  const daysBetween = (a: string, b: number) => Math.max(0, Math.round((b - new Date(a).getTime()) / DAY));
  const nowMs = Date.now();
  const openRoles = roles.filter((r) => r.status === "Open" || r.status === "JD Pending" || r.status === "On Hold");
  const openVacancies = openRoles.reduce((n, r) => n + Math.max(0, r.headcount - r.hiredCount), 0);
  const filledRoles = roles.filter((r) => r.filledAt);
  const avgFill = filledRoles.length ? Math.round(filledRoles.reduce((n, r) => n + daysBetween(r.createdAt, new Date(r.filledAt!).getTime()), 0) / filledRoles.length) : null;
  const openAges = openRoles.map((r) => ({ name: `${r.title}${r.department ? ` (${r.department})` : ""}`, days: daysBetween(r.createdAt, nowMs) })).sort((a, b) => b.days - a.days);
  const longest = openAges[0] ?? null;
  const fillData = [
    ...filledRoles.map((r) => ({ name: r.title, filled: daysBetween(r.createdAt, new Date(r.filledAt!).getTime()), open: 0 })),
    ...openAges.map((o) => ({ name: o.name, filled: 0, open: o.days })),
  ].slice(0, 10);
  const stageData = ["Applied", "Screening", "Interviewing", "Offer", "Onboarding", "Hired"].map((name) => ({ name, n: stats?.byStage?.find((x) => x.stage === name)?.count ?? 0 }));
  const roleDepartments = Array.from(new Set(roles.map((r) => r.department).filter(Boolean) as string[])).sort();
  const rq = roleSearch.trim().toLowerCase();
  const shownRoles = roles.filter((r) => (!roleDept || r.department === roleDept) && (!rq || `${r.title} ${r.department ?? ""}`.toLowerCase().includes(rq)));

  return (
    <PageContainer title="Recruitment Tracker">
      <div className="space-y-5">
        <InsightsSection id="recruitment">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @3xl:grid-cols-4">
              <StatCard label="Open roles" value={openRoles.length} hint={`${openVacancies} vacanc${openVacancies === 1 ? "y" : "ies"} to fill`} />
              <StatCard label="Candidates in play" value={roles.reduce((n, r) => n + r.activeCount, 0)} tone="primary" hint={`${stats?.interviewsScheduled ?? 0} interviews coming up`} />
              <StatCard label="Average days to fill" value={avgFill != null ? avgFill : "-"} hint={filledRoles.length ? `From ${filledRoles.length} filled role${filledRoles.length === 1 ? "" : "s"}` : "No role filled yet"} />
              <StatCard label="Longest open" value={longest ? `${longest.days} days` : "-"} hint={longest ? longest.name : "Nothing open"} />
            </div>
            {(fillData.length > 0 || stageData.some((x) => x.n > 0)) && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                {fillData.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5 lg:col-span-3">
                    <div className="mb-2 text-section font-semibold text-foreground">Days from opening a role to filling it</div>
                    <Bars data={fillData} xKey="name" stacked layout="vertical" yWidth={150} legend height={Math.max(180, fillData.length * 34)}
                      series={[{ key: "filled", name: "Filled in", tone: "green" }, { key: "open", name: "Open for", tone: "amber" }]} />
                  </div>
                )}
                {stageData.some((x) => x.n > 0) && (
                  <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
                    <div className="mb-2 text-section font-semibold text-foreground">Candidates by stage</div>
                    <Bars data={stageData} xKey="name" series={[{ key: "n", name: "Candidates", tone: "indigo" }]} height={200} />
                  </div>
                )}
              </div>
            )}
          </div>
        </InsightsSection>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input aria-label="Search roles" placeholder="Search roles" value={roleSearch} onChange={(e) => setRoleSearch(e.target.value)} className="pl-8" />
            </div>
            {roleDepartments.length > 0 && (
              <Select value={roleDept || "__all"} onValueChange={(v) => setRoleDept(v === "__all" ? "" : v)}>
                <SelectTrigger className="w-36" aria-label="Department"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">All departments</SelectItem>
                  {roleDepartments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>
          <Button write size="sm" onClick={() => setNewRoleOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> New role
          </Button>
        </div>

        {error && (
          <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
        )}

        <RolesTable roles={shownRoles} loading={loading} onOpen={(id) => setSelectedRoleId(id)} onNew={() => setNewRoleOpen(true)} />
      </div>

      <ResizableDrawer
        open={!!selectedRoleId}
        onClose={() => setSelectedRoleId(null)}
        size="wide"
        title={selectedRole?.title ?? "Role"}
        subtitle={selectedRole
          ? `${selectedRole.department ? `${selectedRole.department} · ` : ""}${selectedRole.hiredCount}/${selectedRole.headcount} filled`
          : undefined}
        headerAction={
          selectedRole && !phone ? (
            <div className="mr-6 flex items-center gap-2">
              {selectedRole.status !== "JD Pending" && (
                <RoleStatusPicker role={selectedRole} onChanged={() => fetchAll(true)} />
              )}
              <Button write size="xs" variant="secondary" onClick={() => setDetailsRole(selectedRole)}>Role details and CTC</Button>
              <Button write
                size="xs"
                className="text-white"
                onClick={() => setAddOpen(true)}
                disabled={selectedRole.status === "JD Pending"}
                title={selectedRole.status === "JD Pending" ? "Add candidates once the job description is in" : undefined}
              >
                <Plus className="w-3.5 h-3.5" /> Add candidate
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-4 p-4 md:p-5">
          {phone && selectedRole && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Button write onClick={() => setAddOpen(true)} disabled={selectedRole.status === "JD Pending"} className="text-white"><Plus className="w-4 h-4" /> Add candidate</Button>
                <Button write variant="outline" onClick={() => setDetailsRole(selectedRole)}>Role and CTC</Button>
              </div>
              {selectedRole.status !== "JD Pending" && (
                <div className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-2.5">
                  <span className="text-caption text-muted-foreground">Role status</span>
                  <RoleStatusPicker role={selectedRole} onChanged={() => fetchAll(true)} />
                </div>
              )}
            </div>
          )}
          {mailStatus && !mailStatus.configured && (
            <div className="rounded-field border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-caption text-foreground">
              {mailStatus.message} Emails to candidates (forms, offers, interview requests) will not be delivered until this is fixed.
            </div>
          )}
          {selectedRole && (selectedRole.status === "JD Pending" || selectedRole.jdRequestedFrom) && (
            <JdStrip role={selectedRole} onChanged={() => fetchAll(true)} />
          )}
          <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
            <Select value={stageFilter} onValueChange={setStageFilter}>
              <SelectTrigger className="w-full md:w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All stages</SelectItem>
                {STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email"
              className="w-full md:w-72"
            />
          </div>

          <ul className="space-y-3 md:hidden">
            {loading && <li className="py-8 text-center text-muted-foreground">Loading candidates.</li>}
            {!loading && candidates.length === 0 && <li className="rounded-card border border-dashed border-border bg-card px-4 py-10 text-center text-caption text-muted-foreground">No candidates on this role yet. Add one, or send an interview application form.</li>}
            {!loading && candidates.map((c) => (
              <li key={c.id}>
                <div role="button" tabIndex={0} onClick={() => setSelectedId(c.id === selectedId ? null : c.id)} onKeyDown={(e) => e.key === "Enter" && setSelectedId(c.id === selectedId ? null : c.id)}
                  className={`rounded-card border bg-card p-4 shadow-sm ${c.id === selectedId ? "border-primary" : "border-border"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-body font-semibold text-foreground">{c.name}</div>
                      <div className="truncate text-caption text-muted-foreground">{[c.positionTitle, c.department].filter(Boolean).join(" · ")}</div>
                    </div>
                    <Badge variant={STAGE_VARIANT[c.stage] ?? "secondary"} className="shrink-0">{c.stage}</Badge>
                  </div>
                  <ContactLinks email={c.email} phone={c.phone} />
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-1">
                      {c.rounds.map((r) => {
                        const b = roundBadge(r.status);
                        return <span key={r.id} title={`Round ${r.roundNumber} (${r.kind}): ${b.label}`} className={`grid h-7 w-7 place-items-center rounded-full text-overline ${b.variant === "success" ? "bg-good-soft text-good" : b.variant === "critical" ? "bg-crit-soft text-crit" : b.variant === "warning" ? "bg-warn-soft text-warn" : "bg-muted text-muted-foreground"}`}>{r.status === "Locked" ? <Lock className="h-3 w-3" /> : r.roundNumber}</span>;
                      })}
                      {c.rounds.length === 0 && <span className="text-caption text-muted-foreground">No rounds yet</span>}
                    </div>
                    <span className="text-caption text-muted-foreground">Updated {new Date(c.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-card border border-border bg-card md:block">
            <div className="overflow-x-auto">
              <Table className="w-full text-caption">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-left px-3 py-2">Candidate</TableHead>
                    <TableHead className="text-left px-3 py-2">Department</TableHead>
                    <TableHead className="text-left px-3 py-2">Stage</TableHead>
                    <TableHead className="text-left px-3 py-2">Rounds</TableHead>
                    <TableHead className="text-left px-3 py-2">Time to fill</TableHead>
              <TableHead className="text-left px-3 py-2">Updated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={5} className="px-3 py-10 text-center text-muted-foreground">Loading candidates.</TableCell></TableRow>
                  ) : candidates.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="px-3 py-10 text-center text-muted-foreground">
                      No candidates on this role yet. Add one, or send an interview application form.
                    </TableCell></TableRow>
                  ) : (
                    candidates.map((c) => (
                      <TableRow
                        key={c.id}
                        onClick={() => setSelectedId(c.id === selectedId ? null : c.id)}
                        className={`border-t border-border cursor-pointer transition-colors ${
                          c.id === selectedId ? "bg-primary/5" : "hover:bg-muted/40"
                        }`}
                      >
                        <TableCell className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="text-label text-foreground">{c.name}</span>
                            <Badge variant="outline">{c.positionTitle}</Badge>
                          </div>
                          <div className="text-caption text-muted-foreground">{c.email}{c.phone ? ` · ${c.phone}` : ""}</div>
                        </TableCell>
                        <TableCell className="px-3 py-2 text-muted-foreground">{c.department || "-"}</TableCell>
                        <TableCell className="px-3 py-2"><Badge variant={STAGE_VARIANT[c.stage] ?? "secondary"}>{c.stage}</Badge></TableCell>
                        <TableCell className="px-3 py-2">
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
                        </TableCell>
                        <TableCell className="px-3 py-2 text-muted-foreground tabular">
                          {new Date(c.updatedAt).toLocaleDateString("en-GB")}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {selected && (
            <CandidateDetail
              key={selected.id}
              candidate={selected}
              onPatch={patchLocal}
              onRefreshStats={() => recruitmentApi.stats().then((s) => s?.success && setStats(s.stats))}
            />
          )}
        </div>
      </ResizableDrawer>

      <AddCandidateDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        role={selectedRole}
        onCreated={(c) => { patchLocal(c); setSelectedId(c.id); fetchAll(true); }}
      />
      <RoleDetailsDialog role={detailsRole} onClose={() => setDetailsRole(null)} onSaved={() => fetchAll(true)} />
      <NewRoleDialog
        open={newRoleOpen}
        onOpenChange={setNewRoleOpen}
        onCreated={(r) => { setNewRoleOpen(false); setRoles((prev) => [{ ...r, candidateCount: 0, activeCount: 0, hiredCount: 0, byStage: {} }, ...prev]); setSelectedRoleId(r.id); }}
      />
    </PageContainer>
  );
}

function RoleDetailsDialog({ role, onClose, onSaved }: { role: RecruitmentRole | null; onClose: () => void; onSaved: () => void }) {
  const [brief, setBrief] = useState<BriefForm>(emptyBrief);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (role) setBrief(briefFromRole(role)); }, [role?.id]);
  const save = async () => {
    if (!role) return;
    setBusy(true);
    try {
      const b = briefPayload(brief);
      const res = await recruitmentApi.updateRole(role.id, { workMode: b.workMode ?? "", workLocation: b.workLocation ?? "", workingHours: b.workingHours ?? "", ctcMin: b.ctcMin ?? "", ctcMax: b.ctcMax ?? "", roleSummary: b.roleSummary ?? "", responsibilities: b.responsibilities ?? "", requirements: b.requirements ?? "" });
      if (res.success) { notify.success("Role details saved."); onSaved(); onClose(); } else notify.error("Could not save.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={!!role} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Role details and CTC - {role?.title}</DialogTitle></DialogHeader>
        <RoleBriefFields value={brief} onChange={setBrief} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving." : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── roles table ──────────────────────────────────────────────────────────── */

function RolesTable({
  roles, loading, onOpen, onNew,
}: { roles: RecruitmentRole[]; loading: boolean; onOpen: (id: string) => void; onNew: () => void }) {
  const shown = roles;
  return (
    <div className="overflow-hidden">
      <div className="space-y-2 px-3 pb-3 md:hidden">
        {loading ? <p className="py-8 text-center text-muted-foreground">Loading roles.</p>
          : shown.length === 0 ? <p className="py-8 text-center text-muted-foreground">No roles yet. <WriteButton onClick={onNew} className="text-primary hover:underline">Open your first role</WriteButton>.</p>
          : shown.map((r) => (
            <button key={r.id} type="button" onClick={() => onOpen(r.id)} className="block w-full rounded-card border border-border bg-card p-3 text-left active:bg-muted/40">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 text-body font-semibold text-foreground">{r.title}</span>
                <Badge variant={ROLE_STATUS_VARIANT[r.status]}>{r.status}</Badge>
              </span>
              <span className="mt-1 block text-caption text-muted-foreground">{[r.department, hiringLabel(r.hiringType)].filter(Boolean).join(" · ") || "-"}</span>
              <span className="mt-2 flex items-center justify-between text-caption text-muted-foreground tabular">
                <span>{r.hiredCount}/{r.headcount} hired · {r.activeCount} active</span>
                <span>{new Date(r.updatedAt).toLocaleDateString("en-GB")}</span>
              </span>
            </button>
          ))}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <Table className="w-full text-caption">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left px-3 py-2">Role</TableHead>
              <TableHead className="text-left px-3 py-2">Department</TableHead>
              <TableHead className="text-left px-3 py-2">Hiring</TableHead>
              <TableHead className="text-left px-3 py-2">Headcount</TableHead>
              <TableHead className="text-left px-3 py-2">Candidates</TableHead>
              <TableHead className="text-left px-3 py-2">Status</TableHead>
              <TableHead className="text-left px-3 py-2">Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={8} className="px-3 py-10 text-center text-muted-foreground">Loading roles.</TableCell></TableRow>
            ) : shown.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                No roles yet. <WriteButton onClick={onNew} className="text-primary hover:underline">Open your first role</WriteButton>.
              </TableCell></TableRow>
            ) : (
              shown.map((r) => (
                <TableRow key={r.id} onClick={() => onOpen(r.id)} className="border-t border-border cursor-pointer hover:bg-muted/40 transition-colors">
                  <TableCell className="px-3 py-2">
                    <div className="inline-flex items-center gap-1.5 text-label text-foreground">
                      <Briefcase className="w-3.5 h-3.5 text-muted-foreground" /> {r.title}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{r.department || "-"}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{hiringLabel(r.hiringType) || "-"}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground tabular">{r.hiredCount}/{r.headcount}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground tabular">
                    {r.activeCount} active{r.candidateCount !== r.activeCount ? ` · ${r.candidateCount} total` : ""}
                  </TableCell>
                  <TableCell className="px-3 py-2"><Badge variant={ROLE_STATUS_VARIANT[r.status]}>{r.status}</Badge></TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground tabular">{(() => {
                    const d = Math.max(0, Math.round(((r.filledAt ? new Date(r.filledAt).getTime() : Date.now()) - new Date(r.createdAt).getTime()) / 86_400_000));
                    return r.filledAt ? `${d} days` : ["Closed"].includes(r.status) ? "-" : `${d} days so far`;
                  })()}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground tabular">{new Date(r.updatedAt).toLocaleDateString("en-GB")}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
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
        catch { notify.error("We couldn't update the role just now. Please try again."); }
        finally { setBusy(false); }
      }}
    >
      <SelectTrigger className="h-7 w-32 text-caption" disabled={busy}><SelectValue /></SelectTrigger>
      <SelectContent>{ROLE_STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
    </Select>
  );
}

/* ── job description request ──────────────────────────────────────────────── */

const dirToOptions = (dir: DirectoryEmployee[]) =>
  dir.map((d) => ({ value: d.EMPNO, label: d.name, hint: d.department ?? undefined }));

/** The JD state at the top of a role drawer: who was asked, the note, and
 *  either "waiting" or the uploaded file, with a re-request action. */
function JdStrip({ role, onChanged }: { role: RecruitmentRole; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const pending = role.status === "JD Pending";
  return (
    <div className={`rounded-card border p-3 space-y-2 ${pending ? "border-warn/30 bg-warn-soft" : "border-border bg-muted/40"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-label text-foreground inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" /> Job description
          </div>
          <div className="text-caption text-muted-foreground">
            {role.jdRequestedFromName || role.jdRequestedFrom
              ? <>Requested from <span className="text-foreground">{role.jdRequestedFromName || role.jdRequestedFrom}</span></>
              : "Not requested"}
            {role.jdRequestNote ? ` · "${role.jdRequestNote}"` : ""}
          </div>
        </div>
        <Button write size="xs" variant="ghost" onClick={() => setOpen(true)}>
          {role.jdRequestedFrom ? "Re-request" : "Request JD"}
        </Button>
      </div>
      {pending ? (
        <div className="text-caption text-warn inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> Waiting for the job description. Candidates can be added once it is uploaded.
        </div>
      ) : role.jdFileUrl ? (
        <a
          href={role.jdFileUrl}
          target="_blank"
          rel="noreferrer"
          className="text-caption text-primary hover:underline inline-flex items-center gap-1.5"
        >
          <FileText className="w-3.5 h-3.5" /> {role.jdFileName || "View job description"}
        </a>
      ) : null}
      {open && <RequestJdDialog role={role} onClose={() => setOpen(false)} onDone={() => { setOpen(false); onChanged(); }} />}
    </div>
  );
}

function RequestJdDialog({ role, onClose, onDone }: { role: RecruitmentRole; onClose: () => void; onDone: () => void }) {
  const dir = useDirectory();
  const [empno, setEmpno] = useState(role.jdRequestedFrom ?? "");
  const [note, setNote] = useState(role.jdRequestNote ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!empno) { notify.error("Choose the person to request the JD from."); return; }
    setBusy(true);
    try {
      const name = dir.find((d) => d.EMPNO === empno)?.name;
      const res = await recruitmentApi.requestJd(role.id, { fromEmpno: empno, fromName: name, note: note.trim() || undefined });
      if (res.success) { notify.success("Job description requested."); onDone(); }
      else notify.error("We couldn't send the request just now. Please try again.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent centered elevated className="max-w-md">
        <DialogHeader><DialogTitle>Request the job description</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="rounded-field border border-border bg-muted/40 px-3 py-2 text-caption">
            <span className="text-muted-foreground">For </span>
            <span className="text-foreground font-medium">{role.title}</span>
            {role.department && <span className="text-muted-foreground"> · {role.department}</span>}
          </div>
          <div className="space-y-1">
            <Label>Request from</Label>
            <Combobox
              value={empno}
              onChange={setEmpno}
              options={dirToOptions(dir)}
              placeholder="Choose a person"
              searchPlaceholder="Search people..."
            />
          </div>
          <div className="space-y-1">
            <Label>Note (required)</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you need in the JD" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !note.trim()}>{busy ? "Sending." : "Send request"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewRoleDialog({
  open, onOpenChange, onCreated,
}: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (r: RecruitmentRole) => void }) {
  const dir = useDirectory();
  const { titles: roleTitles, reload: reloadTitles } = useRoleTitles();
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [headcount, setHeadcount] = useState("1");
  const [notes, setNotes] = useState("");
  const [jdFrom, setJdFrom] = useState("");
  const [jdNote, setJdNote] = useState("");
  const [hiring, setHiring] = useState({ hiringType: "", months: "" });
  const [brief, setBrief] = useState<BriefForm>(emptyBrief);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!title.trim()) { notify.error("Please add role title."); return; }
    setBusy(true);
    try {
      const res = await recruitmentApi.createRole({
        title: title.trim(),
        department: department.trim() || undefined,
        headcount: Math.max(1, parseInt(headcount) || 1),
        notes: notes.trim() || undefined,
        ...hiringPayload(hiring.hiringType, hiring.months),
        ...briefPayload(brief),
        ...(jdFrom
          ? {
              jdRequestFromEmpno: jdFrom,
              jdRequestFromName: dir.find((d) => d.EMPNO === jdFrom)?.name,
              jdRequestNote: jdNote.trim() || undefined,
            }
          : {}),
      });
      if (!res.success) { notify.error("Could not open the role."); return; }
      onCreated(res.role);
      setTitle(""); setDepartment(""); setHeadcount("1"); setNotes(""); setJdFrom(""); setJdNote(""); setHiring({ hiringType: "", months: "" }); setBrief(emptyBrief);
      notify.success(jdFrom ? "Role opened, job description requested." : "Role opened.");
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Open a role</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Role title</Label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <Combobox value={title} onChange={(v) => setTitle(titleCase(v))} allowCreate options={roleTitles}
                  placeholder="Select or type a role" searchPlaceholder="Search or type a role..." />
              </div>
              {title.trim() && !roleTitles.some((t) => t.toLowerCase() === titleCase(title).toLowerCase()) && (
                <Button write
                  type="button" size="sm" variant="outline"
                  title="Save this role so it appears in the list next time"
                  onClick={async () => {
                    try {
                      await recruitmentApi.addRoleTitle(titleCase(title));
                      notify.success(`"${titleCase(title)}" saved to the role list.`);
                      reloadTitles();
                    } catch { notify.error("We couldn't save the role just now. Please try again."); }
                  }}
                >Save</Button>
              )}
            </div>
            <p className="text-caption text-muted-foreground">Each word is saved with a capital first letter.</p>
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
          <HiringTypeFields hiringType={hiring.hiringType} months={hiring.months} onChange={setHiring} />
          <RoleBriefFields value={brief} onChange={setBrief} />
          <div className="space-y-1">
            <Label>Notes (required)</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Context for this opening" />
          </div>
          <div className="rounded-field border border-border p-3 space-y-2">
            <div className="space-y-1">
              <Label>Request the job description from (optional)</Label>
              <Combobox
                value={jdFrom}
                onChange={setJdFrom}
                options={dirToOptions(dir)}
                placeholder="Choose a person"
                searchPlaceholder="Search people..."
              />
            </div>
            {jdFrom && (
              <>
                <Input value={jdNote} onChange={(e) => setJdNote(e.target.value)} placeholder="Note for them (required)" />
              </>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !notes.trim() || (!!jdFrom && !jdNote.trim())}>{busy ? "Opening." : jdFrom ? "Open role and request JD" : "Open role"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const [apptOpen, setApptOpen] = useState(false);
  const [salaryOpen, setSalaryOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const allCleared = candidate.rounds.length > 0 && candidate.rounds.every((r) => r.status === "Cleared");
  const appSub = candidate.submissions.find((s) => s.formType === "interview_application");

  const run = async <T extends { success: boolean; candidate?: RecruitmentCandidate; error?: string }>(
    fn: () => Promise<T>,
    ok: string | ((res: T) => string),
  ) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res.success) {
        if (res.candidate) onPatch(res.candidate);
        onRefreshStats();
        notify.success(typeof ok === "function" ? ok(res) : ok);
      } else {
        notify.error(res.error || "That action wasn't approved.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const sendBrief = () =>
    run(() => recruitmentApi.sendRoleBrief(candidate.id), (r: any) => (r.emailed ? "Role details and tentative CTC sent to the candidate." : "We couldn't send saved, but the email just now. Please try again."));
  const briefAccepted = !!candidate.briefAcceptedAt;
  const needsBrief = !!candidate.roleId && !briefAccepted;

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
          {candidate.roleId && (
            <>
              <Button write size="xs" variant={briefAccepted ? "outline" : "secondary"} onClick={sendBrief} disabled={busy}>
                <Mail className="w-3.5 h-3.5" /> {candidate.briefSentAt ? "Resend role details and CTC" : "Send role details and CTC"}
              </Button>
              {candidate.briefAcceptedAt ? (
                <Badge variant="success">Accepted the role details</Badge>
              ) : candidate.briefDeclinedAt ? (
                <Badge variant="critical">Not interested</Badge>
              ) : candidate.briefSentAt ? (
                <Badge variant="warning">Waiting for the candidate</Badge>
              ) : null}
            </>
          )}
          <Button write size="xs" variant="secondary" onClick={sendApplication} disabled={busy || needsBrief}
            title={needsBrief ? "The candidate needs to accept the role details and CTC first." : undefined}>
            <Send className="w-3.5 h-3.5" />
            {appSub ? "Resend application form" : "Send application form"}
          </Button>
          {appSub && (
            <Badge variant={appSub.status === "Submitted" ? "success" : "secondary"}>
              Application {appSub.status.toLowerCase()}
            </Badge>
          )}
          {candidate.cvUrl && (
            <a href={candidate.cvUrl} target="_blank" rel="noreferrer"
              className="text-caption text-primary hover:underline inline-flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" /> CV
            </a>
          )}
          {candidate.applicationDecision && (
            <Badge variant={candidate.applicationDecision === "Approved" ? "success" : "critical"}>
              {candidate.applicationDecision === "Approved" ? <ThumbsUp className="w-3 h-3" /> : <ThumbsDown className="w-3 h-3" />}
              Hiring manager {candidate.applicationDecision.toLowerCase()}
            </Badge>
          )}
        </div>
      </div>
      {candidate.applicationDecision && candidate.applicationDecisionNote && (
        <p className="text-caption text-muted-foreground -mt-1">
          Reviewer note: {candidate.applicationDecisionNote}
        </p>
      )}

      <RoundPlanBar candidate={candidate} onPatch={onPatch} />
      <div className="grid gap-3 @lg:grid-cols-3">
        {candidate.rounds.map((r) => (
          <div key={r.id}>
            <RoundCard
              candidateId={candidate.id}
              round={r}
              disabled={busy}
              onPatch={onPatch}
              onRefreshStats={onRefreshStats}
            />
            <RoundExtras candidateId={candidate.id} round={r} onPatch={onPatch} />
          </div>
        ))}
      </div>
      <CandidateNotes candidate={candidate} onPatch={onPatch} />

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {allCleared && candidate.stage !== "Onboarding" && candidate.stage !== "Hired" && (
          <>
            <span className="text-caption text-good font-medium inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> All {candidate.rounds.length} rounds cleared
            </span>
            
            {!candidate.finalApprovalStatus ? (
               <RequestFinalApproval candidate={candidate} onPatch={onPatch} />
            ) : candidate.finalApprovalStatus === "Pending" ? (
               <Badge variant="warning">Final approval requested</Badge>
            ) : candidate.finalApprovalStatus === "Rejected" ? (
               <Badge variant="critical">Final approval marked as not approved.</Badge>
            ) : (
               <>
                 <Badge variant="success">Final approval granted</Badge>
                 <Button write size="xs" variant="secondary" onClick={() => setOfferOpen(true)}>
                   <Mail className="w-3.5 h-3.5" /> Send offer letter
                 </Button>
               </>
            )}
          </>
        )}
        {(candidate.stage === "Offer" || candidate.stage === "Onboarding") && (
          <Button write size="xs" disabled={busy} onClick={() => setApptOpen(true)}>
            <ArrowRight className="w-3.5 h-3.5" /> Send Appointment Letter
          </Button>
        )}
        {(allCleared || candidate.stage === "Offer") && candidate.stage !== "Onboarding" && candidate.stage !== "Hired" && candidate.stage !== "Withdrawn" && (
          <Button write size="xs" variant="secondary" onClick={() => setSalaryOpen(true)}>Salary approval</Button>
        )}
        {candidate.stage === "Offer" && (
          <Button write size="xs" variant="ghost" onClick={() => setWithdrawOpen(true)}>Candidate withdrew</Button>
        )}
        {candidate.onboardingCandidateId && (
          <Badge variant="secondary">In onboarding</Badge>
        )}
      </div>

      {salaryOpen && <NewSalaryDialog open candidate={{ id: candidate.id, name: candidate.name, positionTitle: candidate.positionTitle }} onClose={() => setSalaryOpen(false)} onDone={() => notify.success("Find it under Salary Decisions.")} />}
      {withdrawOpen && <OfferWithdrawDialog candidateId={candidate.id} name={candidate.name} onClose={() => setWithdrawOpen(false)} onDone={(c) => { setWithdrawOpen(false); if (c) onPatch(c); onRefreshStats(); }} />}
      {apptOpen && (
        <AppointmentLetterDialog
          candidate={candidate}
          onClose={() => setApptOpen(false)}
          onSent={(c, emailed, url) => {
            setApptOpen(false);
            onPatch(c);
            onRefreshStats();
            if (emailed) notify.success(`Appointment letter and joining forms emailed to ${candidate.name}.`);
            else { navigator.clipboard?.writeText(url).catch(() => {}); notify.error("Onboarding started but the email could not be sent. The portal link is copied to your clipboard."); }
          }}
        />
      )}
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

function RequestFinalApproval({ candidate, onPatch }: { candidate: RecruitmentCandidate; onPatch: (c: RecruitmentCandidate) => void }) {
  const dir = useDirectory();
  const [open, setOpen] = useState(false);
  const [approverEmpno, setApproverEmpno] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!approverEmpno) return;
    setBusy(true);
    try {
      const res = await recruitmentApi.requestFinalApproval(candidate.id, approverEmpno);
      if (res.success) {
        onPatch(res.candidate);
        setOpen(false);
        notify.success("Final approval requested.");
      } else {
        notify.error("We couldn't request approval.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button write size="xs" variant="secondary" onClick={() => setOpen(true)}>
        Request Final Approval
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request Final Approval</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="flex justify-end"><Hint>Select the CEO or Hiring Manager to approve this candidate before the offer letter can be sent.</Hint></div>
          <div className="space-y-1">
            <Label>Approver</Label>
            <Combobox
              value={approverEmpno}
              onChange={setApproverEmpno}
              options={dirToOptions(dir)}
              placeholder="Select approver..."
              searchPlaceholder="Search people..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !approverEmpno}>Request Approval</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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

  const ctcNum = Number(String(ctc).replace(/[^\d.]/g, "")) || 0;
  const payrollPolicy = usePayrollPolicy();
  const salaryRows = ctcNum > 0 ? buildOfferSalaryRows(ctcNum, { policy: payrollPolicy }) : [];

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
        notify.error(r.message || "We couldn't send the offer just now. Please try again.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent centered elevated className={step === "form" ? "max-w-md" : "max-w-lg"}>
        <DialogHeader><DialogTitle>{step === "form" ? "Offer letter" : "Preview"}</DialogTitle></DialogHeader>
        {step === "form" ? (
          <div className="space-y-3">
            <div className="space-y-1"><Label className="text-caption">Designation</Label>
              <Input value={designation} onChange={(e) => setDesignation(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-caption">Annual CTC (INR)</Label>
              <Input value={ctc} onChange={(e) => setCtc(e.target.value)} inputMode="numeric" placeholder="e.g. 1200000" /></div>
            <div className="space-y-1"><Label className="text-caption">Date of joining</Label>
              <DatePicker value={joining} onChange={setJoining} className="w-full" /></div>
            {salaryRows.length > 0 && (
              <div className="pt-1">
                <OfferSalaryTable rows={salaryRows} />
                <p className="mt-1.5 text-caption text-muted-foreground">
                  Auto-computed from the CTC. Statutory rates (PF, ESI, PT, TDS new regime).
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
            <div className="rounded-field border border-border bg-muted/40 p-4 space-y-1.5 text-caption">
              <p className="text-label text-foreground">{COMPANY_INFO.name} - Offer of Employment</p>
              <p>Dear {candidate.name},</p>
              <p>We are pleased to offer you the position of <b>{designation}</b>{candidate.department ? ` in ${candidate.department}` : ""} at an annual CTC of <b>INR {ctcNum ? ctcNum.toLocaleString("en-IN") : "-"}</b>, with a start date of <b>{joining || "-"}</b>. The full salary structure, including statutory deductions and your net take-home, is set out below.</p>
              <p className="text-muted-foreground">The candidate receives this by email with a link to accept. Acceptance is recorded with a typed-name signature and timestamp.</p>
            </div>
            {salaryRows.length > 0 && <OfferSalaryTable rows={salaryRows} />}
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
  const [interviewers, setInterviewers] = useState<{ empNo: string; name: string; department: string | null; designation: string | null; email: string; level: string }[]>([]);
  useEffect(() => { recruitmentApi.listInterviewers().then((r) => r.success && setInterviewers(r.data)).catch(() => {}); }, []);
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
      else notify.error("We couldn't update the round just now. Please try again.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  const outcome = async (o: "Selected" | "Hold" | "Rejected") => {
    setBusy(true);
    try {
      const res = await recruitmentApi.setRoundOutcome(candidateId, round.roundNumber, o);
      if (res.success) { onPatch(res.candidate); onRefreshStats(); notify.success(`Round ${round.roundNumber}: ${o}.`); }
      else notify.error("We couldn't record the outcome just now. Please try again.");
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
      else notify.error(res.error || "We couldn't send the feedback form just now. Please try again.");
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
            <Combobox
              value={name}
              onChange={(v) => { setName(v); const hit = interviewers.find((i) => i.name === v); if (hit?.email) setEmail(hit.email); }}
              options={interviewers.map((i) => ({ value: i.name, label: i.name, hint: [i.designation, i.department].filter(Boolean).join(" · ") || i.level }))}
              allowCreate
              placeholder="Pick a head, manager or HR person"
              searchPlaceholder="Search people..."
              disabled={busy || disabled}
            />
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
            <Button write size="sm" variant="secondary" onClick={save} disabled={busy || disabled}>Save</Button>
            <Button write size="sm" variant="ghost" onClick={sendFeedback} disabled={busy || disabled} title="Email the feedback form to this interviewer">
              <Send className="w-3 h-3" /> Feedback form
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-border pt-2">
            <Button write size="sm" variant="ghost" className="text-good" onClick={() => outcome("Selected")} disabled={busy || disabled}>
              <Check className="w-3 h-3" /> Clear
            </Button>
            <Button write size="sm" variant="ghost" className="text-crit" onClick={() => outcome("Rejected")} disabled={busy || disabled}>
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
  const { titles: addRoleTitles } = useRoleTitles();
  const [department, setDepartment] = useState("");
  const [source, setSource] = useState("");
  const [andSend, setAndSend] = useState(true);
  const [busy, setBusy] = useState(false);

  const reset = () => { setName(""); setEmail(""); setPosition(""); setDepartment(""); setSource(""); setAndSend(true); };

  const submit = async () => {
    const title = role?.title ?? position.trim();
    if (!name.trim() || !email.trim() || !title) {
      notify.error("Please add name, email and a role.");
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
        if (role) {
          const b = await recruitmentApi.sendRoleBrief(res.candidate.id);
          onCreated(b.success ? b.candidate : res.candidate);
          if (b.success) notify.success("Candidate added and role details sent."); else notify.error(b.error || "Candidate added, but the role details were not sent. Fill the role details and CTC first.");
        } else {
          await recruitmentApi.sendApplicationForm({ candidateId: res.candidate.id });
          const fresh = await recruitmentApi.getCandidate(res.candidate.id);
          onCreated(fresh.success ? fresh.candidate : res.candidate);
          notify.success("Candidate added and application form sent.");
        }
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
      <DialogContent centered elevated className="max-w-md">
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
                <Combobox value={position} onChange={(v) => setPosition(titleCase(v))} allowCreate options={addRoleTitles}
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
            {role ? "Email the role details and tentative CTC now (the application form follows once they accept)" : "Email the interview application form now"}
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
