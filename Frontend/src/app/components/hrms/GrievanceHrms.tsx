import { useIsMobile } from "../ui/use-mobile";
import { InsightsSection } from "../ui/insights-section";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { SentActions } from "../ui/sent-actions";
import { WriteButton } from "../ui/view-only";
import { FormEvent, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { StatCard } from "../ui/stat-card";
import { Search, Paperclip, X, Loader2 } from "lucide-react";
import { hrmsApi, Grievance, GrievanceStatus, HrmsEmployee } from "../../services/hrmsApi";
import { uploadFile as uploadFileToR2 } from "../../utils/supabaseStorage";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";
import { useMyHrPortal } from "../../hooks/useMyHrPortal";

const ISSUE_TYPES = [
  "Harassment or misconduct",
  "My personal data (see, correct or remove).",
  "Payroll or benefits",
  "Workplace or facilities",
  "Manager or team",
  "Policy or process",
  "IT or access",
  "Other",
];

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

type StatusVariant = "secondary" | "warning" | "success" | "critical" | "outline";
const STATUS_VARIANTS: Record<GrievanceStatus, StatusVariant> = {
  OPEN: "warning",
  ASSIGNED: "outline",
  IN_PROGRESS: "secondary",
  RESOLVED: "success",
  CLOSED: "secondary",
};

const HR_NEXT_STATUSES: Record<GrievanceStatus, GrievanceStatus[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  ASSIGNED: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["RESOLVED", "CLOSED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: [],
};

// F7: the assignee works the issue but doesn't close it - that stays HR's
// final call once it "flows back to HR".
const ASSIGNEE_NEXT_STATUSES: Record<GrievanceStatus, GrievanceStatus[]> = {
  OPEN: [],
  ASSIGNED: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: [],
  CLOSED: [],
};

function fmt(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB");
}

function isOverdue(g: Grievance): boolean {
  return (g.status === "OPEN" || g.status === "ASSIGNED" || g.status === "IN_PROGRESS") && new Date(g.slaDeadline) < new Date();
}

/** Shared right-drawer for both HR's queue and an assignee's own "Assigned
 * to Me" view - mode controls which actions are offered. */
function GrievanceDrawer({
  item,
  mode,
  onClose,
  onChanged,
}: {
  item: Grievance | null;
  mode: "HR" | "ASSIGNEE";
  onClose: () => void;
  onChanged: () => void;
}) {
  const [resolution, setResolution] = useState("");
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<GrievanceStatus | "">("");

  const [assigneeQuery, setAssigneeQuery] = useState("");
  const [assigneeResults, setAssigneeResults] = useState<HrmsEmployee[]>([]);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    setResolution("");
    setNextStatus("");
    setError(null);
    setAssigneeQuery("");
  }, [item?.id]);

  useEffect(() => {
    if (mode !== "HR") return;
    const q = assigneeQuery.trim();
    if (q.length < 2) {
      setAssigneeResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await hrmsApi.listEmployees({ search: q, limit: 8 });
        setAssigneeResults(res.data ?? []);
      } catch {
        setAssigneeResults([]);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [assigneeQuery, mode]);

  if (!item) return null;
  const nextOptions = mode === "HR" ? HR_NEXT_STATUSES[item.status] : ASSIGNEE_NEXT_STATUSES[item.status];

  async function handleTransition(status: GrievanceStatus) {
    if ((status === "RESOLVED" || status === "CLOSED") && !resolution.trim() && !item!.resolution) {
      setError("Add a resolution note before resolving or closing this issue.");
      return;
    }
    setUpdating(true);
    setError(null);
    try {
      await hrmsApi.updateGrievanceStatus(item!.id, status, resolution.trim() || undefined);
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't update status just now. Please try again.");
    } finally {
      setUpdating(false);
    }
  }

  async function handleAssign(emp: HrmsEmployee) {
    setAssigning(true);
    setError(null);
    try {
      await hrmsApi.assignGrievance(item!.id, emp.EMPNO);
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't assign issue.");
    } finally {
      setAssigning(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent resizable resizeKey="global-erp.grievance.width" defaultWidth={460} minWidth={380}>
        <DialogHeader><DialogTitle>{item.subject}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant={STATUS_VARIANTS[item.status]}>{item.status.replace("_", " ")}</Badge>
            {isOverdue(item) && <Badge variant="critical">Overdue</Badge>}
          </div>
          <div>
            <div className="text-caption text-muted-foreground">Raised By</div>
            <div className="text-body font-medium text-foreground">{item.employee?.name ?? item.employeeId}</div>
          </div>
          {item.category && (
            <div>
              <div className="text-caption text-muted-foreground">Type</div>
              <div className="text-body text-foreground">{item.category}</div>
            </div>
          )}
          <div>
            <div className="text-caption text-muted-foreground">Description</div>
            <div className="text-body text-foreground whitespace-pre-line">{item.description}</div>
          </div>
          {item.attachmentUrls?.length > 0 && (
            <div>
              <div className="text-caption text-muted-foreground">Attachments</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {item.attachmentUrls.map((url, i) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-field bg-muted px-2 py-1 text-caption text-primary hover:underline"
                  >
                    <Paperclip className="h-3 w-3" /> File {i + 1}
                  </a>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-caption text-muted-foreground">Deadline</div>
              <div className="text-body text-foreground">{fmt(item.slaDeadline)}</div>
            </div>
            <div>
              <div className="text-caption text-muted-foreground">Assignee</div>
              <div className="text-body text-foreground">{item.assignee?.name ?? "Unassigned"}</div>
            </div>
          </div>
          {item.resolution && (
            <div>
              <div className="text-caption text-muted-foreground">Resolution</div>
              <div className="text-body text-foreground">{item.resolution}</div>
            </div>
          )}

          {mode === "HR" && item.status !== "RESOLVED" && item.status !== "CLOSED" && (
            <div>
              <Label className="mb-1.5">Assign To</Label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search name or EMPNO..."
                  value={assigneeQuery}
                  onChange={(e) => setAssigneeQuery(e.target.value)}
                  className="pl-8"
                  disabled={assigning}
                />
                {assigneeResults.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-popover border border-border rounded-field shadow-md max-h-48 overflow-y-auto">
                    {assigneeResults.map((emp) => (
                      <WriteButton key={emp.EMPNO} onClick={() => handleAssign(emp)} className="w-full text-left px-3 py-2 text-body hover:bg-muted transition-colors flex items-center justify-between gap-2">
                        <span className="text-foreground truncate">{emp.name}</span>
                        <span className="text-caption text-muted-foreground font-mono shrink-0">{emp.EMPNO}</span>
                      </WriteButton>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {nextOptions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border">
              <Label>Change status</Label>
              <Select value={nextStatus} onValueChange={(v) => { setNextStatus(v as GrievanceStatus); setError(null); }}>
                <SelectTrigger aria-label="Change status"><SelectValue placeholder="Choose a status" /></SelectTrigger>
                <SelectContent>
                  {nextOptions.map((next) => <SelectItem key={next} value={next}>{next.charAt(0) + next.slice(1).toLowerCase().replace("_", " ")}</SelectItem>)}
                </SelectContent>
              </Select>
              <Textarea
                placeholder="Resolution note (needed to resolve or close)..."
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                rows={3}
              />
              <Button write={mode === "HR"} className="w-full" disabled={updating || !nextStatus} onClick={() => nextStatus && handleTransition(nextStatus)}>
                {updating ? "Saving..." : "Save"}
              </Button>
            </div>
          )}

          {error && (
            <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{error}</div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function GrievanceHrms() {
  const phone = useIsMobile();
  const [anonymous, setAnonymous] = useState(false);
  const [raising, setRaising] = useState(false);
  const empno = getMyEmpno();

  const inMyHrPortal = useMyHrPortal();
  const isHrUser = worksFor(getCurrentUser(), "grievance") && !inMyHrPortal;

  const [myGrievances, setMyGrievances] = useState<Grievance[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingMine, setLoadingMine] = useState(true);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [attachments, setAttachments] = useState<{ name: string; url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const [assignedToMe, setAssignedToMe] = useState<Grievance[]>([]);
  const [loadingAssigned, setLoadingAssigned] = useState(true);

  const [queue, setQueue] = useState<Grievance[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [statusFilter, setStatusFilter] = useState<GrievanceStatus | "ALL">("ALL");

  // Metric tiles above the queue - independent of the queue's own status
  // filter, so they always read the true totals.
  const [allIssues, setAllIssues] = useState<Grievance[]>([]);

  const [drawerItem, setDrawerItem] = useState<Grievance | null>(null);
  const [drawerMode, setDrawerMode] = useState<"HR" | "ASSIGNEE">("ASSIGNEE");

  async function loadMine() {
    setLoadingMine((v) => v);
    try {
      const res = await hrmsApi.listMyGrievances();
      setMyGrievances(res.data ?? []);
    } catch {
      setMyGrievances([]);
    } finally {
      setLoadingMine(false);
    }
  }

  async function loadAssignedToMe() {
    setLoadingAssigned((v) => v);
    try {
      const res = await hrmsApi.listGrievancesAssignedToMe();
      setAssignedToMe(res.data ?? []);
    } catch {
      setAssignedToMe([]);
    } finally {
      setLoadingAssigned(false);
    }
  }

  async function loadQueue() {
    if (!isHrUser) return;
    setLoadingQueue((v) => v);
    try {
      const res = await hrmsApi.listAllGrievances(statusFilter === "ALL" ? undefined : statusFilter);
      setQueue(res.data ?? []);
    } catch {
      setQueue([]);
    } finally {
      setLoadingQueue(false);
    }
  }

  async function loadMetrics() {
    if (!isHrUser) return;
    try {
      const res = await hrmsApi.listAllGrievances();
      setAllIssues(res.data ?? []);
    } catch {
      setAllIssues([]);
    }
  }

  useEffect(() => {
    // Issue Management (HR Portal) is queue + metrics only; the personal
    // sections below only render outside it, at /hrms/my-grievance.
    if (!isHrUser) {
      loadMine();
      loadAssignedToMe();
    }
    loadMetrics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLiveRefresh(() => {
    // Issue Management (HR Portal) is queue + metrics only; the personal
    // sections below only render outside it, at /hrms/my-grievance.
    if (!isHrUser) {
      loadMine();
      loadAssignedToMe();
    }
    loadMetrics();
  });

  useEffect(() => {
    loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);
  useLiveRefresh(() => {
    loadQueue();
  });

  function handleDrawerChanged() {
    loadMine();
    loadAssignedToMe();
    loadQueue();
    loadMetrics();
  }

  async function handleAttach(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded = await Promise.all(
        Array.from(files).slice(0, 10).map(async (f) => {
          const { downloadURL } = await uploadFileToR2(f, "grievances");
          return { name: f.name, url: downloadURL };
        }),
      );
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 10));
    } catch {
      setSubmitError("A file could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setSubmitError("Please add subject and description.");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);
    try {
      await hrmsApi.submitGrievance(subject.trim(), description.trim(), {
        category: category || undefined,
        attachmentUrls: attachments.map((a) => a.url),
        anonymous,
      });
      setSubmitSuccess("Your issue has been submitted to HR.");
      setSubject("");
      setDescription("");
      setCategory("");
      setAttachments([]);
      loadMine();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "We couldn't submit issue just now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredGrievances = myGrievances.filter((g) => {
    const q = searchQuery.toLowerCase();
    return (
      g.subject.toLowerCase().includes(q) ||
      g.status.toLowerCase().replace("_", " ").includes(q) ||
      (g.resolution || "").toLowerCase().includes(q)
    );
  });

  const openIssues = allIssues.filter((g) => g.status !== "RESOLVED" && g.status !== "CLOSED");
  const overdueIssues = openIssues.filter((g) => isOverdue(g));
  const resolvedIssues = allIssues.filter((g) => g.status === "RESOLVED" || g.status === "CLOSED");

  if (!empno) {
    return (
      <PageContainer title="Raise an Issue">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const personalContent = (
    <div className="space-y-6">
      <div className="grid items-stretch gap-6 @3xl:grid-cols-[2fr_3fr]">
      {/* Phone: the list comes first; the form opens from one button. */}
      {phone && !raising && <Button className="w-full" onClick={() => setRaising(true)}>Raise an issue</Button>}
      <Card className={`border-border h-full ${phone && !raising ? "hidden" : ""}`}>

        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-4">Raise an Issue</div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label className="mb-1.5">Subject</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} required />
            </div>
            <div>
              <Label className="mb-1.5">Issue type</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue placeholder="Choose a type" /></SelectTrigger>
                <SelectContent>
                  {ISSUE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5">Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} required />
            </div>
            <div>
              <Label className="mb-1.5">Proof / attachments <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-field border border-border px-3 py-1.5 text-caption font-medium text-foreground transition-colors hover:bg-muted">
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
                {uploading ? "Uploading..." : "Attach files"}
                <input type="file" multiple className="hidden" onChange={(e) => { handleAttach(e.target.files); e.target.value = ""; }} />
              </label>
              {attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {attachments.map((a, i) => (
                    <span key={a.url} className="inline-flex items-center gap-1 rounded-field bg-muted px-2 py-1 text-caption text-foreground">
                      <span className="max-w-[160px] truncate">{a.name}</span>
                      <button type="button" onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))} aria-label={`Remove ${a.name}`}>
                        <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            {submitError && (
              <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{submitError}</div>
            )}
            {submitSuccess && (
              <div className="text-body text-good bg-good-soft border border-good/20 rounded-field px-4 py-3">
                {submitSuccess}
              </div>
            )}
            <label className="flex items-start gap-2 text-caption text-muted-foreground">
              <input type="checkbox" className="mt-0.5" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              <span><span className="font-semibold text-foreground">Raise without my name.</span> Only HR and senior management will know it was you.</span>
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={submitting || uploading}>{submitting ? "Sending..." : "Send"}</Button>
              {phone && <Button type="button" variant="ghost" onClick={() => setRaising(false)}>Close</Button>}
            </div>

          </form>
        </CardContent>
      </Card>

      <Card className="border-border h-full">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-3">
            <div className="text-overline text-muted-foreground">My Issues</div>
            <div className="relative sm:max-w-xs w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search issues..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Raised</TableHead>
                  <TableHead>Resolution</TableHead>
                  <TableHead aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingMine && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                  </TableRow>
                )}
                {!loadingMine && filteredGrievances.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">No issues found.</TableCell>
                  </TableRow>
                )}
                {!loadingMine &&
                  filteredGrievances.map((g) => (
                    <TableRow key={g.id} className="hover:bg-muted">
                      <TableCell className="font-medium text-foreground">
                        {g.subject}
                        {g.attachmentUrls?.length > 0 && (
                          <Paperclip className="ml-1.5 inline h-3 w-3 text-muted-foreground" />
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{g.category || "-"}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANTS[g.status]}>{g.status.replace("_", " ")}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{fmt(g.createdAt)}</TableCell>
                      <TableCell className="text-muted-foreground max-w-xs truncate">{g.resolution || "-"}</TableCell>
                      <TableCell className="text-right">
                        {g.status === "OPEN" && (
                          <SentActions kind="issue" id={g.id} what="issue" onDone={loadMine}
                            fields={[{ name: "subject", label: "Subject", value: g.subject }, { name: "description", label: "What happened", value: g.description, type: "long" }]} />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      </div>

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-3">Issues Assigned To Me</div>
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Raised By</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingAssigned && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                )}
                {!loadingAssigned && assignedToMe.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">All caught up. Nothing assigned to you.</TableCell></TableRow>
                )}
                {!loadingAssigned && assignedToMe.map((g) => (
                  <TableRow key={g.id} className="hover:bg-muted">
                    <TableCell className="font-medium text-foreground">{g.subject}</TableCell>
                    <TableCell className="text-muted-foreground">{g.employee?.name ?? g.employeeId}</TableCell>
                    <TableCell><Badge variant={STATUS_VARIANTS[g.status]}>{g.status.replace("_", " ")}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">
                      {fmt(g.slaDeadline)}
                      {isOverdue(g) && <span className="text-destructive font-medium"> (Overdue)</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => { setDrawerItem(g); setDrawerMode("ASSIGNEE"); }}>
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const issueManagementContent = (
    <div className="space-y-6">
      <InsightsSection id="grievance">
        <div className="grid gap-4 @md:grid-cols-3">
          <StatCard label="Open issues" value={openIssues.length} tone="primary" hint="Not yet resolved" />
          <StatCard label="Overdue" value={overdueIssues.length} tone={overdueIssues.length > 0 ? "crit" : "good"} hint="Past their SLA deadline" />
          <StatCard label="Resolved" value={resolvedIssues.length} tone="good" hint="Resolved or closed" />
        </div>
      </InsightsSection>

      <Card>
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground">Issue Queue</div>
          <div className="mb-4 mt-3">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as GrievanceStatus | "ALL")}>
              <SelectTrigger aria-label="Show issues" className="h-11 w-full md:w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(["ALL", "OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const).map((s2) => (
                  <SelectItem key={s2} value={s2}>{s2 === "ALL" ? "All issues" : s2.replace("_", " ").charAt(0) + s2.replace("_", " ").slice(1).toLowerCase()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Raised By</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Deadline</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingQueue && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                )}
                {!loadingQueue && queue.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No issues in this view.</TableCell></TableRow>
                )}
                {!loadingQueue && queue.map((g) => (
                  <TableRow key={g.id} className="hover:bg-muted cursor-pointer" onClick={() => { setDrawerItem(g); setDrawerMode("HR"); }}>
                    <TableCell className="font-medium text-foreground">{g.subject}</TableCell>
                    <TableCell className="text-muted-foreground">{g.employee?.name ?? g.employeeId}</TableCell>
                    <TableCell className="text-muted-foreground">{g.assignee?.name ?? "-"}</TableCell>
                    <TableCell><Badge variant={STATUS_VARIANTS[g.status]}>{g.status.replace("_", " ")}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">
                      {fmt(g.slaDeadline)}
                      {isOverdue(g) && <span className="text-destructive font-medium"> (Overdue)</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <PageContainer title={isHrUser ? "Issue Management" : "Raise an Issue"}>
      {isHrUser ? issueManagementContent : personalContent}

      <GrievanceDrawer item={drawerItem} mode={drawerMode} onClose={() => setDrawerItem(null)} onChanged={handleDrawerChanged} />
    </PageContainer>
  );
}
