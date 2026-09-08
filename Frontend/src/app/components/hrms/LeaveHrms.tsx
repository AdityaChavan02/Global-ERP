import { FormEvent, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { DatePicker } from "../ui/date-picker";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Checkbox } from "../ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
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
  OrgLeaveApplicationRow,
} from "../../services/hrmsApi";
import { getCurrentUser, isHr } from "../../utils/auth";
import HolidayCalendarWidget from "./HolidayCalendarWidget";
import ReminderButton from "../reminders/ReminderButton";

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

type StatusVariant = "secondary" | "warning" | "success" | "critical";

const LEAVE_STATUS_VARIANTS: Record<string, StatusVariant> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "critical",
  CANCELLED: "secondary",
};

const COMP_OFF_STATUS_VARIANTS: Record<string, StatusVariant> = {
  PENDING_WORK_APPROVAL: "warning",
  CREDITED: "success",
  USED: "secondary",
  EXPIRED: "critical",
};

const UNIVERSAL_LEAVE_TYPES: LeaveType[] = ["CL", "SL", "EL", "PROBATION", "COMP_OFF"];
const FEMALE_ONLY_LEAVE_TYPES: LeaveType[] = ["PMS", "MATERNITY", "MISCARRIAGE"];
const MALE_ONLY_LEAVE_TYPES: LeaveType[] = ["PATERNITY"];

function leaveTypeOptionsForGender(gender: string | null | undefined): LeaveType[] {
  if (gender === "FEMALE") return [...UNIVERSAL_LEAVE_TYPES, ...FEMALE_ONLY_LEAVE_TYPES];
  if (gender === "MALE") return [...UNIVERSAL_LEAVE_TYPES, ...MALE_ONLY_LEAVE_TYPES];
  return [...UNIVERSAL_LEAVE_TYPES, ...FEMALE_ONLY_LEAVE_TYPES, ...MALE_ONLY_LEAVE_TYPES];
}

const fmt = (d: string) => new Date(d).toLocaleDateString();

