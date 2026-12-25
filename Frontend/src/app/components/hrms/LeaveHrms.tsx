import { notify } from "../ui/notify";
import { FormEvent, useEffect, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { SentActions } from "../ui/sent-actions";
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
import { Pencil, Search, BellRing, Check, X, Eye } from "lucide-react";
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
  AttendanceRegularisation,
} from "../../services/hrmsApi";
import { getCurrentUser, isHr, hasArea, managesArea, worksFor } from "../../utils/auth";
import { useMyHrPortal } from "../../hooks/useMyHrPortal";
import HolidayCalendarWidget from "./HolidayCalendarWidget";
import ReminderButton from "../reminders/ReminderButton";
import { RegulariseDrawer } from "./RegulariseDrawer";
import LeaveManagementHrms from "./LeaveManagementHrms";
import { GridTable } from "../ui/grid-table";
import type { ColumnDef } from "@tanstack/react-table";
import HrApplyLeaveDialog from "./HrApplyLeaveDialog";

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


// One paid kind of leave, earned leave (stored as "CL"), 1 day a month; and unpaid leave.
const UNIVERSAL_LEAVE_TYPES: LeaveType[] = ["CL", "UNPAID"];
const FEMALE_ONLY_LEAVE_TYPES: LeaveType[] = [];
const MALE_ONLY_LEAVE_TYPES: LeaveType[] = [];

function leaveTypeOptionsForGender(gender: string | null | undefined): LeaveType[] {
  if (gender === "FEMALE") return [...UNIVERSAL_LEAVE_TYPES, ...FEMALE_ONLY_LEAVE_TYPES];
  if (gender === "MALE") return [...UNIVERSAL_LEAVE_TYPES, ...MALE_ONLY_LEAVE_TYPES];
  return [...UNIVERSAL_LEAVE_TYPES, ...FEMALE_ONLY_LEAVE_TYPES, ...MALE_ONLY_LEAVE_TYPES];
}

const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB");

import { useIsMobile } from "../ui/use-mobile";
import { Hint } from "../ui/hint";

