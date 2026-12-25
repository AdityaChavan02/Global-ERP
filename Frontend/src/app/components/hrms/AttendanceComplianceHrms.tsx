import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { UnassignedAttendanceRows } from "./UnassignedDevicePeople";
import { formatDisplayDate } from "../../utils/dateFormat";
import { CorrectionReason } from "./CorrectionReason";
import { measured } from "../../utils/measured";
import FlaggedPunches from "./FlaggedPunches";
import { DownloadMenu } from "../ui/download-menu";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import Loader from "../ui/loader";
import { useIsMobile } from "../ui/use-mobile";
import { useOfficeShift } from "../../hooks/useOfficeShift";
import { formatHM } from "../../utils/hoursFormat";
import { useNavigate } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { Bars, Trend, Donut } from "../charts/kit";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "../ui/chart";
import {
  Search,
  Loader2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Calendar as CalendarIcon,
  Clock,
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  FileCheck2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building2,
  Users2,
  Edit3,
} from "lucide-react";
import {
  hrmsApi,
  OrgAttendanceOverviewRow,
  ComplianceDetail,
  WorkMode,
  WORK_MODE_LABELS,
  SystemRole,
  ROLE_LABELS,
  AttendanceSource,
  ExportAttendanceRecord,
} from "../../services/hrmsApi";
import { DateTimePicker } from "../ui/date-time-picker";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { notify } from "../ui/notify";
import { getCurrentUser, isHr, managesArea, worksFor } from "../../utils/auth";
import { Hint } from "../ui/hint";
import { askConfirm } from "../ui/confirm-dialog";
import {
  exportAttendanceToCsv,
  exportAttendanceToExcel,
  exportAttendanceToPdf,
  formatTimeDisplay,
} from "../../utils/attendanceExport";

/** ISO-Z instant -> the "YYYY-MM-DDTHH:mm" local string DateTimePicker wants. */
function toLocalInput(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
}

function scoreVariant(score: number): "success" | "warning" | "critical" {
  if (score >= 90) return "success";
  if (score >= 70) return "warning";
  return "critical";
}

/** Whether a time was punched on the office device or with the phone. */
function Via({ by }: { by?: string | null }) {
  if (!by || by.startsWith("Regularised")) return null;
  return <Badge variant={by === "Phone" ? "secondary" : "outline"} className="px-1 py-0 text-caption font-normal">{by}</Badge>;
}

/** A time, with where it came from: a corrected time is highlighted yellow and says who corrected it when hovered. */
function Stamp({ time, by }: { time: string; by?: string | null }) {
  if (by?.startsWith("Regularised")) return <span title={by} className="cursor-help rounded bg-yellow-200 px-1 text-foreground dark:bg-yellow-500/30">{time}</span>;
  return <>{time} <Via by={by} /></>;
}

/** Punch-in status band, from the saved settings: on time or early is green, up to the grace period is green, after it is late (yellow), after the late cut-off is a major late (red). */
/** Three-dot menu on an attendance row: jump to that person's pages. */
function RowMenu({ empNo }: { empNo: string }) {
  const navigate = useNavigate();
  const go = (path: string) => navigate(path.replace(":empNo", encodeURIComponent(empNo)));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="More actions" onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => go("/hrms/employees/:empNo/edit")}>Employee Master</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => go("/hrms/employees/:empNo/salary")}>Payroll</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function punchStatus(minutesFromShiftStart: number, shift: { start: string; graceMinutes: number; lateCutoff: string }): { variant: "success" | "warning" | "critical"; label: string } {
  const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const grace = shift.graceMinutes;
  const cutoff = toMin(shift.lateCutoff) - toMin(shift.start);
  if (minutesFromShiftStart <= 0) {
    return { variant: "success", label: minutesFromShiftStart === 0 ? "On Time" : `${Math.abs(minutesFromShiftStart)}m Early` };
  }
  if (minutesFromShiftStart <= grace) {
    return { variant: "success", label: "On Time" };
  }
  if (minutesFromShiftStart <= cutoff) {
    return { variant: "warning", label: `${minutesFromShiftStart}m Late` };
  }
  return { variant: "critical", label: `${minutesFromShiftStart}m Late` };
}

// Five colours, one question each: paid in full, half paid, not paid (absent), a day off, or leave.
const HEAT_STATUS_CLASSES: Record<ComplianceDetail["heatStrip"][number]["status"], string> = {
  PRESENT: "bg-good text-white",
  // A free late or a short leave cost nothing, so they are green like any full day; a dot marks them.
  GRACE_LATE: "bg-good text-white",
  SHORT_LEAVE: "bg-good text-white",
  LATE: "bg-warn text-white",
  // Half paid like any half day, ringed so it stands out as one to reconcile.
  NO_PUNCH_OUT: "bg-warn text-white ring-2 ring-inset ring-red-600",
  ABSENT: "bg-red-600 text-white",
  ON_LEAVE: "bg-blue-500 text-white",
  // Leave taken without balance: the person is away, but the day is not paid.
  ON_LEAVE_UNPAID: "bg-blue-500 text-white ring-2 ring-inset ring-red-600",
  HOLIDAY: "bg-muted text-muted-foreground",
  WEEKEND: "bg-muted text-muted-foreground",
  // A day off between two absences: not paid, so it is outlined in the colour of an absence.
  OFF_UNPAID: "bg-muted text-red-700 ring-2 ring-inset ring-red-600",
  FUTURE: "border border-dashed border-border text-muted-foreground",
};

const HEAT_STATUS_LABEL: Record<ComplianceDetail["heatStrip"][number]["status"], string> = {
  PRESENT: "Full day", GRACE_LATE: "Full day (free late)", SHORT_LEAVE: "Full day (short leave)", LATE: "Half day", NO_PUNCH_OUT: "Punch out missing (half day)",
  ABSENT: "Absent", ON_LEAVE: "Leave", ON_LEAVE_UNPAID: "Unpaid leave", HOLIDAY: "Holiday", WEEKEND: "Weekly off", OFF_UNPAID: "Day off, not paid (absent before and after)", FUTURE: "Not yet",
};
const hasDot = (s: string) => s === "GRACE_LATE" || s === "SHORT_LEAVE";

/** Weekly off: light grey cell with one faint line from top right to bottom left. */
const WEEKLY_OFF_CROSS_STYLE: React.CSSProperties = {
  backgroundColor: "#f1f5f9",
  backgroundImage:
    "linear-gradient(to top left, transparent calc(50% - 0.5px), #cbd5e1 calc(50% - 0.5px), #cbd5e1 calc(50% + 0.5px), transparent calc(50% + 0.5px))",
};