export default function LeaveHrms() {
  const empno = getMyEmpno();
  const user = getCurrentUser();
  const hrOrAdmin = isHr(user);

  const [gender, setGender] = useState<string | null>(null);

  const [orgOverview, setOrgOverview] = useState<OrgLeaveOverviewRow[]>([]);
  const [loadingOrgOverview, setLoadingOrgOverview] = useState(true);
  const [orgSearch, setOrgSearch] = useState("");

  const [orgApplications, setOrgApplications] = useState<OrgLeaveApplicationRow[]>([]);
  const [loadingOrgApplications, setLoadingOrgApplications] = useState(true);
  const [orgAppSearch, setOrgAppSearch] = useState("");
  const [orgAppStatusFilter, setOrgAppStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED">("ALL");

  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingMyLeave, setLoadingMyLeave] = useState(true);

  const [credits, setCredits] = useState<CompOffCredit[]>([]);
  const [loadingCredits, setLoadingCredits] = useState(true);

  const [queue, setQueue] = useState<PendingApprovalItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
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

  // Remind-approver state (F3.4)
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [remindMessageFor, setRemindMessageFor] = useState<string | null>(null);
  const [remindMessage, setRemindMessage] = useState("");
  const [remindNotice, setRemindNotice] = useState<{ id: string; text: string; isError: boolean } | null>(null);

  // Approval drawer state (F3.5)
  const [reviewItem, setReviewItem] = useState<PendingApprovalItem | null>(null);
  const [reviewDeciding, setReviewDeciding] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [rejectRemark, setRejectRemark] = useState("");
  const [showRejectRemark, setShowRejectRemark] = useState(false);

  const leaveTypeOptions = leaveTypeOptionsForGender(gender);

  async function loadMyLeave() {
    setLoadingMyLeave(true);
    try {
      const [balanceRes, appsRes] = await Promise.all([hrmsApi.getMyLeaveBalances(), hrmsApi.listMyLeaveApplications()]);
      setBalances(balanceRes.data ?? []);
      setApplications(appsRes.data ?? []);
    } catch {
      // Balances/applications failing to load shouldn't blank the whole page - sections show their own empty state.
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

  async function loadOrgApplications() {
    if (!hrOrAdmin) return;
    setLoadingOrgApplications(true);
    try {
      const res = await hrmsApi.getAllLeaveApplications();
      setOrgApplications(res.data ?? []);
    } catch {
      setOrgApplications([]);
    } finally {
      setLoadingOrgApplications(false);
    }
  }

  async function loadMyGender() {
    if (!empno) return;
    try {
      const emp = await hrmsApi.getEmployee(empno);
      setGender(emp?.gender ?? null);
    } catch {
      setGender(null);
    }
  }

  useEffect(() => {
    loadMyLeave();
    loadCredits();
    loadQueue();
    loadOrgOverview();
    loadOrgApplications();
    loadMyGender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const effectiveLeaveType: LeaveType = leaveTypeOptions.includes(leaveType) ? leaveType : "CL";

  const filteredOrgOverview = orgOverview.filter((row) => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return true;
    return row.name.toLowerCase().includes(q) || row.empNo.toLowerCase().includes(q) || (row.department ?? "").toLowerCase().includes(q);
  });

  const filteredOrgApplications = orgApplications.filter((a) => {
    if (orgAppStatusFilter !== "ALL" && a.status !== orgAppStatusFilter) return false;
    const q = orgAppSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.employeeName.toLowerCase().includes(q) ||
      a.empNo.toLowerCase().includes(q) ||
      (a.department ?? "").toLowerCase().includes(q) ||
      LEAVE_TYPE_LABELS[a.leaveType].toLowerCase().includes(q)
    );
  });

  const availableCredits = credits.filter((c) => c.status === "CREDITED");
  const pmsBalance = balances.find((b) => b.leaveType === "PMS");
  const otherBalances = balances.filter((b) => b.leaveType !== "PMS");

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    if (!startDate || !endDate) {
      setApplyError("Start and end date are required.");
      return;
    }
    if (effectiveLeaveType === "COMP_OFF" && !compOffCreditId) {
      setApplyError("Select which comp-off credit to use.");
      return;
    }
    setApplySubmitting(true);
    setApplyError(null);
    setApplySuccess(null);
    try {
      await hrmsApi.applyForLeave({
        leaveType: effectiveLeaveType,
        startDate,
        endDate,
        halfDay,
        reason: reason || undefined,
        compOffCreditId: effectiveLeaveType === "COMP_OFF" ? compOffCreditId : undefined,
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

  async function handleRemind(applicationId: string) {
    setRemindingId(applicationId);
    setRemindNotice(null);
    try {
      const message = remindMessageFor === applicationId ? remindMessage.trim() || undefined : undefined;
      await hrmsApi.remindLeaveApprover(applicationId, message);
      setRemindNotice({ id: applicationId, text: "Reminder sent.", isError: false });
      setRemindMessageFor(null);
      setRemindMessage("");
    } catch (e) {
      setRemindNotice({ id: applicationId, text: e instanceof Error ? e.message : "Failed to send reminder.", isError: true });
    } finally {
      setRemindingId(null);
    }
  }

  function openReview(item: PendingApprovalItem) {
    setReviewItem(item);
    setReviewError(null);
    setRejectRemark("");
    setShowRejectRemark(false);
  }

  function closeReview() {
    setReviewItem(null);
    setReviewError(null);
    setRejectRemark("");
    setShowRejectRemark(false);
  }

  async function submitReview(decision: "APPROVED" | "REJECTED") {
    if (!reviewItem) return;
    if (decision === "REJECTED" && !rejectRemark.trim()) {
      setShowRejectRemark(true);
      setReviewError("A remark is required to reject.");
      return;
    }
    setReviewDeciding(true);
    setReviewError(null);
    try {
      if (reviewItem.entityType === "LEAVE_APPLICATION") {
        await hrmsApi.decideLeaveApplication(reviewItem.leaveApplication.id, decision, decision === "REJECTED" ? rejectRemark.trim() : undefined);
      } else {
        await hrmsApi.decideCompOffWork(reviewItem.compOffCredit.id, decision, decision === "REJECTED" ? rejectRemark.trim() : undefined);
      }
      closeReview();
      loadQueue();
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : "Failed to record decision.");
    } finally {
      setReviewDeciding(false);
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
          <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const myLeaveContent = (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <Card className="border-border w-full lg:max-w-2xl">
          <CardContent className="pt-6">
            <div className="text-overline text-muted-foreground mb-3">Leave Balances</div>
            {loadingMyLeave && <div className="text-body text-muted-foreground py-4 text-center">Loading...</div>}
            {!loadingMyLeave && balances.length === 0 && (
              <div className="text-body text-muted-foreground py-4 text-center">No leave balances found yet - check with HR.</div>
            )}
            {!loadingMyLeave && balances.length > 0 && (
              <div className="space-y-2.5">
                {pmsBalance && (
                  <div className="flex items-center justify-between rounded-field border border-border p-3.5">
                    <div>
                      <div className="text-body font-medium text-foreground">Monthly Wellness Day</div>
                      <div className="text-caption text-muted-foreground">Available this month</div>
                    </div>
                    <div className="text-page-title font-medium text-foreground">
                      {Math.max(0, pmsBalance.accrued + pmsBalance.carriedForward - pmsBalance.used - pmsBalance.pending)} / {pmsBalance.accrued + pmsBalance.carriedForward}
                    </div>
                  </div>
                )}
                {otherBalances.map((b) => {
                  const left = b.accrued + b.carriedForward - b.used - b.pending;
                  const total = b.accrued + b.carriedForward;
                  return (
                    <div key={b.id} className="flex items-center justify-between rounded-field border border-border p-3.5">
                      <div>
                        <div className="text-body font-medium text-foreground">{LEAVE_TYPE_LABELS[b.leaveType]}</div>
                        {b.pending > 0 && <div className="text-caption text-muted-foreground">{b.pending} pending</div>}
                      </div>
                      <div className="text-page-title font-medium text-foreground">
                        {left} / {total}
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between rounded-field border border-border p-3.5">
                  <div>
                    <div className="text-body font-medium text-foreground">Comp-Off Credits</div>
                    <div className="text-caption text-muted-foreground">Earned from approved weekend work</div>
                  </div>
                  <div className="text-page-title font-medium text-foreground">{loadingCredits ? "..." : availableCredits.length}</div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border w-full lg:max-w-2xl">
          <CardContent className="pt-6">
            <div className="text-overline text-muted-foreground mb-4">Apply for Leave</div>
            <form onSubmit={handleApply} className="space-y-4">
              <div>
                <Label className="mb-1.5">Leave Type</Label>
                <Select value={effectiveLeaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {leaveTypeOptions.map((t) => (
                      <SelectItem key={t} value={t}>
                        {LEAVE_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {effectiveLeaveType === "COMP_OFF" && (
                <div>
                  <Label className="mb-1.5">Comp-Off Credit to Use</Label>
                  <Select value={compOffCreditId} onValueChange={setCompOffCreditId}>
                    <SelectTrigger>
                      <SelectValue placeholder={availableCredits.length ? "Select an earned credit..." : "No credited comp-off days available"} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableCredits.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          Earned {fmt(c.earnedDate)}
                          {c.expiryDate ? ` - expires ${fmt(c.expiryDate)}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="mb-1.5">Start Date</Label>
                  <DatePicker value={startDate || null} onChange={(v) => setStartDate(v ?? "")} className="w-full" />
                </div>
                <div>
                  <Label className="mb-1.5">End Date</Label>
                  <DatePicker value={endDate || null} onChange={(v) => setEndDate(v ?? "")} className="w-full" />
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
                <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{applyError}</div>
              )}
              {applySuccess && (
                <div className="text-body text-good bg-good-soft border border-good/20 rounded-field px-4 py-3">
                  {applySuccess}
                </div>
              )}

              <Button type="submit" disabled={applySubmitting}>
                {applySubmitting ? "Submitting..." : "Submit Application"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <HolidayCalendarWidget />

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-3">
            <div className="text-overline text-muted-foreground">My Applications</div>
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
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingMyLeave && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                  </TableRow>
                )}
                {!loadingMyLeave && filteredApplications.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No applications found.</TableCell>
                  </TableRow>
                )}
                {!loadingMyLeave &&
                  filteredApplications.map((a) => (
                    <TableRow key={a.id} className="hover:bg-muted align-top">
                      <TableCell className="font-medium text-foreground">
                        {LEAVE_TYPE_LABELS[a.leaveType]}
                        {a.halfDay && <span className="text-caption text-muted-foreground"> (half day)</span>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {fmt(a.startDate)}{a.startDate !== a.endDate ? ` - ${fmt(a.endDate)}` : ""}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-xs truncate">{a.reason || "-"}</TableCell>
                      <TableCell>
                        <Badge variant={LEAVE_STATUS_VARIANTS[a.status]}>{a.status}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{fmt(a.appliedAt)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <ReminderButton
                            entityType="LeaveApplication"
                            entityId={a.id}
                            title={`Leave: ${LEAVE_TYPE_LABELS[a.leaveType]} ${fmt(a.startDate)}`}
                          />
                          {a.status === "PENDING" && (
                            <>
                            {remindMessageFor === a.id ? (
                              <div className="flex items-center gap-1.5">
                                <Input
                                  placeholder="Optional message..."
                                  value={remindMessage}
                                  onChange={(e) => setRemindMessage(e.target.value)}
                                  className="h-8 w-48"
                                />
                                <Button size="sm" disabled={remindingId === a.id} onClick={() => handleRemind(a.id)}>
                                  Send
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => { setRemindMessageFor(null); setRemindMessage(""); }}>
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button size="sm" variant="outline" disabled={remindingId === a.id} onClick={() => setRemindMessageFor(a.id)}>
                                Remind approver
                              </Button>
                            )}
                            {remindNotice?.id === a.id && (
                              <div className={`text-caption ${remindNotice.isError ? "text-destructive" : "text-good"}`}>{remindNotice.text}</div>
                            )}
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-3">Approvals Awaiting You</div>
          <p className="text-caption text-muted-foreground mb-4">
            Applications where you are the current approver. You can also approve or reject these directly from your notification inbox.
          </p>
          {queueError && (
            <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3 mb-4">{queueError}</div>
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
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                  </TableRow>
                )}
                {!loadingQueue && queue.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nothing pending your approval.</TableCell>
                  </TableRow>
                )}
                {!loadingQueue &&
                  queue.map((item) => (
                    <TableRow key={item.approvalRequestId} className="hover:bg-muted">
                      <TableCell className="font-medium text-foreground">{item.applicantName}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.entityType === "LEAVE_APPLICATION" ? "Leave" : "Comp-Off Work"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.entityType === "LEAVE_APPLICATION" ? (
                          <>
                            {LEAVE_TYPE_LABELS[item.leaveApplication.leaveType]} · {fmt(item.leaveApplication.startDate)}
                            {item.leaveApplication.startDate !== item.leaveApplication.endDate ? ` - ${fmt(item.leaveApplication.endDate)}` : ""}
                          </>
                        ) : (
                          <>Work on {fmt(item.compOffCredit.earnedDate)}</>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{item.stage}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <ReminderButton
                            entityType={item.entityType === "LEAVE_APPLICATION" ? "LeaveApplication" : "CompOffCredit"}
                            entityId={item.entityType === "LEAVE_APPLICATION" ? item.leaveApplication.id : item.compOffCredit.id}
                            title={`Decide: ${item.applicantName}`}
                          />
                          <Button size="sm" variant="outline" onClick={() => openReview(item)}>
                            Review
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border max-w-2xl">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-4">Request Comp-Off Work Permission</div>
          <p className="text-caption text-muted-foreground mb-4">
            Request permission to work on a Saturday in exchange for a comp-off day. Your manager must approve before the credit is earned.
          </p>
          <form onSubmit={handleRequestCompOff} className="space-y-4">
            <div>
              <Label className="mb-1.5">Work Date (must be a Saturday)</Label>
              <DatePicker value={workDate || null} onChange={(v) => setWorkDate(v ?? "")} className="w-full" />
            </div>
            <div>
              <Label className="mb-1.5">Reason (optional)</Label>
              <Textarea value={workReason} onChange={(e) => setWorkReason(e.target.value)} rows={3} />
            </div>
            {workError && (
              <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{workError}</div>
            )}
            {workSuccess && (
              <div className="text-body text-good bg-good-soft border border-good/20 rounded-field px-4 py-3">
                {workSuccess}
              </div>
            )}
            <Button type="submit" disabled={workSubmitting}>
              {workSubmitting ? "Submitting..." : "Request Permission"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-3">My Comp-Off Credits</div>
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
                    <TableCell colSpan={3} className="text-center text-muted-foreground py-8">Loading...</TableCell>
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
                        <Badge variant={COMP_OFF_STATUS_VARIANTS[c.status]}>{c.status.replace(/_/g, " ")}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{c.expiryDate ? fmt(c.expiryDate) : "-"}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const orgOverviewContent = (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-center justify-between mb-4">
          <div className="text-overline text-muted-foreground">Every Employee's Leave Status</div>
          <Input placeholder="Search by name, EMPNO, or department..." value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} className="w-72" />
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
                <TableHead>Total Left</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Pending</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingOrgOverview && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                </TableRow>
              )}
              {!loadingOrgOverview && filteredOrgOverview.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">No employees found.</TableCell>
                </TableRow>
              )}
              {!loadingOrgOverview &&
                filteredOrgOverview.map((row) => (
                  <TableRow key={row.empNo} className="hover:bg-muted">
                    <TableCell>
                      <div className="font-medium text-foreground">{row.name}</div>
                      <div className="text-caption text-muted-foreground font-mono">{row.empNo}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{row.department ?? "-"}</TableCell>
                    <TableCell className="text-foreground">{row.balances.CL ?? 0}</TableCell>
                    <TableCell className="text-foreground">{row.balances.SL ?? 0}</TableCell>
                    <TableCell className="text-foreground">{row.balances.EL ?? 0}</TableCell>
                    <TableCell className="font-medium text-foreground">{row.totalLeft}</TableCell>
                    <TableCell>
                      {row.onLeaveToday ? (
                        <Badge variant="warning">On Leave Today</Badge>
                      ) : (
                        <Badge variant="success">Available</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{row.pendingApplications > 0 ? row.pendingApplications : "-"}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );

  const orgApplicationsContent = (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="text-overline text-muted-foreground">Every Leave Application</div>
          <div className="flex items-center gap-3">
            <Select value={orgAppStatusFilter} onValueChange={(v) => setOrgAppStatusFilter(v as typeof orgAppStatusFilter)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative w-72">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, EMPNO, department, or type..."
                value={orgAppSearch}
                onChange={(e) => setOrgAppSearch(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Applied</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingOrgApplications && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                </TableRow>
              )}
              {!loadingOrgApplications && filteredOrgApplications.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">No applications found.</TableCell>
                </TableRow>
              )}
              {!loadingOrgApplications &&
                filteredOrgApplications.map((a) => (
                  <TableRow key={a.id} className="hover:bg-muted">
                    <TableCell>
                      <div className="font-medium text-foreground">{a.employeeName}</div>
                      <div className="text-caption text-muted-foreground font-mono">{a.empNo}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{a.department ?? "-"}</TableCell>
                    <TableCell className="text-foreground">
                      {LEAVE_TYPE_LABELS[a.leaveType]}
                      {a.halfDay && <span className="text-caption text-muted-foreground"> (half day)</span>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {fmt(a.startDate)}{a.startDate !== a.endDate ? ` - ${fmt(a.endDate)}` : ""}
                    </TableCell>
                    <TableCell>
                      <Badge variant={LEAVE_STATUS_VARIANTS[a.status]}>{a.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{a.stage ?? "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{fmt(a.appliedAt)}</TableCell>
                    <TableCell className="text-right">
                      <ReminderButton
                        entityType="LeaveApplication"
                        entityId={a.id}
                        title={`Leave: ${a.employeeName} - ${LEAVE_TYPE_LABELS[a.leaveType]} ${fmt(a.startDate)}`}
                      />
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <PageContainer title="Leave & Comp-Off">
      {hrOrAdmin ? (
        <Tabs defaultValue="apply" className="w-full">
          <TabsList>
            <TabsTrigger value="apply">My Leave</TabsTrigger>
            <TabsTrigger value="org">Org Overview</TabsTrigger>
            <TabsTrigger value="applications">Applications</TabsTrigger>
          </TabsList>
          <TabsContent value="apply" className="mt-4">
            {myLeaveContent}
          </TabsContent>
          <TabsContent value="org" className="mt-4">
            {orgOverviewContent}
          </TabsContent>
          <TabsContent value="applications" className="mt-4">
            {orgApplicationsContent}
          </TabsContent>
        </Tabs>
      ) : (
        myLeaveContent
      )}

      <Dialog open={!!reviewItem} onOpenChange={(open) => !open && closeReview()}>
        <DialogContent resizable resizeKey="globalerp.leave.review.width" defaultWidth={460} minWidth={380}>
          {reviewItem && (
            <>
              <DialogHeader>
                <DialogTitle>Review {reviewItem.entityType === "LEAVE_APPLICATION" ? "Leave Application" : "Comp-Off Work Request"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <div className="text-caption text-muted-foreground">Applicant</div>
                  <div className="text-body font-medium text-foreground">{reviewItem.applicantName}</div>
                </div>
                {reviewItem.entityType === "LEAVE_APPLICATION" ? (
                  <>
                    <div>
                      <div className="text-caption text-muted-foreground">Leave Type</div>
                      <div className="text-body text-foreground">{LEAVE_TYPE_LABELS[reviewItem.leaveApplication.leaveType]}</div>
                    </div>
                    <div>
                      <div className="text-caption text-muted-foreground">Dates</div>
                      <div className="text-body text-foreground">
                        {fmt(reviewItem.leaveApplication.startDate)}
                        {reviewItem.leaveApplication.startDate !== reviewItem.leaveApplication.endDate ? ` - ${fmt(reviewItem.leaveApplication.endDate)}` : ""}
                        {reviewItem.leaveApplication.halfDay ? " (half day)" : ""}
                      </div>
                    </div>
                    {reviewItem.leaveApplication.reason && (
                      <div>
                        <div className="text-caption text-muted-foreground">Reason</div>
                        <div className="text-body text-foreground">{reviewItem.leaveApplication.reason}</div>
                      </div>
                    )}
                  </>
                ) : (
                  <div>
                    <div className="text-caption text-muted-foreground">Work Date</div>
                    <div className="text-body text-foreground">{fmt(reviewItem.compOffCredit.earnedDate)}</div>
                  </div>
                )}
                <div>
                  <div className="text-caption text-muted-foreground">Approval Stage</div>
                  <div className="text-body text-foreground">{reviewItem.stage}</div>
                </div>

                {showRejectRemark && (
                  <div>
                    <Label className="mb-1.5">Reason for rejection (required)</Label>
                    <Textarea value={rejectRemark} onChange={(e) => setRejectRemark(e.target.value)} rows={3} />
                  </div>
                )}

                {reviewError && (
                  <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{reviewError}</div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" disabled={reviewDeciding} onClick={() => (showRejectRemark ? submitReview("REJECTED") : setShowRejectRemark(true))}>
                  Reject
                </Button>
                <Button disabled={reviewDeciding} onClick={() => submitReview("APPROVED")}>
                  Approve
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