export default function LeaveHrms() {

  const empno = getMyEmpno();
  const user = getCurrentUser();
  const inMyHrPortal = useMyHrPortal();
  const phone = useIsMobile();

  // Leave Management is for HR (everyone) and department heads (their own people); My Leave stays personal.
  const hrOrAdmin = hasArea(user, "leave") && !inMyHrPortal;
  const wholeCompany = worksFor(user, "leave");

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
  const [regularisations, setRegularisations] = useState<AttendanceRegularisation[]>([]);
  const [editReg, setEditReg] = useState<{ id: string; in: string; out: string } | null>(null);
  const hm = (v?: string | null) => (v ? new Date(v).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "");
  const [regulariseOpen, setRegulariseOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingMyLeave, setLoadingMyLeave] = useState(true);

  const [credits, setCredits] = useState<CompOffCredit[]>([]);
  const [loadingCredits, setLoadingCredits] = useState(true);

  const [queue, setQueue] = useState<PendingApprovalItem[]>([]);
  const [pendingRegs, setPendingRegs] = useState<AttendanceRegularisation[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);

  // Apply-for-leave form state
  const [leaveType, setLeaveType] = useState<LeaveType>("CL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [halfDay, setHalfDay] = useState(false);
  const [hrApplyOpen, setHrApplyOpen] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState<"FIRST" | "SECOND">("FIRST");
  const [reason, setReason] = useState("");
  const [compOffCreditId, setCompOffCreditId] = useState("");
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);

  // Request comp-off work form state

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

  // Comp-off is handled as arrears now, so it is not something to apply for.
  const leaveTypeOptions = leaveTypeOptionsForGender(gender).filter((t): boolean => t !== "COMP_OFF");
  const [arrears, setArrears] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/attendance/me/arrears", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((j) => setArrears(j?.data?.available ?? 0))
      .catch(() => setArrears(null));
  }, []);
  useLiveRefresh(() => {
    fetch("/api/attendance/me/arrears", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((j) => setArrears(j?.data?.available ?? 0))
      .catch(() => setArrears(null));
  });


  async function loadMyLeave() {
    setLoadingMyLeave((v) => v);
    try {
      const [balanceRes, appsRes, regRes] = await Promise.all([
        hrmsApi.getMyLeaveBalances(),
        hrmsApi.listMyLeaveApplications(),
        hrmsApi.listMyRegularisations().catch(() => ({ data: [] as AttendanceRegularisation[] })),
      ]);
      setBalances(balanceRes.data ?? []);
      setApplications(appsRes.data ?? []);
      setRegularisations(regRes.data ?? []);
    } catch {
      // Balances/applications failing to load shouldn't blank the whole page - sections show their own empty state.
    } finally {
      setLoadingMyLeave(false);
    }
  }

  async function loadCredits() {
    setLoadingCredits((v) => v);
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
    setQueueError(null);
    try {
      const [qRes, rRes] = await Promise.all([
        hrmsApi.listPendingApprovalQueue(),
        hrmsApi.listPendingRegularisations(),
      ]);
      setQueue(qRes.data ?? []);
      setPendingRegs(rRes.data ?? []);
    } catch (e: any) {
      setQueueError(e?.message ?? "We couldn't load approval queue just now. Please try again in a moment.");
    } finally {
      setLoadingQueue(false);
    }
  }

  async function loadOrgOverview() {
    if (!hrOrAdmin) return;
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
    // The HR Portal view is a pure oversight page (Org Overview + Every
    // Application) - it never renders myLeaveContent, so skip the personal
    // apply-for-leave data.
    if (!hrOrAdmin) {
      loadMyLeave();
      loadCredits();
      loadMyGender();
    }
    // HR needs the approvals queue on its own page too.
    loadQueue();
    loadOrgOverview();
    loadOrgApplications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLiveRefresh(() => {
    // The HR Portal view is a pure oversight page (Org Overview + Every
    // Application) - it never renders myLeaveContent, so skip the personal
    // apply-for-leave data.
    if (!hrOrAdmin) {
      loadMyLeave();
      loadCredits();
      loadMyGender();
    }
    // HR needs the approvals queue on its own page too.
    loadQueue();
    loadOrgOverview();
    loadOrgApplications();
  });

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
  const pmsBalance = undefined as (typeof balances)[number] | undefined; // earned leave is the only kind
  const saveRegTimes = async () => {
    if (!editReg) return;
    try { await hrmsApi.editRegularisation(editReg.id, editReg.in, editReg.out); setEditReg(null); notify.success("Time changed. The person has been told."); await loadQueue(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
  };
  const otherBalances = balances.filter((b) => b.leaveType === "CL");

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    if (!startDate || !endDate) {
      setApplyError("Please add start and end date.");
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
      const applied = await hrmsApi.applyForLeave({
        leaveType: effectiveLeaveType,
        startDate,
        endDate,
        halfDay,
        halfDaySession: halfDay ? halfDaySession : undefined,
        reason: reason || undefined,
        compOffCreditId: effectiveLeaveType === "COMP_OFF" ? compOffCreditId : undefined,
      });
      setApplySuccess((applied as { message?: string }).message ?? "Leave application submitted.");
      setStartDate("");
      setEndDate("");
      setHalfDay(false);
      setReason("");
      setCompOffCreditId("");
      loadMyLeave();
      loadCredits();
    } catch (e: any) {
      setApplyError(e?.message ?? "We couldn't submit leave application just now. Please try again.");
    } finally {
      setApplySubmitting(false);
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
      setRemindNotice({ id: applicationId, text: e instanceof Error ? e.message : "We couldn't send reminder just now. Please try again.", isError: true });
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
      setReviewError("Please add a short reason to decline.");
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
      setReviewError(e instanceof Error ? e.message : "We couldn't record decision just now. Please try again.");
    } finally {
      setReviewDeciding(false);
    }
  }

  // Tick or cross straight from the list. A rejection needs a reason, which is asked for first.
  async function quickDecide(item: PendingApprovalItem, decision: "APPROVED" | "REJECTED") {
    let remark: string | undefined;
    if (decision === "REJECTED") {
      const r = window.prompt("Reason for rejecting (required):");
      if (!r || !r.trim()) return;
      remark = r.trim();
    }
    try {
      if (item.entityType === "LEAVE_APPLICATION") {
        await hrmsApi.decideLeaveApplication(item.leaveApplication.id, decision, remark);
      } else {
        await hrmsApi.decideCompOffWork(item.compOffCredit.id, decision, remark);
      }
      loadQueue();
    } catch (e) {
      setQueueError(e instanceof Error ? e.message : "We couldn't record decision just now. Please try again.");
    }
  }

  async function decideReg(id: string, decision: "APPROVED" | "REJECTED") {
    try {
      let remark: string | undefined;
      if (!managesArea(user, "attendance")) {
        // A department head never changes attendance: the reason goes to HR with the request.
        const reason = window.prompt(decision === "APPROVED" ? "Reason for HR to review (required):" : "Reason for rejecting (required):");
        if (!reason || !reason.trim()) return;
        remark = reason.trim();
      }
      await hrmsApi.decideRegularisation(id, decision, remark);
      loadQueue();
    } catch (e) {
      // Could show toast here but simpler to just log/alert for now
      alert(e instanceof Error ? e.message : "We couldn't decide regularisation.");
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

  const filteredRegularisations = regularisations.filter((r) => {
    const q = searchQuery.toLowerCase();
    return (
      "attendance regularisation".includes(q) ||
      r.status.toLowerCase().includes(q) ||
      r.note.toLowerCase().includes(q)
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

  // Managers approve first (their department); HR is a manager too and approves second.
  const showApprovals = user?.role === "TEAM_LEADER" || user?.role === "SENIOR_MANAGER" || user?.role === "MANAGEMENT" || user?.role === "DIRECTOR" || user?.role === "HR" || user?.department_id === "dept-hr";

  const balancesInner = (
        <div className="p-5">
            <div className="text-overline text-muted-foreground mb-3">Leave Balances</div>
            {loadingMyLeave && <div className="text-body text-muted-foreground py-4 text-center">Loading...</div>}
            {!loadingMyLeave && balances.length === 0 && (
              <div className="text-body text-muted-foreground py-4 text-center">No leave balances found yet - check with HR.</div>
            )}
            {!loadingMyLeave && balances.length > 0 && (
              <div className="divide-y divide-border border-b border-border">
                {pmsBalance && (
                  <div className="flex items-center justify-between py-3">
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
                    <div key={b.id} className="flex items-center justify-between py-3">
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
                <div className="flex items-center justify-between py-3">
                  <div>
                    <div className="text-body font-medium text-foreground">Arrear days</div>
                    <div className="text-caption text-muted-foreground">Weekly offs you worked, not yet used</div>
                  </div>
                  <div className="text-page-title font-medium text-foreground">{arrears ?? "-"}</div>

                </div>
              </div>
            )}
        </div>
  );

  const applyCard = (
        <Card className="border-border h-full">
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

              <div className="flex gap-2">
                {([["Today", 0], ["Tomorrow", 1]] as const).map(([label, add]) => {
                  const day = new Date(Date.now() + add * 86400000).toLocaleDateString("en-CA");
                  const on = startDate === day && endDate === day;
                  return (
                    <button key={label} type="button" onClick={() => { setStartDate(day); setEndDate(day); }}
                      className={`h-10 flex-1 rounded-full text-label font-medium ${on ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="mb-1.5">From</Label>
                  <DatePicker value={startDate || null} onChange={(v) => setStartDate(v ?? "")} size="sm" clearable={false} className="w-full text-caption font-normal" />
                </div>
                <div>
                  <Label className="mb-1.5">To</Label>
                  <DatePicker value={endDate || null} onChange={(v) => setEndDate(v ?? "")} size="sm" clearable={false} className="w-full text-caption font-normal" />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox id="halfDay" checked={halfDay} onCheckedChange={(v) => setHalfDay(v === true)} />
                <Label htmlFor="halfDay" className="font-normal">Half day</Label>
                {halfDay && (
                  <Select value={halfDaySession} onValueChange={(v) => setHalfDaySession(v as "FIRST" | "SECOND")}>
                    <SelectTrigger className="w-40 h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FIRST">First half off</SelectItem>
                      <SelectItem value="SECOND">Second half off</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div>
                <Label className="mb-1.5">Reason (required)</Label>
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

              <Button type="submit" disabled={applySubmitting || !reason.trim()} className="max-md:w-full">
                {applySubmitting ? "Sending..." : "Apply for leave"}
              </Button>
            </form>
          </CardContent>
        </Card>
  );

  const applicationsInner = (
        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="text-overline text-muted-foreground">My Applications</div>
              <button
                type="button"
                onClick={() => setRegulariseOpen(true)}
                className="text-caption font-medium text-primary transition-colors hover:text-primary/80"
              >
                Regularise
              </button>
            </div>
            <div className="relative w-full max-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 text-caption"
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
                {!loadingMyLeave && filteredApplications.length === 0 && filteredRegularisations.length === 0 && (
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
                        <div className="flex flex-row flex-wrap items-center justify-end gap-1.5">
                          {a.status === "PENDING" && (
                            <SentActions kind="leave" id={a.id} what="leave request" onDone={loadMyLeave}
                              fields={[{ name: "reason", label: "Reason (to change dates, remove this and apply again).", value: a.reason, type: "long" }]} />
                          )}
                          {a.status === "PENDING" && (
                            <>
                            <ReminderButton
                              entityType="LeaveApplication"
                              entityId={a.id}
                              title={`Leave: ${LEAVE_TYPE_LABELS[a.leaveType]} ${fmt(a.startDate)}`}
                            />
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
                              <button
                                type="button"
                                title="Remind approver"
                                aria-label="Remind approver"
                                disabled={remindingId === a.id}
                                onClick={() => setRemindMessageFor(a.id)}
                                className="inline-flex items-center gap-1 rounded-field border border-border px-2 py-1.5 text-caption text-foreground transition-fast hover:bg-muted hover:text-primary disabled:opacity-50"
                              >
                                <BellRing className="h-4 w-4" /> Remind approver
                              </button>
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
                {!loadingMyLeave && filteredRegularisations.map((r) => (
                  <TableRow key={r.id} className="hover:bg-muted align-top">
                    <TableCell className="font-medium text-foreground">Attendance regularisation</TableCell>
                    <TableCell className="text-muted-foreground">{fmt(r.date)}</TableCell>
                    <TableCell className="text-muted-foreground max-w-xs truncate">{r.note}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "APPROVED" ? "success" : r.status === "REJECTED" ? "destructive" : "warning"}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{fmt(r.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      {r.status === "PENDING" && (
                        <SentActions kind="regularisation" id={r.id} what="correction request" onDone={loadMyLeave}
                          fields={[{ name: "note", label: "Reason", value: r.note, type: "long" }]} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
  );

  const approvalsCard = (
      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-3">Approvals Awaiting You</div>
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
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">All caught up. Nothing pending your approval.</TableCell>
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
                        <div className="m-actions flex items-center justify-end gap-1">
                          <ReminderButton
                            entityType={item.entityType === "LEAVE_APPLICATION" ? "LeaveApplication" : "CompOffCredit"}
                            entityId={item.entityType === "LEAVE_APPLICATION" ? item.leaveApplication.id : item.compOffCredit.id}
                            title={`Decide: ${item.applicantName}`}
                          />
                          <Button size="icon" variant="outline" title="Look at the request" aria-label="Review" onClick={() => openReview(item)}>
                            <Eye className="h-4 w-4" />
                          </Button>
                          {item.canDecide !== false && (<>
                          <Button size="icon" variant="outline" title="Approve" aria-label="Approve" className="text-good hover:text-good border-good hover:bg-good/10" onClick={() => quickDecide(item, "APPROVED")}>
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="outline" title="Reject" aria-label="Reject" className="text-destructive hover:text-destructive border-destructive hover:bg-destructive/10" onClick={() => quickDecide(item, "REJECTED")}>
                            <X className="h-4 w-4" />
                          </Button>
                          </>)}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>

          {(loadingQueue || pendingRegs.length > 0) && (
            <div className="mt-8">
              <div className="text-overline text-muted-foreground mb-3">Pending Regularisation Requests</div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Requested Time</TableHead>
                      <TableHead>Note</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingQueue && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                      </TableRow>
                    )}
                    {!loadingQueue && pendingRegs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">No pending regularisations.</TableCell>
                      </TableRow>
                    )}
                    {!loadingQueue &&
                      pendingRegs.map((reg) => (
                        <TableRow key={reg.id} className="hover:bg-muted align-top">
                          <TableCell className="font-medium text-foreground">{reg.employee?.name} ({reg.employee?.EMPNO})</TableCell>
                          <TableCell className="text-muted-foreground">{fmt(reg.date)}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {reg.requestedPunchIn ? new Date(reg.requestedPunchIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Missed"} 
                            {" - "} 
                            {reg.requestedPunchOut ? new Date(reg.requestedPunchOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Missed"}
                          </TableCell>
                          <TableCell className="text-muted-foreground max-w-xs truncate" title={reg.note}>{reg.note}{reg.hodReason && reg.hodReason !== reg.note ? ` - Head: ${reg.hodReason}` : ""}</TableCell>
                          <TableCell className="text-right">
                            <div className="m-actions flex items-center justify-end gap-2">
                              <Button size="icon" variant="outline" title={managesArea(user, "attendance") ? "Approve" : "Send to HR"} aria-label={managesArea(user, "attendance") ? "Approve" : "Send to HR"} className="text-good hover:text-good border-good hover:bg-good/10" onClick={() => decideReg(reg.id, "APPROVED")}>
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button size="icon" variant="outline" title="Reject" aria-label="Reject" className="text-destructive hover:text-destructive border-destructive hover:bg-destructive/10" onClick={() => decideReg(reg.id, "REJECTED")}>
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
  );

  // HR view of the same queue: plain TanStack tables with no card behind them.
  const timeOf = (v: string | null | undefined) => (v ? new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Missed");
  const queueColumns: ColumnDef<PendingApprovalItem, any>[] = [
    { id: "who", header: "Applicant", accessorFn: (i) => i.applicantName, cell: ({ getValue }) => <span className="font-medium text-foreground">{getValue() as string}</span> },
    { id: "type", header: "Type", accessorFn: (i) => (i.entityType === "LEAVE_APPLICATION" ? "Leave" : "Comp-Off Work"), cell: ({ getValue }) => <span className="text-muted-foreground">{getValue() as string}</span> },
    { id: "detail", header: "Detail", enableSorting: false, cell: ({ row }) => { const item = row.original; return (
      <span className="text-muted-foreground">
        {item.entityType === "LEAVE_APPLICATION"
          ? <>{LEAVE_TYPE_LABELS[item.leaveApplication.leaveType]} · {fmt(item.leaveApplication.startDate)}{item.leaveApplication.startDate !== item.leaveApplication.endDate ? ` - ${fmt(item.leaveApplication.endDate)}` : ""}</>
          : <>Work on {fmt(item.compOffCredit.earnedDate)}</>}
      </span>); } },
    { id: "stage", header: "Stage", accessorFn: (i) => i.stage, cell: ({ getValue }) => <span className="text-muted-foreground">{getValue() as string}</span> },
    { id: "act", header: "", enableSorting: false, enableHiding: false, cell: ({ row }) => { const item = row.original; return (
      <div className="m-actions flex items-center justify-end gap-1">
        <ReminderButton entityType={item.entityType === "LEAVE_APPLICATION" ? "LeaveApplication" : "CompOffCredit"} entityId={item.entityType === "LEAVE_APPLICATION" ? item.leaveApplication.id : item.compOffCredit.id} title={`Decide: ${item.applicantName}`} />
        <Button size="icon" variant="outline" title="Look at the request" aria-label="Review" onClick={() => openReview(item)}><Eye className="h-4 w-4" /></Button>
        {item.canDecide !== false && (<>
          <Button size="icon" variant="outline" title="Approve" aria-label="Approve" className="text-good hover:text-good border-good hover:bg-good/10" onClick={() => quickDecide(item, "APPROVED")}><Check className="h-4 w-4" /></Button>
          <Button size="icon" variant="outline" title="Reject" aria-label="Reject" className="text-destructive hover:text-destructive border-destructive hover:bg-destructive/10" onClick={() => quickDecide(item, "REJECTED")}><X className="h-4 w-4" /></Button>
        </>)}
      </div>); } },
  ];
  const regColumns: ColumnDef<AttendanceRegularisation, any>[] = [
    { id: "emp", header: "Employee", accessorFn: (r) => r.employee?.name ?? "", cell: ({ row }) => <span className="font-medium text-foreground">{row.original.employee?.name} ({row.original.employee?.EMPNO})</span> },
    { id: "date", header: "Date", accessorFn: (r) => r.date, cell: ({ row }) => <span className="text-muted-foreground">{fmt(row.original.date)}</span> },
    { id: "time", header: "Requested time", enableSorting: false, cell: ({ row }) => <span className="text-muted-foreground">{timeOf(row.original.requestedPunchIn)} - {timeOf(row.original.requestedPunchOut)}</span> },
    { id: "note", header: "Note", enableSorting: false, cell: ({ row }) => <span className="block max-w-xs truncate text-muted-foreground" title={row.original.note}>{row.original.note}{row.original.hodReason && row.original.hodReason !== row.original.note ? ` - Head: ${row.original.hodReason}` : ""}</span> },
    { id: "act", header: "", enableSorting: false, enableHiding: false, cell: ({ row }) => (
      <div className="m-actions flex items-center justify-end gap-2">
        <Button size="icon" variant="outline" title={managesArea(user, "attendance") ? "Approve" : "Send to HR"} aria-label={managesArea(user, "attendance") ? "Approve" : "Send to HR"} className="text-good hover:text-good border-good hover:bg-good/10" onClick={() => decideReg(row.original.id, "APPROVED")}><Check className="h-4 w-4" /></Button>
        {managesArea(user, "attendance") && <Button size="icon" variant="outline" title="Edit the time" aria-label="Edit the time" onClick={() => setEditReg({ id: row.original.id, in: hm(row.original.requestedPunchIn), out: hm(row.original.requestedPunchOut) })}><Pencil className="h-4 w-4" /></Button>}
        <Button size="icon" variant="outline" title="Reject" aria-label="Reject" className="text-destructive hover:text-destructive border-destructive hover:bg-destructive/10" onClick={() => decideReg(row.original.id, "REJECTED")}><X className="h-4 w-4" /></Button>
      </div>) },
  ];
  const hrApprovals = (
    <div className="space-y-4">
      <Dialog open={!!editReg} onOpenChange={(o) => !o && setEditReg(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Change the requested time</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-caption text-muted-foreground">Punch in<Input type="time" value={editReg?.in ?? ""} onChange={(e) => setEditReg((v) => v && { ...v, in: e.target.value })} /></label>
            <label className="text-caption text-muted-foreground">Punch out<Input type="time" value={editReg?.out ?? ""} onChange={(e) => setEditReg((v) => v && { ...v, out: e.target.value })} /></label>
          </div>
          <p className="text-caption text-muted-foreground">The person is told the new time. Approve the request afterwards to apply it.</p>
          <Button onClick={saveRegTimes}>Save</Button>
        </DialogContent>
      </Dialog>
      {queueError && <div className="rounded-field border border-destructive/20 bg-destructive/10 px-4 py-3 text-body text-destructive">{queueError}</div>}
      {queue.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-body font-semibold text-foreground">Approvals awaiting you</h3>
          <GridTable<PendingApprovalItem> data={queue} columns={queueColumns} getRowId={(i) => i.approvalRequestId} />
        </div>
      )}
      {pendingRegs.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-body font-semibold text-foreground">Pending regularisation requests</h3>
          <GridTable<AttendanceRegularisation> data={pendingRegs} columns={regColumns} getRowId={(r) => r.id} />
        </div>
      )}
    </div>
  );

  const leaveAndApplicationsCard = phone ? (
    <div className="space-y-3">
      <Card className="border-border"><CardContent className="p-0">{balancesInner}</CardContent></Card>
      <Card className="border-border"><CardContent className="p-0">{applicationsInner}</CardContent></Card>
    </div>
  ) : (
    <Card className="border-border overflow-hidden">
      <CardContent className="p-0">
        <div className="grid divide-y divide-border @3xl:grid-cols-[30%_1fr] lg:divide-x lg:divide-y-0">
          {balancesInner}
          {applicationsInner}
        </div>
      </CardContent>
    </Card>
  );

  const myLeaveContent = (
    <div className="space-y-6 max-md:flex max-md:flex-col max-md:space-y-0 max-md:gap-3">
      <div className="max-md:order-2">{leaveAndApplicationsCard}</div>
      <div className="grid items-stretch gap-6 @3xl:grid-cols-2">
        {applyCard}
        {!phone && <HolidayCalendarWidget leaveApplications={applications} />}
      </div>
      {/* Only people with something waiting for their decision see the approvals box. */}
      {showApprovals && queue.length + pendingRegs.length > 0 && <div className="max-md:order-first">{approvalsCard}</div>}

    </div>
  );

  const orgOverviewContent = (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="mb-4 space-y-3">
          <div className="text-overline text-muted-foreground">Every Employee's Leave Status</div>
          <div className="relative w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name, EMPNO, or department..." value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} className="pl-8" />
          </div>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Leave</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingOrgOverview && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                </TableRow>
              )}
              {!loadingOrgOverview && filteredOrgOverview.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">No employees found.</TableCell>
                </TableRow>
              )}
              {!loadingOrgOverview &&
                filteredOrgOverview.map((row) => (
                  <TableRow key={row.empNo} className="hover:bg-muted">
                    <TableCell className="font-mono text-muted-foreground">{row.empNo}</TableCell>
                    <TableCell className="font-medium text-foreground">{row.name}</TableCell>
                    <TableCell className="text-muted-foreground">{row.department ?? "-"}</TableCell>
                    <TableCell className="font-medium text-foreground">{row.totalLeft}</TableCell>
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
        <div className="mb-4 space-y-3">
          <div className="text-overline text-muted-foreground">Every Leave Application</div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-72">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, EMPNO, department, or type..."
                value={orgAppSearch}
                onChange={(e) => setOrgAppSearch(e.target.value)}
                className="pl-8"
              />
            </div>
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
                    <TableCell className="text-muted-foreground">{a.stage ? ({ MANAGER: "Department head", HR: "HR", DIRECTOR: "Director", MANAGEMENT_OVERRIDE: "Management" } as Record<string, string>)[a.stage] ?? a.stage : "-"}</TableCell>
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
        <LeaveManagementHrms
          approvals={queue.length + pendingRegs.length > 0 || queueError ? hrApprovals : null}
          approvalCount={queue.length + pendingRegs.length}
          orgOverview={orgOverview}
          orgApplications={orgApplications}
          loadingApplications={loadingOrgApplications}
          onApply={managesArea(user, "leave") ? () => setHrApplyOpen(true) : undefined}
        />
      ) : (
        myLeaveContent
      )}

      <HrApplyLeaveDialog open={hrApplyOpen} onOpenChange={setHrApplyOpen} onDone={() => { loadQueue(); loadOrgOverview(); }} />

      <Dialog open={!!reviewItem} onOpenChange={(open) => !open && closeReview()}>
        <DialogContent resizable resizeKey="global-erp.leave.review.width" defaultWidth={460} minWidth={380}>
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
                    <Label className="mb-1.5">Reason for declining (please add one)</Label>
                    <Textarea value={rejectRemark} onChange={(e) => setRejectRemark(e.target.value)} rows={3} />
                  </div>
                )}

                {reviewError && (
                  <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{reviewError}</div>
                )}
              </div>
              {reviewItem.canDecide === false ? (
                <div className="flex justify-end"><Hint>Waiting for the director. You can view this request but not decide it.</Hint></div>
              ) : (
                <DialogFooter>
                  <Button variant="outline" disabled={reviewDeciding} onClick={() => (showRejectRemark ? submitReview("REJECTED") : setShowRejectRemark(true))}>
                    Reject
                  </Button>
                  <Button disabled={reviewDeciding} onClick={() => submitReview("APPROVED")}>
                    Approve
                  </Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <RegulariseDrawer
        open={regulariseOpen}
        onClose={() => setRegulariseOpen(false)}
        onSubmitted={loadMyLeave}
      />
    </PageContainer>
  );
}
