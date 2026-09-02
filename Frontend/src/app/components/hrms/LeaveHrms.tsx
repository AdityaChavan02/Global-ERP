import { FormEvent, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Checkbox } from "../ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Search } from "lucide-react";
import {
  hrmsApi,
  LeaveType,
  LEAVE_TYPE_LABELS,
  LeaveBalance,
  LeaveApplication,
  CompOffCredit,
  PendingApprovalItem,
  OrgLeaveOverviewRow,
} from "../../services/hrmsApi";
import { getCurrentUser, isHr } from "../../utils/auth";

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

const LEAVE_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900",
  APPROVED: "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900",
  REJECTED: "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900",
  CANCELLED: "bg-muted text-muted-foreground border-border",
};

const COMP_OFF_STATUS_STYLES: Record<string, string> = {
  PENDING_WORK_APPROVAL: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900",
  CREDITED: "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900",
  USED: "bg-muted text-muted-foreground border-border",
  EXPIRED: "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900",
};

const LEAVE_TYPE_OPTIONS: LeaveType[] = ["CL", "SL", "EL", "COMP_OFF", "MATERNITY", "PATERNITY", "PMS", "MISCARRIAGE", "PROBATION"];

const fmt = (d: string) => new Date(d).toLocaleDateString();

export default function LeaveHrms() {
  const empno = getMyEmpno();
  const user = getCurrentUser();
  const hrOrAdmin = isHr(user);

  const [orgOverview, setOrgOverview] = useState<OrgLeaveOverviewRow[]>([]);
  const [loadingOrgOverview, setLoadingOrgOverview] = useState(true);
  const [orgSearch, setOrgSearch] = useState("");

  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingMyLeave, setLoadingMyLeave] = useState(true);

  const [credits, setCredits] = useState<CompOffCredit[]>([]);
  const [loadingCredits, setLoadingCredits] = useState(true);

  const [queue, setQueue] = useState<PendingApprovalItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [decidingKey, setDecidingKey] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);

  // Apply-for-leave form state
  const [leaveType, setLeaveType] = useState<LeaveType>("CL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [compOffCreditId, setCompOffCreditId] = useState("");
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);

  // Request comp-off work form state
  const [workDate, setWorkDate] = useState("");
  const [workReason, setWorkReason] = useState("");
  const [workSubmitting, setWorkSubmitting] = useState(false);
  const [workError, setWorkError] = useState<string | null>(null);
  const [workSuccess, setWorkSuccess] = useState<string | null>(null);

  async function loadMyLeave() {
    setLoadingMyLeave(true);
    try {
      const [balanceRes, appsRes] = await Promise.all([hrmsApi.getMyLeaveBalances(), hrmsApi.listMyLeaveApplications()]);
      setBalances(balanceRes.data ?? []);
      setApplications(appsRes.data ?? []);
    } catch {
      // Balances/applications failing to load shouldn't blank the whole page — sections show their own empty state.
    } finally {
      setLoadingMyLeave(false);
    }
  }

  async function loadCredits() {
    setLoadingCredits(true);
    try {
      const res = await hrmsApi.listMyCompOffCredits();
      setCredits(res.data ?? []);
    } catch {
      setCredits([]);
    } finally {
      setLoadingCredits(false);
    }
  }

  async function loadQueue() {
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const res = await hrmsApi.listPendingApprovalQueue();
      setQueue(res.data ?? []);
    } catch (e: any) {
      setQueueError(e?.message ?? "Failed to load approval queue.");
    } finally {
      setLoadingQueue(false);
    }
  }

  async function loadOrgOverview() {
    if (!hrOrAdmin) return;
    setLoadingOrgOverview(true);
    try {
      const res = await hrmsApi.getOrgLeaveOverview();
      setOrgOverview(res.data ?? []);
    } catch {
      setOrgOverview([]);
    } finally {
      setLoadingOrgOverview(false);
    }
  }

  useEffect(() => {
    loadMyLeave();
    loadCredits();
    loadQueue();
    loadOrgOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredOrgOverview = orgOverview.filter((row) => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return true;
    return row.name.toLowerCase().includes(q) || row.empNo.toLowerCase().includes(q) || (row.department ?? "").toLowerCase().includes(q);
  });

  const availableCredits = credits.filter((c) => c.status === "CREDITED");

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    if (!startDate || !endDate) {
      setApplyError("Start and end date are required.");
      return;
    }
    if (leaveType === "COMP_OFF" && !compOffCreditId) {
      setApplyError("Select which comp-off credit to use.");
      return;
    }
    setApplySubmitting(true);
    setApplyError(null);
    setApplySuccess(null);
    try {
      await hrmsApi.applyForLeave({
        leaveType,
        startDate,
        endDate,
        halfDay,
        reason: reason || undefined,
        compOffCreditId: leaveType === "COMP_OFF" ? compOffCreditId : undefined,
      });
      setApplySuccess("Leave application submitted.");
      setStartDate("");
      setEndDate("");
      setHalfDay(false);
      setReason("");
      setCompOffCreditId("");
      loadMyLeave();
      loadCredits();
    } catch (e: any) {
      setApplyError(e?.message ?? "Failed to submit leave application.");
    } finally {
      setApplySubmitting(false);
    }
  }

  async function handleRequestCompOff(e: FormEvent) {
    e.preventDefault();
    if (!workDate) {
      setWorkError("Work date is required.");
      return;
    }
    setWorkSubmitting(true);
    setWorkError(null);
    setWorkSuccess(null);
    try {
      await hrmsApi.requestCompOffWork(workDate, workReason || undefined);
      setWorkSuccess("Comp-off work request submitted for your manager's approval.");
      setWorkDate("");
      setWorkReason("");
      loadCredits();
    } catch (e: any) {
      setWorkError(e?.message ?? "Failed to submit comp-off work request.");
    } finally {
      setWorkSubmitting(false);
    }
  }

  async function handleDecide(item: PendingApprovalItem, decision: "APPROVED" | "REJECTED") {
    const key = item.approvalRequestId;
    const reasonInput = decision === "REJECTED" ? window.prompt("Reason for rejection (optional):") ?? undefined : undefined;
    setDecidingKey(key);
    setQueueError(null);
    try {
      if (item.entityType === "LEAVE_APPLICATION") {
        await hrmsApi.decideLeaveApplication(item.leaveApplication.id, decision, reasonInput);
      } else {
        await hrmsApi.decideCompOffWork(item.compOffCredit.id, decision, reasonInput);
      }
      loadQueue();
    } catch (e: any) {
      setQueueError(e?.message ?? "Failed to record decision.");
    } finally {
      setDecidingKey(null);
    }
  }

  const filteredApplications = applications.filter((a) => {
    const q = searchQuery.toLowerCase();
    return (
      LEAVE_TYPE_LABELS[a.leaveType].toLowerCase().includes(q) ||
      a.status.toLowerCase().includes(q) ||
      (a.reason || "").toLowerCase().includes(q)
    );
  });

  if (!empno) {
    return (
      <PageContainer title="Leave &amp; Comp-Off">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Leave & Comp-Off">
      <Tabs defaultValue="apply" className="w-full">
        <TabsList>
          <TabsTrigger value="apply">My Leave</TabsTrigger>
          <TabsTrigger value="compoff">Comp-Off</TabsTrigger>
          <TabsTrigger value="approvals">
            Approvals
            {queue.length > 0 && (
              <Badge className="ml-1.5 h-4 min-w-4 px-1 flex items-center justify-center text-caption bg-red-500 text-primary-foreground border-0">
                {queue.length}
              </Badge>
            )}
          </TabsTrigger>
          {hrOrAdmin && <TabsTrigger value="org">Org Overview</TabsTrigger>}
        </TabsList>

        {/* ── Org Overview (HR/Admin, org-level report, no individual
             self-service data) ─────────────────────────────────── */}
        {hrOrAdmin && (
          <TabsContent value="org" className="mt-4">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Every Employee's Leave Status</div>
                  <Input placeholder="Search by name, EMPNO, or department…" value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} className="w-72" />
                </div>
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>CL</TableHead>
                        <TableHead>SL</TableHead>
                        <TableHead>EL</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Pending</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingOrgOverview && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                        </TableRow>
                      )}
                      {!loadingOrgOverview && filteredOrgOverview.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No employees found.</TableCell>
                        </TableRow>
                      )}
                      {!loadingOrgOverview &&
                        filteredOrgOverview.map((row) => (
                          <TableRow key={row.empNo} className="hover:bg-muted">
                            <TableCell>
                              <div className="font-medium text-foreground">{row.name}</div>
                              <div className="text-xs text-muted-foreground font-mono">{row.empNo}</div>
                            </TableCell>
                            <TableCell className="text-muted-foreground">{row.department ?? "—"}</TableCell>
                            <TableCell className="text-foreground">{row.balances.CL ?? 0}</TableCell>
                            <TableCell className="text-foreground">{row.balances.SL ?? 0}</TableCell>
                            <TableCell className="text-foreground">{row.balances.EL ?? 0}</TableCell>
                            <TableCell>
                              {row.onLeaveToday ? (
                                <Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900">On Leave Today</Badge>
                              ) : (
                                <Badge variant="outline" className="bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900">Available</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{row.pendingApplications > 0 ? row.pendingApplications : "—"}</TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* ── My Leave ─────────────────────────────────────────── */}
        <TabsContent value="apply" className="space-y-6 mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Leave Balances</div>
              {loadingMyLeave && <div className="text-sm text-muted-foreground py-4 text-center">Loading…</div>}
              {!loadingMyLeave && balances.length === 0 && (
                <div className="text-sm text-muted-foreground py-4 text-center">No leave balances found yet — check with HR.</div>
              )}
              {!loadingMyLeave && balances.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {balances.map((b) => {
                    const available = b.accrued + b.carriedForward - b.used - b.pending;
                    return (
                      <div key={b.id} className="rounded-lg border border-border p-3">
                        <div className="text-xs text-muted-foreground">{LEAVE_TYPE_LABELS[b.leaveType]}</div>
                        <div className="text-xl font-semibold text-foreground">{available}</div>
                        <div className="text-caption text-muted-foreground mt-1">
                          {b.pending > 0 ? `${b.pending} pending` : "days available"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-border max-w-2xl">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Apply for Leave</div>
              <form onSubmit={handleApply} className="space-y-4">
                <div>
                  <Label className="mb-1.5">Leave Type</Label>
                  <Select value={leaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LEAVE_TYPE_OPTIONS.map((t) => (
                        <SelectItem key={t} value={t}>
                          {LEAVE_TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {leaveType === "COMP_OFF" && (
                  <div>
                    <Label className="mb-1.5">Comp-Off Credit to Use</Label>
                    <Select value={compOffCreditId} onValueChange={setCompOffCreditId}>
                      <SelectTrigger>
                        <SelectValue placeholder={availableCredits.length ? "Select an earned credit…" : "No credited comp-off days available"} />
                      </SelectTrigger>
                      <SelectContent>
                        {availableCredits.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            Earned {fmt(c.earnedDate)}
                            {c.expiryDate ? ` — expires ${fmt(c.expiryDate)}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="mb-1.5">Start Date</Label>
                    <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="mb-1.5">End Date</Label>
                    <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Checkbox id="halfDay" checked={halfDay} onCheckedChange={(v) => setHalfDay(v === true)} />
                  <Label htmlFor="halfDay" className="font-normal">Half day (start and end date must match)</Label>
                </div>

                <div>
                  <Label className="mb-1.5">Reason (optional)</Label>
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
                </div>

                {applyError && (
                  <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">{applyError}</div>
                )}
                {applySuccess && (
                  <div className="text-sm text-green-700 dark:text-green-400 bg-green-100/60 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg px-4 py-3">
                    {applySuccess}
                  </div>
                )}

                <Button type="submit" disabled={applySubmitting}>
                  {applySubmitting ? "Submitting…" : "Submit Application"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">My Applications</div>
                <div className="relative sm:max-w-xs w-full">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search applications..."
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
                      <TableHead>Type</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Applied</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingMyLeave && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                      </TableRow>
                    )}
                    {!loadingMyLeave && filteredApplications.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">No applications found.</TableCell>
                      </TableRow>
                    )}
                    {!loadingMyLeave &&
                      filteredApplications.map((a) => (
                        <TableRow key={a.id} className="hover:bg-muted">
                          <TableCell className="font-medium text-foreground">
                            {LEAVE_TYPE_LABELS[a.leaveType]}
                            {a.halfDay && <span className="text-xs text-muted-foreground"> (half day)</span>}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {fmt(a.startDate)}{a.startDate !== a.endDate ? ` – ${fmt(a.endDate)}` : ""}
                          </TableCell>
                          <TableCell className="text-muted-foreground max-w-xs truncate">{a.reason || "—"}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={LEAVE_STATUS_STYLES[a.status]}>{a.status}</Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{fmt(a.appliedAt)}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Comp-Off ─────────────────────────────────────────── */}
        <TabsContent value="compoff" className="space-y-6 mt-4">
          <Card className="border-border max-w-2xl">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Request Comp-Off Work Permission</div>
              <p className="text-xs text-muted-foreground mb-4">
                Request permission to work on a Saturday in exchange for a comp-off day. Your manager must approve before the credit is earned.
              </p>
              <form onSubmit={handleRequestCompOff} className="space-y-4">
                <div>
                  <Label className="mb-1.5">Work Date (must be a Saturday)</Label>
                  <Input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} required />
                </div>
                <div>
                  <Label className="mb-1.5">Reason (optional)</Label>
                  <Textarea value={workReason} onChange={(e) => setWorkReason(e.target.value)} rows={3} />
                </div>
                {workError && (
                  <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">{workError}</div>
                )}
                {workSuccess && (
                  <div className="text-sm text-green-700 dark:text-green-400 bg-green-100/60 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg px-4 py-3">
                    {workSuccess}
                  </div>
                )}
                <Button type="submit" disabled={workSubmitting}>
                  {workSubmitting ? "Submitting…" : "Request Permission"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">My Comp-Off Credits</div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Earned Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Expires</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingCredits && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                      </TableRow>
                    )}
                    {!loadingCredits && credits.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground py-8">No comp-off credits yet.</TableCell>
                      </TableRow>
                    )}
                    {!loadingCredits &&
                      credits.map((c) => (
                        <TableRow key={c.id} className="hover:bg-muted">
                          <TableCell className="text-foreground">{fmt(c.earnedDate)}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={COMP_OFF_STATUS_STYLES[c.status]}>{c.status.replace(/_/g, " ")}</Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{c.expiryDate ? fmt(c.expiryDate) : "—"}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Approvals ────────────────────────────────────────── */}
        <TabsContent value="approvals" className="mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Pending My Approval</div>
              {queueError && (
                <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mb-4">{queueError}</div>
              )}
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Applicant</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Detail</TableHead>
                      <TableHead>Stage</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingQueue && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                      </TableRow>
                    )}
                    {!loadingQueue && queue.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nothing pending your approval.</TableCell>
                      </TableRow>
                    )}
                    {!loadingQueue &&
                      queue.map((item) => {
                        const busy = decidingKey === item.approvalRequestId;
                        return (
                          <TableRow key={item.approvalRequestId} className="hover:bg-muted">
                            <TableCell className="font-medium text-foreground">{item.applicantName}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {item.entityType === "LEAVE_APPLICATION" ? "Leave" : "Comp-Off Work"}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {item.entityType === "LEAVE_APPLICATION" ? (
                                <>
                                  {LEAVE_TYPE_LABELS[item.leaveApplication.leaveType]} · {fmt(item.leaveApplication.startDate)}
                                  {item.leaveApplication.startDate !== item.leaveApplication.endDate ? ` – ${fmt(item.leaveApplication.endDate)}` : ""}
                                </>
                              ) : (
                                <>Work on {fmt(item.compOffCredit.earnedDate)}</>
                              )}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{item.stage}</TableCell>
                            <TableCell className="text-right space-x-2">
                              <Button size="sm" disabled={busy} onClick={() => handleDecide(item, "APPROVED")}>
                                Approve
                              </Button>
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => handleDecide(item, "REJECTED")}>
                                Reject
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