const TIMEFRAME_OPTIONS = [
  { value: "week", label: "1 Week" },
  { value: "month", label: "1 Month" },
  { value: "quarter", label: "1 Quarter (3M)" },
  { value: "6month", label: "6 Months" },
  { value: "year", label: "1 Year" },
  { value: "3year", label: "3 Years" },
  { value: "5year", label: "5 Years" },
  { value: "7year", label: "7 Years" },
  { value: "10year", label: "10 Years" },
  { value: "max", label: "Max (All Time)" },
];

function ComplianceHeatStrip({
  heatStrip,
  selectedDate,
  onDayClick,
}: {
  heatStrip: ComplianceDetail["heatStrip"];
  selectedDate?: string | null;
  onDayClick?: (date: string) => void;
}) {
  if (heatStrip.length === 0) return null;
  const firstDow = new Date(heatStrip[0].date).getDay();
  const leadingBlanks = Array.from({ length: firstDow });
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {["S", "M", "T", "W", "Th (Off)", "F", "S"].map((d, i) => (
          <div key={i} className={`text-caption text-center font-medium ${i === 4 ? "text-amber-500 font-bold" : "text-muted-foreground"}`}>
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {leadingBlanks.map((_, i) => (
          <div key={`b${i}`} />
        ))}
        {heatStrip.map((h) => {
          const isSelected = selectedDate === h.date;
          const isClickable = onDayClick && h.status !== "FUTURE";
          return (
            <div
              key={h.date}
              title={`${formatDisplayDate(h.date)}: ${HEAT_STATUS_LABEL[h.status]}${h.punchIn ? ` (In: ${fmtTime(h.punchIn)})` : ""}${h.punchOut ? ` (Out: ${fmtTime(h.punchOut)})` : ""}`}
              onClick={() => isClickable && onDayClick(h.date)}
              style={h.status === "WEEKEND" ? WEEKLY_OFF_CROSS_STYLE : undefined}
              className={`relative aspect-square rounded-sm flex items-center justify-center text-caption font-mono transition-all ${
                HEAT_STATUS_CLASSES[h.status]
              } ${isClickable ? "cursor-pointer hover:ring-2 hover:ring-primary hover:ring-offset-1" : ""} ${
                isSelected ? "ring-2 ring-foreground ring-offset-2 scale-105 z-10 font-bold shadow-sm" : ""
              }`}
            >
              {new Date(h.date).getDate()}
              {hasDot(h.status) && <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-white" />}
              {h.status === "HOLIDAY" && <span className="absolute bottom-0.5 text-[9px] font-semibold">H</span>}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-2 text-caption text-muted-foreground">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-good inline-block" /> Full day</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-warn inline-block" /> Half day</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" /> Absent</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-muted border border-border inline-block" /> Day off (H: holiday)</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-muted ring-2 ring-inset ring-red-600 inline-block" /> Day off not paid</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" /> Leave</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-good inline-block" /> Dot: free late or short leave, nothing cut</span>
      </div>
    </div>
  );
}

function ComplianceDrawer({
  empNo,
  name,
  onClose,
}: {
  empNo: string;
  name: string;
  onClose: () => void;
}) {
  const [month, setMonth] = useState(currentMonth());
  const shift = useOfficeShift();
  const [timeframe, setTimeframe] = useState("6month");
  const [detail, setDetail] = useState<ComplianceDetail | null>(null);
  const [loading, setLoading] = useState(true);

  // Selected date in calendar (to display details)
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showReconcileForm, setShowReconcileForm] = useState(false);

  // HR regularisation form state
  const [regPunchIn, setRegPunchIn] = useState<string | undefined>();
  const [regPunchOut, setRegPunchOut] = useState<string | undefined>();
  const [regNote, setRegNote] = useState("");
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [undoable, setUndoable] = useState<{ id: string; date: string; requestedPunchIn: string | null; requestedPunchOut: string | null; note: string }[]>([]);
  const [undoReason, setUndoReason] = useState<Record<string, string>>({});
  const loadUndoable = useCallback(async () => {
    try { const r = await hrmsApi.listUndoableCorrections(empNo); setUndoable(r.success && r.data ? r.data : []); } catch { setUndoable([]); }
  }, [empNo]);
  const [shiftBusy, setShiftBusy] = useState(false);
  const confirmShift = async (kind: "DAY" | "NIGHT") => {
    if (!selectedDay) return;
    setShiftBusy(true);
    try {
      await hrmsApi.confirmShiftKind(empNo, { date: selectedDay, kind, reason: `Confirmed from the attendance calendar: ${kind === "NIGHT" ? "night" : "day"} shift` });
      notify.success(`Marked as a ${kind === "NIGHT" ? "night" : "day"} shift.`);
      loadData();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't save the shift just now. Please try again.");
    } finally {
      setShiftBusy(false);
    }
  };
  const isHrUser = managesArea(getCurrentUser(), "attendance");
  useEffect(() => { if (isHrUser) void loadUndoable(); }, [isHrUser, loadUndoable]);

  const loadData = () => {
    let cancelled = false;
    setLoading((v) => v);
    hrmsApi
      .getEmployeeComplianceDetail(empNo, month, timeframe)
      .then((res) => {
        if (!cancelled) setDetail(res.data ?? null);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  };

  // A different person starts clean; only a month or range change keeps the old figures on screen while the new ones load.
  useEffect(() => { setDetail(null); setLoading(true); setSelectedDay(null); }, [empNo]);
  useEffect(() => loadData(), [empNo, month, timeframe]);
  useLiveRefresh(() => { hrmsApi.getEmployeeComplianceDetail(empNo, month, timeframe).then((res) => { if (res.data) setDetail(res.data); }).catch(() => undefined); }, month === currentMonth());

  const handleDayClick = (date: string) => {
    if (selectedDay === date) {
      setSelectedDay(null);
      setShowReconcileForm(false);
      return;
    }
    const dayData = detail?.heatStrip.find((h) => h.date === date);
    setSelectedDay(date);
    setShowReconcileForm(false);
    setRegPunchIn(toLocalInput(dayData?.punchIn) ?? `${date}T${shift.start}`);
    setRegPunchOut(toLocalInput(dayData?.punchOut) ?? `${date}T${shift.end}`);
    setRegNote("");
  };

  const selectedDayData = detail?.heatStrip.find((h) => h.date === selectedDay);

  const submitReg = async () => {
    if (!selectedDay) return;
    if (!regNote.trim()) {
      notify.error("Choose a reason for the correction.");
      return;
    }
    // A time that was on the day and is now empty means "remove it", not "leave it alone".
    const clearIn = !regPunchIn && !!selectedDayData?.punchIn, clearOut = !regPunchOut && !!selectedDayData?.punchOut;
    if (!regPunchIn && !regPunchOut && !clearIn && !clearOut) {
      notify.error("Set or clear at least one of the times.");
      return;
    }
    setRegSubmitting(true);
    try {
      const payload = { date: selectedDay, requestedPunchIn: regPunchIn ?? null, requestedPunchOut: regPunchOut ?? null, clearPunchIn: clearIn, clearPunchOut: clearOut, note: regNote.trim() };
      if (isHrUser) {
        await hrmsApi.createHrRegularisation(empNo, payload);
        notify.success("Attendance corrected successfully.");
      } else {
        await hrmsApi.raiseTeamRegularisation(empNo, payload);
        notify.success(empNo === getCurrentUser()?.employee_id ? "Sent for approval. Attendance changes only after it is approved." : "Sent to HR for review. Attendance changes only after HR approves.");
      }
      setShowReconcileForm(false);
      loadData();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't correct attendance just now. Please try again.");
    } finally {
      setRegSubmitting(false);
    }
  };

  // Same layout as the master register (P / A / HA / WO / PH / LV + totals), one employee.
  const handleDownloadRegister = async () => {
    try {
      await hrmsApi.downloadEmployeeRegister(empNo, month);
      notify.success(`Attendance register for ${name} downloaded.`);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't download the attendance register just now. Please try again.");
    }
  };

  const handleExportIndividual = async (format: "csv" | "excel" | "pdf") => {
    try {
      const from = `${month}-01`;
      const [y, m] = month.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const to = `${month}-${String(lastDay).padStart(2, "0")}`;

      const res = await hrmsApi.exportAttendanceRecords({ from, to, employeeId: empNo });
      const records = res.data ?? [];
      if (records.length === 0) {
        notify.error("No attendance records found for this period.");
        return;
      }
      const fname = `${empNo}_Attendance_${month}`;
      if (format === "csv") exportAttendanceToCsv(fname, records);
      else if (format === "excel") exportAttendanceToExcel(fname, `${empNo} Attendance`, records);
      else exportAttendanceToPdf(fname, `${name} (${empNo}) - Attendance Report`, `Period: ${from} to ${to}`, records);
      notify.success(`Exported ${records.length} records as ${format.toUpperCase()}.`);
    } catch (e) {
      notify.error("We couldn't export employee records.");
    }
  };

  const handlePrevMonth = () => {
    const [y, m] = month.split("-").map(Number);
    const prev = new Date(y, m - 2, 1);
    const newMonth = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
    setMonth(newMonth);
    setSelectedDay(null);
    setShowReconcileForm(false);
  };

  const handleNextMonth = () => {
    const [y, m] = month.split("-").map(Number);
    const next = new Date(y, m, 1);
    const newMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    setMonth(newMonth);
    setSelectedDay(null);
    setShowReconcileForm(false);
  };

  const monthLabel = useMemo(() => {
    try {
      const [y, m] = month.split("-").map(Number);
      return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
    } catch {
      return month;
    }
  }, [month]);

  const handleSelectDate = (dateStr: string) => {
    if (!dateStr) {
      setSelectedDay(null);
      setShowReconcileForm(false);
      return;
    }
    const targetMonth = dateStr.slice(0, 7);
    if (targetMonth !== month) {
      setMonth(targetMonth);
    }
    setSelectedDay(dateStr);
    setShowReconcileForm(false);
    const dayData = detail?.heatStrip.find((h) => h.date === dateStr);
    setRegPunchIn(toLocalInput(dayData?.punchIn) ?? `${dateStr}T${shift.start}`);
    setRegPunchOut(toLocalInput(dayData?.punchOut) ?? `${dateStr}T${shift.end}`);
    setRegNote("");
  };

  const barData = detail
    ? [
        { name: "Present", value: detail.barCounts.present },
        { name: "Late", value: detail.barCounts.late },
        { name: "Absent", value: detail.barCounts.absent },
      ]
    : [];

  const timeframeLabel = TIMEFRAME_OPTIONS.find((t) => t.value === timeframe)?.label ?? timeframe;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent resizable resizeKey="global-erp.attendance.compliance.width" defaultWidth={560} minWidth={440}>
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle>
              {name} <span className="text-caption text-muted-foreground font-mono">({empNo})</span>
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <DownloadMenu label="Download attendance" options={[{ format: "Excel register", run: handleDownloadRegister }, { format: "PDF", run: () => handleExportIndividual("pdf") }, { format: "CSV", run: () => handleExportIndividual("csv") }]} />
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 pt-1">

          {loading && !detail && <div className="text-body text-muted-foreground py-8 text-center">Loading details...</div>}

          {detail && (
            <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
              {/* Compliance score badges */}
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant={scoreVariant(detail.complianceScore)} className="text-body px-3 py-1">
                  {detail.complianceScore}% Month Compliance
                </Badge>
                {detail.timeframeComplianceScore !== undefined && (
                  <Badge variant="outline" className="text-caption px-2.5 py-0.5">
                    {detail.timeframeComplianceScore}% ({timeframeLabel} Avg)
                  </Badge>
                )}
              </div>

              {/* 4 Summary Cards */}
              <div className="grid grid-cols-2 @md:grid-cols-4 gap-3">
                <div className="rounded-field border border-border p-3 bg-card">
                  <div className="text-caption text-muted-foreground">Days away</div>
                  <div className="text-page-title font-medium text-foreground">{detail.absentDays}</div>
                </div>
                <div className="rounded-field border border-border p-3 bg-card">
                  <div className="text-caption text-muted-foreground">Late Count</div>
                  <div className="text-page-title font-medium text-foreground">{detail.lateDays}{detail.graceLateDays ? <span className="ml-1 text-caption text-muted-foreground">({detail.graceLateDays} free)</span> : null}</div>
                </div>
                <div className="rounded-field border border-border p-3 bg-card">
                  <div className="text-caption text-muted-foreground">Red Days</div>
                  <div className="text-page-title font-medium text-foreground">{detail.redDays}</div>
                </div>
                <div className="rounded-field border border-border p-3 bg-card">
                  <div className="text-caption text-muted-foreground">Half-Days</div>
                  <div className="text-page-title font-medium text-foreground">{detail.halfDayPenalties}</div>
                </div>
              </div>

              {/* Today's Punch Card (Prominently placed below 4 cards as requested) */}
              <div className="rounded-field border border-border p-3.5 bg-muted/20">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-overline text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" /> Today's Attendance ({getTodayIso()})
                  </div>
                  {detail.todayPunchIn ? (
                    <Badge variant="success" className="text-caption">Punched In</Badge>
                  ) : (
                    <Badge variant="outline" className="text-caption text-muted-foreground">Not Punched In Today</Badge>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-md border border-border/60 p-2 bg-background">
                    <div className="text-caption text-muted-foreground">Punch In</div>
                    <div className="text-body font-mono font-medium text-foreground">
                      {fmtTime(detail.todayPunchIn)}
                    </div>
                  </div>
                  <div className="rounded-md border border-border/60 p-2 bg-background">
                    <div className="text-caption text-muted-foreground">Punch Out</div>
                    <div className="text-body font-mono font-medium text-foreground">
                      {fmtTime(detail.todayPunchOut)}
                    </div>
                  </div>
                  <div className="rounded-md border border-border/60 p-2 bg-background">
                    <div className="text-caption text-muted-foreground">Hours Worked</div>
                    <div className="text-body font-mono font-medium text-foreground">
                      {detail.todayHoursWorked != null ? `${formatHM(detail.todayHoursWorked)} hrs` : "-"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Calendar Heat Strip & Day Details */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-overline text-muted-foreground uppercase tracking-wider font-semibold">
                      Month Calendar
                    </span>
                    <div className="flex items-center gap-0.5 bg-muted/60 rounded-md border border-border px-1 py-0.5">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-foreground hover:bg-background"
                        onClick={handlePrevMonth}
                        title="Previous Month"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="px-2 text-caption font-semibold min-w-[110px] text-center select-none">
                        {monthLabel}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-foreground hover:bg-background"
                        onClick={handleNextMonth}
                        title="Next Month"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Label className="text-caption text-muted-foreground shrink-0">Select Date:</Label>
                    <Input
                      type="date"
                      value={selectedDay ?? ""}
                      onChange={(e) => handleSelectDate(e.target.value)}
                      className="h-7 w-36 text-caption font-mono bg-input-background"
                    />
                  </div>
                </div>
                <ComplianceHeatStrip heatStrip={detail.heatStrip} selectedDate={selectedDay} onDayClick={handleDayClick} />

                {/* Selected Day View & Reconcile Button */}
                {selectedDay && selectedDayData && (
                  <div className="mt-3.5 rounded-field border border-border bg-card p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-body font-medium text-foreground">Date: {formatDisplayDate(selectedDay)}</span>
                        <Badge
                          variant={
                            selectedDayData.status === "PRESENT"
                              ? "success"
                              : selectedDayData.status === "LATE" || selectedDayData.status === "GRACE_LATE" || selectedDayData.status === "SHORT_LEAVE" || selectedDayData.status === "NO_PUNCH_OUT"
                              ? "warning"
                              : selectedDayData.status === "WEEKEND"
                              ? "outline"
                              : "critical"
                          }
                        >
                          {HEAT_STATUS_LABEL[selectedDayData.status]}
                        </Badge>
                      </div>
                      {!showReconcileForm && (
                        <Button write
                          size="xs"
                          variant="outline"
                          onClick={() => setShowReconcileForm(true)}
                          className="flex items-center gap-1.5"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> {isHrUser ? "Reconcile Day" : "Request correction"}
                        </Button>
                      )}
                    </div>

                    {selectedDayData.reviewNote && (
                      <div className="rounded-field border border-warning/40 bg-warning/10 px-3 py-2 text-caption">Please check this day: {selectedDayData.reviewNote}</div>
                    )}

                    {selectedDayData.shiftReview && isHrUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-warning/40 bg-warning/10 px-3 py-2 text-caption">
                        <span>Shift not confirmed. Read as a {selectedDayData.shiftReview} shift from the clock. What did they work?</span>
                        <span className="flex gap-2">
                          <Button write size="xs" variant="outline" disabled={shiftBusy} onClick={() => confirmShift("DAY")}>Day shift</Button>
                          <Button write size="xs" variant="outline" disabled={shiftBusy} onClick={() => confirmShift("NIGHT")}>Night shift</Button>
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2.5 text-caption">
                      <div className="p-2 rounded border border-border/60 bg-muted/20">
                        <span className="text-muted-foreground block">Punch In:</span>
                        <span className="font-mono font-medium text-foreground"><Stamp time={fmtTime(selectedDayData.punchIn)} by={selectedDayData.inVia} /></span>
                      </div>
                      <div className="p-2 rounded border border-border/60 bg-muted/20">
                        <span className="text-muted-foreground block">Punch Out:</span>
                        <span className="font-mono font-medium text-foreground">
                          <Stamp time={selectedDayData.status === "NO_PUNCH_OUT" && !selectedDayData.punchOut ? "Missing" : fmtTime(selectedDayData.punchOut)} by={selectedDayData.outVia} />
                        </span>
                      </div>
                      {(selectedDayData as any).punchIn2 && (
                        <div className="p-2 rounded border border-border/60 bg-muted/20 col-span-3">
                          <span className="text-muted-foreground block">Second shift (night):</span>
                          <span className="font-mono font-medium text-foreground">{fmtTime((selectedDayData as any).punchIn2)} to {fmtTime((selectedDayData as any).punchOut2 ?? null)}</span>
                        </div>
                      )}
                      <div className="p-2 rounded border border-border/60 bg-muted/20">
                        <span className="text-muted-foreground block">Duration:</span>
                        <span className="font-mono font-medium text-foreground">
                          {selectedDayData.hoursWorked != null ? `${formatHM(selectedDayData.hoursWorked)} hrs` : "-"}
                        </span>
                      </div>
                    </div>

                    {/* Reconcile Form (only opens when button is pressed) */}
                    {showReconcileForm && (
                      <div className="pt-2 border-t border-border space-y-3">
                        <div className="text-body font-medium flex justify-between items-center text-primary">
                          <span>Reconcile / Correct punches for {selectedDay}</span>
                          {regSubmitting && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <Label className="mb-1 text-caption">Punch in</Label>
                            <DateTimePicker value={regPunchIn ?? null} onChange={setRegPunchIn} className="w-full" />
                          </div>
                          <div>
                            <Label className="mb-1 text-caption">Punch out</Label>
                            <DateTimePicker value={regPunchOut ?? null} onChange={setRegPunchOut} className="w-full" />
                          </div>
                        </div>
                        <div>
                          <Label className="mb-1 text-caption">Reason for correction</Label>
                          <CorrectionReason value={regNote} onChange={setRegNote} />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <Button variant="outline" size="xs" onClick={() => setShowReconcileForm(false)}>
                            Cancel
                          </Button>
                          <Button write size="xs" onClick={submitReg} disabled={regSubmitting || !regNote.trim()} className="text-white">
                            {isHrUser ? "Save Correction" : "Send to HR"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bar Chart: Present / Late / Absent */}
              <div>
                <div className="text-overline text-muted-foreground mb-2">Attendance Distribution ({month})</div>
                <Bars data={barData.map((b) => ({ ...b }))} xKey="name" series={[{ key: "value", name: "Days", tone: "indigo" }]} height={160} yWidth={30} colorBy={(r) => (/late/i.test(String(r.name)) ? "amber" : /absent/i.test(String(r.name)) ? "rose" : /present/i.test(String(r.name)) ? "green" : undefined)} />
              </div>

              {/* Compliance Trend Chart with Timeframe indicator */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-overline text-muted-foreground">Compliance Trend ({timeframeLabel})</div>
                  <span className="text-caption font-mono text-muted-foreground">
                    Avg: {detail.timeframeComplianceScore ?? detail.complianceScore}%
                  </span>
                </div>
                <Trend data={detail.trend.map((t) => ({ ...t }))} xKey="month" series={[{ key: "score", name: "Score", tone: "violet" }]} yDomain={[0, 100]} height={170} target={{ value: 80, label: "good" }} />
              </div>
            </div>
          )}
          {detail && isHrUser && undoable.length > 0 && (
            <div className="rounded-field border border-border p-3">
              <div className="text-overline text-muted-foreground mb-2">Corrections in force (undo one to go back to the scans)</div>
              <ul className="divide-y divide-border">
                {undoable.map((c) => {
                  const t = (v: string | null) => (v ? new Date(v).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "-");
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-body">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{new Date(c.date).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })}</span>
                        <span className="text-muted-foreground"> · in {t(c.requestedPunchIn)} · out {t(c.requestedPunchOut)}</span>
                        <span className="block truncate text-caption text-muted-foreground">{c.note}</span>
                      </span>
                      <Input className="h-8 w-44 text-caption" placeholder="Reason for undoing" value={undoReason[c.id] ?? ""} onChange={(e) => setUndoReason((p) => ({ ...p, [c.id]: e.target.value }))} />
                      <Button write size="xs" variant="outline" disabled={(undoReason[c.id] ?? "").trim().length < 3} onClick={async () => {
                        if (!(await askConfirm("Undo this correction? The day goes back to what the scans say. The correction stays on record."))) return;
                        const r = await hrmsApi.undoCorrection(c.id, undoReason[c.id]).catch(() => null);
                        if (r?.success) { notify.success("Correction undone."); await loadUndoable(); } else notify.error(r?.message || "We couldn't undo it just now. Please try again.");
                      }}>Undo</Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AttendanceComplianceHrms() {
  const shift = useOfficeShift();
  const phone = useIsMobile();

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso());
  const [orgOverview, setOrgOverview] = useState<OrgAttendanceOverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "NOT_PUNCHED_IN" | "PUNCHED_IN" | "LATE" | "ON_TIME">("ALL");
  const [selected, setSelected] = useState<{ empNo: string; name: string } | null>(null);

  // Collapsible section states for 3-way bifurcation: Sukhakarta, Swami Manpower, Shivanya Enterprises
  const [sukhakartaOpen, setSukhakartaOpen] = useState(true);
  const [swamiOpen, setSwamiOpen] = useState(true);
  const [shivanyaOpen, setShivanyaOpen] = useState(true);
  const [swamiInactiveOpen, setSwamiInactiveOpen] = useState(false);
  const [shivanyaInactiveOpen, setShivanyaInactiveOpen] = useState(false);

  // Main Export Dialog State
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState(currentMonth());
  const [exportCompanies, setExportCompanies] = useState<string[]>(["sukhakarta", "swami", "shivanya"]);
  const [exporting, setExporting] = useState(false);
  const monthOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 24 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      return {
        value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleString("en-US", { month: "long", year: "numeric" }),
      };
    });
  }, []);
  const shiftMonth = (value: string, delta: number) => {
    const [y, m] = value.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };

  // Changing the day swaps the figures in place: the table, cards and charts stay on screen (dimmed) until the new day arrives.
  const loadId = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  async function loadDataForDate(dateStr: string) {
    const mine = ++loadId.current;
    setRefreshing(true);
    try {
      const res = await hrmsApi.getOrgAttendanceOverview(dateStr);
      if (mine === loadId.current) setOrgOverview(measured(res.data ?? []));
    } catch {
      if (mine === loadId.current) setOrgOverview([]);
    } finally {
      if (mine === loadId.current) { setLoading(false); setRefreshing(false); }
    }
  }

  useEffect(() => {
    loadDataForDate(selectedDate);
  }, [selectedDate]);
  // Today's list updates itself, so a punch shows without reloading the page.
  useLiveRefresh(() => { hrmsApi.getOrgAttendanceOverview(selectedDate).then((res) => { if (res.data) setOrgOverview(res.data); }).catch(() => undefined); }, selectedDate === getTodayIso());

  const changeDateBy = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    setSelectedDate(iso);
  };

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    orgOverview.forEach((r) => {
      if (r.department && r.department.trim()) {
        const d = r.department.trim();
        const normalized = d.toLowerCase() === "laser" ? "Laser" : d;
        set.add(normalized);
      }
    });
    return Array.from(set).sort();
  }, [orgOverview]);

  const filtered = useMemo(() => {
    return orgOverview.filter((row) => {
      const rawDept = (row.department ?? "").trim();
      const rowDept = rawDept.toLowerCase() === "laser" ? "Laser" : (rawDept || "General");
      if (departmentFilter !== "ALL" && rowDept !== departmentFilter) return false;
      if (statusFilter === "NOT_PUNCHED_IN" && row.punchInToday) return false;
      if (statusFilter === "PUNCHED_IN" && !row.punchInToday) return false;
      if (statusFilter === "LATE" && !(row.punchInToday && row.isLateToday)) return false;
      if (statusFilter === "ON_TIME" && !(row.punchInToday && !row.isLateToday)) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.empNo.toLowerCase().includes(q) ||
        (row.department ?? "").toLowerCase().includes(q) ||
        (row.companyGroup ?? "").toLowerCase().includes(q) ||
        (row.contractorName ?? "").toLowerCase().includes(q)
      );
    });
  }, [orgOverview, departmentFilter, statusFilter, search]);

  // Bifurcate rows into Engineering Cluster Pune, Swami Manpower, and Shivanya Enterprises
  const sukhakartaRows = useMemo(() => {
    return filtered.filter((r) => !r.isContractor);
  }, [filtered]);

  const swamiRows = useMemo(() => {
    return filtered.filter((r) => {
      if (!r.isContractor) return false;
      const cname = (r.contractorName ?? "").toLowerCase();
      const cgroup = (r.companyGroup ?? "").toLowerCase();
      return r.empNo.startsWith("SWM") || cname.includes("swami") || cgroup.includes("swami");
    });
  }, [filtered]);

  const shivanyaRows = useMemo(() => {
    return filtered.filter((r) => {
      if (!r.isContractor) return false;
      const cname = (r.contractorName ?? "").toLowerCase();
      const cgroup = (r.companyGroup ?? "").toLowerCase();
      const isSwami = r.empNo.startsWith("SWM") || cname.includes("swami") || cgroup.includes("swami");
      return !isSwami;
    });
  }, [filtered]);

  // A contractor is active when punched in today or within the last 30 days.
  const contractorCutoff = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  })();
  const isActiveContractor = (r: OrgAttendanceOverviewRow) =>
    r.punchInToday != null || (r.lastPunchDate ?? "") >= contractorCutoff;
  const swamiActive = swamiRows.filter(isActiveContractor);
  const swamiInactive = swamiRows.filter((r) => !isActiveContractor(r));
  const shivanyaActive = shivanyaRows.filter(isActiveContractor);
  const shivanyaInactive = shivanyaRows.filter((r) => !isActiveContractor(r));

  // One contractor row. Both contractor groups share it; rows carry no company tag.
  const renderContractorRow = (row: OrgAttendanceOverviewRow) => (
    <TableRow
      key={row.empNo}
      className="hover:bg-muted/50 cursor-pointer transition-colors"
      onClick={() => setSelected({ empNo: row.empNo, name: row.name })}
    >
                <TableCell className="text-muted-foreground font-mono text-caption">{row.empNo}</TableCell>
                <TableCell className="font-medium text-foreground">
                  {row.name}
                </TableCell>
                <TableCell className="text-muted-foreground text-caption">
                  {row.department ?? "Operator"}
                </TableCell>
                <TableCell className="text-muted-foreground text-caption font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <Stamp time={fmtTime(row.punchInToday)} by={row.inViaToday} />
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground text-caption font-mono">
                  <Stamp time={fmtTime(row.punchOutToday)} by={row.outViaToday} />{row.punchIn2Today && <span className="block text-caption">2nd shift: {fmtTime(row.punchIn2Today)} → {fmtTime(row.punchOut2Today ?? null)} (next day)</span>}
                </TableCell>
                <TableCell className="text-muted-foreground text-caption font-mono">
                  {row.hoursWorkedToday != null ? `${formatHM(row.hoursWorkedToday)}h` : "-"}
                </TableCell>
                <TableCell>
                  {row.punchInToday && row.minutesFromShiftStart != null ? (
                    <Badge variant={punchStatus(row.minutesFromShiftStart, shift).variant}>
                      {punchStatus(row.minutesFromShiftStart, shift).label}
                    </Badge>
                  ) : row.workMode !== "OFFICE" ? (
                    <Badge variant="outline" className="text-muted-foreground">
                      {WORK_MODE_LABELS[row.workMode]}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      Not Punched In
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="w-10 p-1 text-right"><RowMenu empNo={row.empNo} /></TableCell>
    </TableRow>
  );

  // Active contractors (punched in within the last 30 days) are listed; the rest sit in a
  // collapsed sub-table so they can still be opened.
  const renderContractorRows = (
    active: OrgAttendanceOverviewRow[],
    inactive: OrgAttendanceOverviewRow[],
    inactiveOpen: boolean,
    setInactiveOpen: (open: boolean) => void,
  ) => (
    <>
      {active.map(renderContractorRow)}
      {inactive.length > 0 && (
        <TableRow
          className="bg-red-500/15 hover:bg-red-500/20 cursor-pointer select-none"
          onClick={() => setInactiveOpen(!inactiveOpen)}
        >
          <TableCell colSpan={8} className="py-2 text-caption text-muted-foreground">
            <div className="flex items-center gap-2">
              {inactiveOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Inactive contractors: no punch in the last 30 days ({inactive.length})
            </div>
          </TableCell>
        </TableRow>
      )}
      {inactiveOpen && inactive.map(renderContractorRow)}
    </>
  );

  const ranked = [...orgOverview].sort((a, b) => b.complianceScore - a.complianceScore);
  const avgScore = ranked.length ? Math.round(ranked.reduce((t, r) => t + r.complianceScore, 0) / ranked.length) : 0;
  const deptScores = useMemo(() => {
    const m = new Map<string, number[]>();
    orgOverview.forEach((r) => { const d = r.department || "General"; m.set(d, [...(m.get(d) ?? []), r.complianceScore]); });
    return [...m].map(([name, v]) => ({ name, score: Math.round(v.reduce((t, x) => t + x, 0) / v.length) })).sort((x, y) => y.score - x.score).slice(0, 8);
  }, [orgOverview]);

  const toggleCompanySelection = (comp: string) => {
    setExportCompanies((prev) => (prev.includes(comp) ? prev.filter((c) => c !== comp) : [...prev, comp]));
  };

  const handleDownloadWorkbook = async () => {
    setExporting(true);
    try {
      await hrmsApi.downloadAttendanceWorkbook(exportMonth, exportCompanies);
      notify.success(`Attendance for ${exportMonth} downloaded.`);
      setExportDialogOpen(false);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't download the attendance just now. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const isToday = selectedDate === getTodayIso();

  // The cards and charts describe the whole day: searching or filtering the list below never changes them.
  const presentCount = orgOverview.filter((r) => r.punchInToday).length;
  const lateCount = orgOverview.filter((r) => r.punchInToday && r.isLateToday).length;
  const totalCount = orgOverview.length;

  if (phone) {
    // Phone: the day, three counts, search and filter, then one small card per person. Tap a card for the full record.
    return (
      <PageContainer title="Attendance">
        <FlaggedPunches />
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous day" onClick={() => changeDateBy(-1)} className="m-line flex h-10 w-10 items-center justify-center"><ArrowLeft className="h-4 w-4" /></button>
          <Input type="date" aria-label="Date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="flex-1 text-center" />
          <button type="button" aria-label="Next day" onClick={() => changeDateBy(1)} className="m-line flex h-10 w-10 items-center justify-center"><ArrowRight className="h-4 w-4" /></button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          {([["Present", presentCount, "text-good"], ["Late", lateCount, "text-warn"], ["Not in", totalCount - presentCount, "text-crit"]] as const).map(([label, n, tone]) => (
            <div key={label} className="m-card !py-2">
              <div className={`text-section font-bold tabular ${tone}`}>{n}</div>
              <div className="text-caption text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
        <Input placeholder="Search name or number" value={search} onChange={(e) => setSearch(e.target.value)} className="mt-2" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
            <SelectTrigger><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All departments</SelectItem>
              {departmentOptions.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
            <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Everyone</SelectItem>
              <SelectItem value="NOT_PUNCHED_IN">Not in</SelectItem>
              <SelectItem value="PUNCHED_IN">Punched in</SelectItem>
              <SelectItem value="LATE">Late</SelectItem>
              <SelectItem value="ON_TIME">On time</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {loading ? <Loader /> : filtered.length === 0 ? <p className="py-8 text-center text-muted-foreground">Nobody matches.</p> : (
          <ul className="mt-3 space-y-2">
            {filtered.map((row) => {
              const status = row.punchInToday ? (row.isLateToday ? "Late" : "On time") : row.workMode !== "OFFICE" ? "Not tracked" : "Not in";
              const tone = status === "On time" ? "text-good" : status === "Late" ? "text-warn" : status === "Not in" ? "text-crit" : "text-muted-foreground";
              return (
                <li key={row.empNo}>
                  <button type="button" onClick={() => setSelected({ empNo: row.empNo, name: row.name })} className="m-card w-full text-left active:opacity-70">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-body font-semibold">{row.name}</span>
                      <span className={`shrink-0 text-caption font-semibold ${tone}`}>{status}</span>
                    </span>
                    <span className="block truncate text-caption text-muted-foreground">{row.empNo} · {row.department ?? "General"}</span>
                    <span className="mt-1 flex justify-between text-body">
                      <span><span className="text-muted-foreground">In </span><span className="font-semibold tabular"><Stamp time={fmtTime(row.punchInToday)} by={row.inViaToday} /></span></span>
                      <span><span className="text-muted-foreground">Out </span><span className="font-semibold tabular"><Stamp time={fmtTime(row.punchOutToday)} by={row.outViaToday} /></span></span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {selected && <ComplianceDrawer empNo={selected.empNo} name={selected.name} onClose={() => setSelected(null)} />}
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Attendance Compliance">
      <div className="space-y-6">
        <FlaggedPunches />

        {worksFor(getCurrentUser(), "attendance") && (
          <div className="flex justify-end">
            <a href="/hrms/attendance/biometric" className="text-caption text-primary underline underline-offset-2">
              Biometric devices
            </a>
          </div>
        )}
        {/* Headline numbers and two charts */}
        <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
          {([
            ["Present", presentCount, `of ${totalCount} people`, "text-good"],
            ["Late", lateCount, presentCount ? `${Math.round((lateCount / presentCount) * 100)}% of those in` : "nobody in yet", "text-warn"],
            ["Not in", totalCount - presentCount, "no punch yet", "text-crit"],
            ["Average compliance", `${avgScore}%`, "across everyone, this month", "text-foreground"],
          ] as const).map(([label, n, hint, tone]) => (
            <div key={label} className="rounded-xl border border-border bg-card p-5">
              <div className="text-caption font-medium text-muted-foreground">{label}</div>
              <div className={`mt-2 text-display font-semibold leading-none tabular ${tone}`}>{n}</div>
              <div className="mt-2 text-caption text-muted-foreground">{hint}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-5">
          <div className="rounded-xl border border-border bg-card p-5 @3xl:col-span-2">
            <div className="mb-2 text-section font-semibold text-foreground">Today at a glance</div>
            <Donut
              data={[{ name: "On time", value: Math.max(presentCount - lateCount, 0), tone: "green" as const }, { name: "Late", value: lateCount, tone: "amber" as const }, { name: "Not in", value: totalCount - presentCount, tone: "rose" as const }].filter((d) => d.value > 0)}
              center={{ value: String(totalCount), label: "people" }}
              height={200}
            />
          </div>
          <div className="rounded-xl border border-border bg-card p-5 @3xl:col-span-3">
            <div className="mb-2 text-section font-semibold text-foreground">Compliance by department</div>
            {deptScores.length === 0 ? <div className="py-8 text-center text-body text-muted-foreground">No data yet.</div> : (
              <Bars data={deptScores} xKey="name" series={[{ key: "score", name: "Average score", tone: "indigo" }]} format={(v) => `${v}%`} layout="vertical" yWidth={130} height={Math.max(200, deptScores.length * 32)} colorBy={(r) => (Number(r.score) < 70 ? "rose" : Number(r.score) < 85 ? "amber" : "green")} />
            )}
          </div>
        </div>

        {/* Main Attendance Table Card */}
        <Card className="border-border shadow-none hover:shadow-none">
          <CardContent className="p-5">
            <div className="mb-3 text-section font-semibold text-foreground">Daily Attendance</div>
            {/* Header controls bar */}
            <div className="flex flex-col @3xl:flex-row @3xl:items-center justify-between gap-4 mb-4">
              {/* Left side: Search bar first, then Department & Status filters, then Export */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search name, EMPNO, dept..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 h-8 text-caption"
                  />
                </div>

                <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger className="w-36 h-8 text-caption">
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Departments</SelectItem>
                    {departmentOptions.map((dept) => (
                      <SelectItem key={dept} value={dept}>
                        {dept}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
                  <SelectTrigger className="w-32 h-8 text-caption">
                    <SelectValue placeholder="Punch status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="NOT_PUNCHED_IN">Not Punched In</SelectItem>
                    <SelectItem value="PUNCHED_IN">Punched In</SelectItem>
                    <SelectItem value="LATE">Late</SelectItem>
                    <SelectItem value="ON_TIME">On Time</SelectItem>
                  </SelectContent>
                </Select>

                <DownloadMenu label="Download attendance" options={[{ format: "Excel (.xlsx)", run: () => setExportDialogOpen(true) }]} />
              </div>

              {/* Right extreme: Yesterday, Today (white text on blue), and Date picker */}
              <div className="flex items-center gap-1.5 bg-muted/40 rounded-field border border-border p-1 self-start lg:self-auto shrink-0">
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    const y = new Date();
                    y.setDate(y.getDate() - 1);
                    setSelectedDate(`${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`);
                  }}
                  className="text-foreground hover:bg-muted font-medium"
                >
                  Yesterday
                </Button>
                <Button
                  size="xs"
                  variant={isToday ? "default" : "ghost"}
                  onClick={() => setSelectedDate(getTodayIso())}
                  className={isToday ? "bg-blue-600 hover:bg-blue-700 text-white font-medium" : "text-foreground hover:bg-muted font-medium"}
                >
                  Today
                </Button>
                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => changeDateBy(-1)}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Button>
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="h-7 w-36 text-caption font-mono border-0 bg-transparent px-1"
                />
                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => changeDateBy(1)}>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Table with Bifurcation Rows */}
            <div className="min-w-0 overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-24">Employee ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Company / Dept</TableHead>
                    <TableHead>Punch In ({selectedDate})</TableHead>
                    <TableHead>Punch Out</TableHead>
                    <TableHead>Hours</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className={refreshing ? "opacity-60 transition-opacity" : "transition-opacity"}>
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                        Loading attendance records for {selectedDate}...
                      </TableCell>
                    </TableRow>
                  )}

                  {!loading && filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                        No employees found matching filters.
                      </TableCell>
                    </TableRow>
                  )}

                  {!loading && filtered.length > 0 && (
                    <>
                      {/* SECTION 1: SUKHAKARTA ENGINEERING (Bifurcation row with dropdown toggle) */}
                      <TableRow
                        className="bg-orange-500/20 hover:bg-orange-500/25 cursor-pointer font-medium select-none border-y-2 border-orange-500/50"
                        onClick={() => setSukhakartaOpen(!sukhakartaOpen)}
                      >
                        <TableCell colSpan={8} className="py-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-foreground font-semibold">
                              {sukhakartaOpen ? (
                                <ChevronDown className="h-4 w-4 text-orange-600" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-orange-600" />
                              )}
                              <Building2 className="h-4 w-4 text-orange-600" />
                              <span>{COMPANY_INFO.name}</span>
                              <Badge variant="outline" className="ml-2 font-normal text-caption border-orange-300 text-orange-700">
                                {sukhakartaRows.length} Permanent Staff
                              </Badge>
                            </div>
                            <div className="text-caption text-muted-foreground">
                              {sukhakartaRows.filter((r) => r.punchInToday).length} Present Today •{" "}
                              {sukhakartaRows.filter((r) => !r.punchInToday).length} Not Punched In
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>

                      {sukhakartaOpen &&
                        sukhakartaRows.map((row) => (
                          <TableRow
                            key={row.empNo}
                            className="hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() => setSelected({ empNo: row.empNo, name: row.name })}
                          >
                            <TableCell className="text-muted-foreground font-mono text-caption">{row.empNo}</TableCell>
                            <TableCell className="font-medium text-foreground">{row.name}</TableCell>
                            <TableCell className="text-muted-foreground text-caption">
                              {row.department ?? "General"}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              <span className="inline-flex items-center gap-1.5">
                                <Stamp time={fmtTime(row.punchInToday)} by={row.inViaToday} />
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              <Stamp time={fmtTime(row.punchOutToday)} by={row.outViaToday} />{row.punchIn2Today && <span className="block text-caption">2nd shift: {fmtTime(row.punchIn2Today)} → {fmtTime(row.punchOut2Today ?? null)} (next day)</span>}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {row.hoursWorkedToday != null ? `${formatHM(row.hoursWorkedToday)}h` : "-"}
                            </TableCell>
                            <TableCell>
                              {row.punchInToday && row.minutesFromShiftStart != null ? (
                                <Badge variant={punchStatus(row.minutesFromShiftStart, shift).variant}>
                                  {punchStatus(row.minutesFromShiftStart, shift).label}
                                </Badge>
                              ) : row.workMode !== "OFFICE" ? (
                                <Badge variant="outline" className="text-muted-foreground">
                                  {WORK_MODE_LABELS[row.workMode]} - Not Tracked
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground">
                                  Not Punched In
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="w-10 p-1 text-right"><RowMenu empNo={row.empNo} /></TableCell>
                          </TableRow>
                        ))}

                      {/* SECTION 2: SWAMI MANPOWER (Bifurcation row with dropdown toggle) */}
                      <TableRow
                        className="bg-teal-500/20 hover:bg-teal-500/25 cursor-pointer font-medium select-none border-y-2 border-teal-500/50"
                        onClick={() => setSwamiOpen(!swamiOpen)}
                      >
                        <TableCell colSpan={8} className="py-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-foreground font-semibold">
                              {swamiOpen ? (
                                <ChevronDown className="h-4 w-4 text-teal-600" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-teal-600" />
                              )}
                              <Users2 className="h-4 w-4 text-teal-600" />
                              <span>Swami Manpower</span>
                              <Badge variant="outline" className="ml-2 font-normal text-caption border-teal-300 text-teal-700">
                                {swamiRows.length} Contractors
                              </Badge>
                            </div>
                            <div className="text-caption text-muted-foreground">
                              {swamiRows.filter((r) => r.punchInToday).length} Present Today •{" "}
                              {swamiRows.filter((r) => !r.punchInToday).length} Not Punched In
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>

                      {swamiOpen &&
                        renderContractorRows(swamiActive, swamiInactive, swamiInactiveOpen, setSwamiInactiveOpen)}

                      {/* SECTION 3: SHIVANYA ENTERPRISES (Bifurcation row with dropdown toggle) */}
                      <TableRow
                        className="bg-purple-500/20 hover:bg-purple-500/25 cursor-pointer font-medium select-none border-y-2 border-purple-500/50"
                        onClick={() => setShivanyaOpen(!shivanyaOpen)}
                      >
                        <TableCell colSpan={8} className="py-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-foreground font-semibold">
                              {shivanyaOpen ? (
                                <ChevronDown className="h-4 w-4 text-purple-600" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-purple-600" />
                              )}
                              <Users2 className="h-4 w-4 text-purple-600" />
                              <span>Shivanya Enterprises</span>
                              <Badge variant="outline" className="ml-2 font-normal text-caption border-purple-300 text-purple-700">
                                {shivanyaRows.length} Contractors
                              </Badge>
                            </div>
                            <div className="text-caption text-muted-foreground">
                              {shivanyaRows.filter((r) => r.punchInToday).length} Present Today •{" "}
                              {shivanyaRows.filter((r) => !r.punchInToday).length} Not Punched In
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>

                      {shivanyaOpen &&
                        renderContractorRows(shivanyaActive, shivanyaInactive, shivanyaInactiveOpen, setShivanyaInactiveOpen)}

                      <UnassignedAttendanceRows colSpan={8} date={selectedDate} onChanged={() => loadDataForDate(selectedDate)} />
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Export Dialog */}
      {exportDialogOpen && (
        <Dialog open onOpenChange={setExportDialogOpen}>
          <DialogContent className="sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Download className="h-5 w-5 text-primary" /> Download attendance
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-5 py-2">
              <div className="space-y-2">
                <Label className="text-caption block">Month</Label>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" onClick={() => setExportMonth(shiftMonth(exportMonth, -1))} aria-label="Previous month">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Select value={exportMonth} onValueChange={setExportMonth}>
                    <SelectTrigger className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {monthOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="icon" onClick={() => setExportMonth(shiftMonth(exportMonth, 1))} aria-label="Next month">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-caption block">Companies</Label>
                <div className="space-y-2 rounded-field border border-border bg-card p-3">
                  {[
                    { key: "sukhakarta", label: `${COMPANY_INFO.name} (company payroll)` },
                    { key: "swami", label: "Swami Manpower" },
                    { key: "shivanya", label: "Shivanya Enterprises" },
                  ].map((c) => (
                    <div key={c.key} className="flex items-center space-x-2">
                      <Checkbox id={`comp-${c.key}`} checked={exportCompanies.includes(c.key)} onCheckedChange={() => toggleCompanySelection(c.key)} />
                      <label htmlFor={`comp-${c.key}`} className="text-body cursor-pointer">{c.label}</label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end"><Hint>One Excel file. Company staff get the monthly register, the punch record and the overtime sheet. Each contractor firm gets its own punch record, and all contractors share one overtime sheet.</Hint></div>
            </div>

            <DialogFooter className="flex items-center justify-between @md:justify-between pt-2">
              <Button variant="ghost" onClick={() => setExportDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleDownloadWorkbook}
                disabled={exporting || exportCompanies.length === 0}
                className="flex items-center gap-1.5 text-white"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {exporting ? "Preparing..." : "Download Excel (.xlsx)"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Selected Employee Detail Drawer */}
      {selected && (
        <ComplianceDrawer empNo={selected.empNo} name={selected.name} onClose={() => setSelected(null)} />
      )}
    </PageContainer>
  );
}
