import { useEffect, useState, useMemo } from "react";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, LineChart, Line } from "recharts";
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
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { notify } from "../ui/notify";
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

/** Punch-in status band: on time or early is green, up to 15 min is grace period (green), 15-30 min is late (yellow), >30 min is major late (red). */
function punchStatus(minutesFromShiftStart: number): { variant: "success" | "warning" | "critical"; label: string } {
  if (minutesFromShiftStart <= 0) {
    return { variant: "success", label: minutesFromShiftStart === 0 ? "On Time" : `${Math.abs(minutesFromShiftStart)}m Early` };
  }
  if (minutesFromShiftStart <= 15) {
    return { variant: "success", label: `${minutesFromShiftStart}m (Grace)` };
  }
  if (minutesFromShiftStart <= 30) {
    return { variant: "warning", label: `${minutesFromShiftStart}m Late` };
  }
  return { variant: "critical", label: `${minutesFromShiftStart}m Late` };
}

const HEAT_STATUS_CLASSES: Record<ComplianceDetail["heatStrip"][number]["status"], string> = {
  PRESENT: "bg-good text-white",
  LATE: "bg-warn text-white",
  ABSENT: "bg-red-600 text-white",
  ON_LEAVE: "bg-blue-500 text-white",
  HOLIDAY: "bg-yellow-300 text-yellow-950",
  WEEKEND: "bg-muted text-muted-foreground",
  FUTURE: "border border-dashed border-border text-muted-foreground",
};

/** Weekly off: grey cell with a cross through it. */
const WEEKLY_OFF_CROSS_STYLE: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(to top right, transparent calc(50% - 1px), currentColor calc(50% - 1px), currentColor calc(50% + 1px), transparent calc(50% + 1px)), linear-gradient(to top left, transparent calc(50% - 1px), currentColor calc(50% - 1px), currentColor calc(50% + 1px), transparent calc(50% + 1px))",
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
              title={`${h.date}: ${h.status.replace("_", " ")}${h.punchIn ? ` (In: ${fmtTime(h.punchIn)})` : ""}${h.punchOut ? ` (Out: ${fmtTime(h.punchOut)})` : ""}`}
              onClick={() => isClickable && onDayClick(h.date)}
              style={h.status === "WEEKEND" ? WEEKLY_OFF_CROSS_STYLE : undefined}
              className={`aspect-square rounded-sm flex items-center justify-center text-caption font-mono transition-all ${
                HEAT_STATUS_CLASSES[h.status]
              } ${isClickable ? "cursor-pointer hover:ring-2 hover:ring-primary hover:ring-offset-1" : ""} ${
                isSelected ? "ring-2 ring-foreground ring-offset-2 scale-105 z-10 font-bold shadow-sm" : ""
              }`}
            >
              {new Date(h.date).getDate()}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-2 text-caption text-muted-foreground">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-good inline-block" /> Present</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-warn inline-block" /> Late</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" /> Absent</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-muted inline-block" style={WEEKLY_OFF_CROSS_STYLE} /> Weekly off</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-yellow-300 inline-block" /> Holiday</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" /> Leave taken</span>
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

  const loadData = () => {
    let cancelled = false;
    setLoading(true);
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

  useEffect(() => loadData(), [empNo, month, timeframe]);

  const handleDayClick = (date: string) => {
    if (selectedDay === date) {
      setSelectedDay(null);
      setShowReconcileForm(false);
      return;
    }
    const dayData = detail?.heatStrip.find((h) => h.date === date);
    setSelectedDay(date);
    setShowReconcileForm(false);
    setRegPunchIn(toLocalInput(dayData?.punchIn) ?? `${date}T09:30`);
    setRegPunchOut(toLocalInput(dayData?.punchOut) ?? `${date}T18:30`);
    setRegNote("");
  };

  const selectedDayData = detail?.heatStrip.find((h) => h.date === selectedDay);

  const submitReg = async () => {
    if (!selectedDay) return;
    if (!regNote.trim()) {
      notify.error("Add a note explaining the correction.");
      return;
    }
    if (!regPunchIn && !regPunchOut) {
      notify.error("Set at least one of the times.");
      return;
    }
    setRegSubmitting(true);
    try {
      await hrmsApi.createHrRegularisation(empNo, {
        date: selectedDay,
        requestedPunchIn: regPunchIn ?? null,
        requestedPunchOut: regPunchOut ?? null,
        note: regNote.trim(),
      });
      notify.success("Attendance corrected successfully.");
      setShowReconcileForm(false);
      loadData();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not correct attendance.");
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
      notify.error(e instanceof Error ? e.message : "Could not download the attendance register.");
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
      notify.error("Failed to export employee records.");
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
    setRegPunchIn(toLocalInput(dayData?.punchIn) ?? `${dateStr}T09:30`);
    setRegPunchOut(toLocalInput(dayData?.punchOut) ?? `${dateStr}T18:30`);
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
              <Button size="xs" variant="outline" onClick={handleDownloadRegister} title="Download this month in the attendance register format">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Excel
              </Button>
              <Button size="xs" variant="outline" onClick={() => handleExportIndividual("pdf")} title="Export PDF">
                <FileText className="h-3.5 w-3.5 mr-1 text-rose-600" /> PDF
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 pt-1">

          {loading && <div className="text-body text-muted-foreground py-8 text-center">Loading details...</div>}

          {!loading && detail && (
            <>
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-field border border-border p-3 bg-card">
                  <div className="text-caption text-muted-foreground">Absent Days</div>
                  <div className="text-page-title font-medium text-foreground">{detail.absentDays}</div>
                </div>
                <div className="rounded-field border border-border p-3 bg-card">
                  <div className="text-caption text-muted-foreground">Late Count</div>
                  <div className="text-page-title font-medium text-foreground">{detail.lateDays}</div>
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
                      {detail.todayHoursWorked != null ? `${detail.todayHoursWorked.toFixed(1)} hrs` : "-"}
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
                        <span className="text-body font-medium text-foreground">Date: {selectedDay}</span>
                        <Badge
                          variant={
                            selectedDayData.status === "PRESENT"
                              ? "success"
                              : selectedDayData.status === "LATE"
                              ? "warning"
                              : selectedDayData.status === "WEEKEND"
                              ? "outline"
                              : "critical"
                          }
                        >
                          {selectedDayData.status}
                        </Badge>
                      </div>
                      {!showReconcileForm && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setShowReconcileForm(true)}
                          className="flex items-center gap-1.5"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Reconcile Day
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-caption">
                      <div className="p-2 rounded border border-border/60 bg-muted/20">
                        <span className="text-muted-foreground block">Punch In:</span>
                        <span className="font-mono font-medium text-foreground">
                          {fmtTime(selectedDayData.punchIn)}
                        </span>
                      </div>
                      <div className="p-2 rounded border border-border/60 bg-muted/20">
                        <span className="text-muted-foreground block">Punch Out:</span>
                        <span className="font-mono font-medium text-foreground">
                          {fmtTime(selectedDayData.punchOut)}
                        </span>
                      </div>
                      <div className="p-2 rounded border border-border/60 bg-muted/20">
                        <span className="text-muted-foreground block">Duration:</span>
                        <span className="font-mono font-medium text-foreground">
                          {selectedDayData.hoursWorked != null ? `${selectedDayData.hoursWorked.toFixed(1)} hrs` : "-"}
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
                          <Label className="mb-1 text-caption">Correction note</Label>
                          <Input
                            value={regNote}
                            onChange={(e) => setRegNote(e.target.value)}
                            placeholder="Reason for HR correction (required)"
                            className="w-full bg-input-background"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <Button variant="outline" size="xs" onClick={() => setShowReconcileForm(false)}>
                            Cancel
                          </Button>
                          <Button size="xs" onClick={submitReg} disabled={regSubmitting || !regNote.trim()}>
                            Save Correction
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
                <ChartContainer config={{ value: { label: "Days", color: "var(--chart-1)" } }} className="h-[160px] w-full">
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ChartContainer>
              </div>

              {/* Compliance Trend Chart with Timeframe indicator */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-overline text-muted-foreground">Compliance Trend ({timeframeLabel})</div>
                  <span className="text-caption font-mono text-muted-foreground">
                    Avg: {detail.timeframeComplianceScore ?? detail.complianceScore}%
                  </span>
                </div>
                <ChartContainer config={{ score: { label: "Score", color: "var(--chart-2)" } }} className="h-[170px] w-full">
                  <LineChart data={detail.trend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="var(--color-score)"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ChartContainer>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AttendanceComplianceHrms() {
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

  // Main Export Dialog State
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportTimeframe, setExportTimeframe] = useState<"today" | "yesterday" | "this_week" | "this_month" | "last_month" | "past_6m" | "custom">("this_month");
  const [exportFrom, setExportFrom] = useState(getTodayIso());
  const [exportTo, setExportTo] = useState(getTodayIso());
  const [exportCompanies, setExportCompanies] = useState<string[]>(["sukhakarta", "swami", "shivanya"]);
  const [exporting, setExporting] = useState(false);

  async function loadDataForDate(dateStr: string) {
    setLoading(true);
    try {
      const res = await hrmsApi.getOrgAttendanceOverview(dateStr);
      setOrgOverview(res.data ?? []);
    } catch {
      setOrgOverview([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDataForDate(selectedDate);
  }, [selectedDate]);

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
        const normalized = d.toLowerCase() === "laser" ? "Laser Shop" : d;
        set.add(normalized);
      }
    });
    return Array.from(set).sort();
  }, [orgOverview]);

  const filtered = useMemo(() => {
    return orgOverview.filter((row) => {
      const rawDept = (row.department ?? "").trim();
      const rowDept = rawDept.toLowerCase() === "laser" ? "Laser Shop" : (rawDept || "General");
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

  // Bifurcate rows into Sukhakarta Engineering, Swami Manpower, and Shivanya Enterprises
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

  const ranked = [...orgOverview].sort((a, b) => b.complianceScore - a.complianceScore);
  const best3 = ranked.slice(0, 3);
  const worst3 = [...ranked].reverse().slice(0, 3);

  const toggleCompanySelection = (comp: string) => {
    setExportCompanies((prev) => (prev.includes(comp) ? prev.filter((c) => c !== comp) : [...prev, comp]));
  };

  const [registerMonth, setRegisterMonth] = useState(currentMonth());
  const handleDownloadMasterRegister = async () => {
    setExporting(true);
    try {
      await hrmsApi.downloadMasterRegister(registerMonth, { companies: exportCompanies });
      notify.success(`Attendance register for ${registerMonth} downloaded.`);
      setExportDialogOpen(false);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not download the attendance register.");
    } finally {
      setExporting(false);
    }
  };

  const handleRunExport = async (format: "csv" | "excel" | "pdf") => {
    setExporting(true);
    try {
      let from = exportFrom;
      let to = exportTo;
      const today = new Date();

      if (exportTimeframe === "today") {
        from = getTodayIso();
        to = getTodayIso();
      } else if (exportTimeframe === "yesterday") {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        from = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
        to = from;
      } else if (exportTimeframe === "this_week") {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        to = getTodayIso();
      } else if (exportTimeframe === "this_month") {
        from = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
        to = getTodayIso();
      } else if (exportTimeframe === "last_month") {
        const lastM = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const lastMEnd = new Date(today.getFullYear(), today.getMonth(), 0);
        from = `${lastM.getFullYear()}-${String(lastM.getMonth() + 1).padStart(2, "0")}-01`;
        to = `${lastMEnd.getFullYear()}-${String(lastMEnd.getMonth() + 1).padStart(2, "0")}-${String(lastMEnd.getDate()).padStart(2, "0")}`;
      } else if (exportTimeframe === "past_6m") {
        const sixM = new Date(today.getFullYear(), today.getMonth() - 5, 1);
        from = `${sixM.getFullYear()}-${String(sixM.getMonth() + 1).padStart(2, "0")}-01`;
        to = getTodayIso();
      }

      const res = await hrmsApi.exportAttendanceRecords({
        from,
        to,
        companies: exportCompanies,
      });

      const records = res.data ?? [];
      if (records.length === 0) {
        notify.error("No attendance records found for the selected filters.");
        return;
      }

      const compStr = exportCompanies.length === 3 ? "AllCompanies" : exportCompanies.join("_");
      const fname = `Attendance_${compStr}_${from}_to_${to}`;

      if (format === "csv") {
        exportAttendanceToCsv(fname, records);
      } else if (format === "excel") {
        exportAttendanceToExcel(fname, "Attendance Summary", records);
      } else {
        exportAttendanceToPdf(
          fname,
          "GlobalERP - Master Attendance Report",
          `Period: ${from} to ${to} • Companies: ${exportCompanies.join(", ")}`,
          records
        );
      }

      notify.success(`Exported ${records.length} records as ${format.toUpperCase()}.`);
      setExportDialogOpen(false);
    } catch (err) {
      notify.error("Failed to export records.");
    } finally {
      setExporting(false);
    }
  };

  const isToday = selectedDate === getTodayIso();

  return (
    <PageContainer title="Attendance Compliance">
      <div className="space-y-6">
        {/* Top summary cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3">Best Compliance</div>
              {best3.length === 0 && <div className="text-body text-muted-foreground py-4 text-center">No data yet.</div>}
              <div className="space-y-2">
                {best3.map((row) => (
                  <div key={row.empNo} className="flex items-center justify-between rounded-field border border-border p-2.5">
                    <div>
                      <div className="text-body font-medium text-foreground">{row.name}</div>
                      <div className="text-caption text-muted-foreground">
                        {row.department ?? "-"} • <span className="font-mono">{row.companyGroup}</span>
                      </div>
                    </div>
                    <Badge variant={scoreVariant(row.complianceScore)}>{row.complianceScore}%</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3">Worst Compliance</div>
              {worst3.length === 0 && <div className="text-body text-muted-foreground py-4 text-center">No data yet.</div>}
              <div className="space-y-2">
                {worst3.map((row) => (
                  <div key={row.empNo} className="flex items-center justify-between rounded-field border border-border p-2.5">
                    <div>
                      <div className="text-body font-medium text-foreground">{row.name}</div>
                      <div className="text-caption text-muted-foreground">
                        {row.department ?? "-"} • <span className="font-mono">{row.companyGroup}</span>
                      </div>
                    </div>
                    <Badge variant={scoreVariant(row.complianceScore)}>{row.complianceScore}%</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Attendance Table Card */}
        <Card className="border-border">
          <CardContent className="pt-6">
            {/* Header controls bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
              {/* Left side: Search bar first, then Department & Status filters, then Export */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-section font-semibold text-foreground mr-1">Daily Attendance</div>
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

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setExportDialogOpen(true)}
                  className="h-8 flex items-center gap-1.5 font-medium"
                >
                  <Download className="h-3.5 w-3.5 text-primary" />
                  Export
                </Button>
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
            <div className="overflow-x-auto min-w-0 border rounded-field">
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
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        Loading attendance records for {selectedDate}...
                      </TableCell>
                    </TableRow>
                  )}

                  {!loading && filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        No employees found matching filters.
                      </TableCell>
                    </TableRow>
                  )}

                  {!loading && filtered.length > 0 && (
                    <>
                      {/* SECTION 1: SUKHAKARTA ENGINEERING (Bifurcation row with dropdown toggle) */}
                      <TableRow
                        className="bg-primary/5 hover:bg-primary/10 cursor-pointer font-medium select-none border-y-2 border-primary/20"
                        onClick={() => setSukhakartaOpen(!sukhakartaOpen)}
                      >
                        <TableCell colSpan={7} className="py-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-foreground font-semibold">
                              {sukhakartaOpen ? (
                                <ChevronDown className="h-4 w-4 text-primary" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-primary" />
                              )}
                              <Building2 className="h-4 w-4 text-primary" />
                              <span>Sukhakarta Engineering</span>
                              <Badge variant="outline" className="ml-2 font-normal text-caption">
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
                                {fmtTime(row.punchInToday)}
                                {row.attendanceSourceToday && row.attendanceSourceToday !== "manual" && (
                                  <Badge variant="outline" className="text-[10px] font-normal px-1 py-0">
                                    {row.attendanceSourceToday === "device" ? "device" : "mixed"}
                                  </Badge>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {fmtTime(row.punchOutToday)}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {row.hoursWorkedToday != null ? `${row.hoursWorkedToday.toFixed(1)}h` : "-"}
                            </TableCell>
                            <TableCell>
                              {row.punchInToday && row.minutesFromShiftStart != null ? (
                                <Badge variant={punchStatus(row.minutesFromShiftStart).variant}>
                                  {punchStatus(row.minutesFromShiftStart).label}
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
                          </TableRow>
                        ))}

                      {/* SECTION 2: SWAMI MANPOWER (Bifurcation row with dropdown toggle) */}
                      <TableRow
                        className="bg-amber-500/5 hover:bg-amber-500/10 cursor-pointer font-medium select-none border-y-2 border-amber-500/20"
                        onClick={() => setSwamiOpen(!swamiOpen)}
                      >
                        <TableCell colSpan={7} className="py-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-foreground font-semibold">
                              {swamiOpen ? (
                                <ChevronDown className="h-4 w-4 text-amber-600" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-amber-600" />
                              )}
                              <Users2 className="h-4 w-4 text-amber-600" />
                              <span>Swami Manpower</span>
                              <Badge variant="outline" className="ml-2 font-normal text-caption border-amber-300 text-amber-700">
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
                        swamiRows.map((row) => (
                          <TableRow
                            key={row.empNo}
                            className="hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() => setSelected({ empNo: row.empNo, name: row.name })}
                          >
                            <TableCell className="text-muted-foreground font-mono text-caption">{row.empNo}</TableCell>
                            <TableCell className="font-medium text-foreground">
                              {row.name}
                              <span className="ml-2 text-[10px] bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded border border-amber-200">
                                Swami Manpower
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption">
                              {row.department ?? "Operator"}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              <span className="inline-flex items-center gap-1.5">
                                {fmtTime(row.punchInToday)}
                                {row.attendanceSourceToday && row.attendanceSourceToday !== "manual" && (
                                  <Badge variant="outline" className="text-[10px] font-normal px-1 py-0">
                                    {row.attendanceSourceToday === "device" ? "device" : "mixed"}
                                  </Badge>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {fmtTime(row.punchOutToday)}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {row.hoursWorkedToday != null ? `${row.hoursWorkedToday.toFixed(1)}h` : "-"}
                            </TableCell>
                            <TableCell>
                              {row.punchInToday && row.minutesFromShiftStart != null ? (
                                <Badge variant={punchStatus(row.minutesFromShiftStart).variant}>
                                  {punchStatus(row.minutesFromShiftStart).label}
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
                          </TableRow>
                        ))}

                      {/* SECTION 3: SHIVANYA ENTERPRISES (Bifurcation row with dropdown toggle) */}
                      <TableRow
                        className="bg-purple-500/5 hover:bg-purple-500/10 cursor-pointer font-medium select-none border-y-2 border-purple-500/20"
                        onClick={() => setShivanyaOpen(!shivanyaOpen)}
                      >
                        <TableCell colSpan={7} className="py-2.5">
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
                        shivanyaRows.map((row) => (
                          <TableRow
                            key={row.empNo}
                            className="hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() => setSelected({ empNo: row.empNo, name: row.name })}
                          >
                            <TableCell className="text-muted-foreground font-mono text-caption">{row.empNo}</TableCell>
                            <TableCell className="font-medium text-foreground">
                              {row.name}
                              <span className="ml-2 text-[10px] bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded border border-purple-200">
                                Shivanya Enterprises
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption">
                              {row.department ?? "Operator"}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              <span className="inline-flex items-center gap-1.5">
                                {fmtTime(row.punchInToday)}
                                {row.attendanceSourceToday && row.attendanceSourceToday !== "manual" && (
                                  <Badge variant="outline" className="text-[10px] font-normal px-1 py-0">
                                    {row.attendanceSourceToday === "device" ? "device" : "mixed"}
                                  </Badge>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {fmtTime(row.punchOutToday)}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-caption font-mono">
                              {row.hoursWorkedToday != null ? `${row.hoursWorkedToday.toFixed(1)}h` : "-"}
                            </TableCell>
                            <TableCell>
                              {row.punchInToday && row.minutesFromShiftStart != null ? (
                                <Badge variant={punchStatus(row.minutesFromShiftStart).variant}>
                                  {punchStatus(row.minutesFromShiftStart).label}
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
                          </TableRow>
                        ))}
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
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Download className="h-5 w-5 text-primary" /> Export Attendance Records
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 py-2">
              {/* Master register: the month sheet HR keeps, for every employee */}
              <div className="rounded-field border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                <div>
                  <div className="text-body font-semibold">Monthly attendance register</div>
                  <div className="text-caption text-muted-foreground">
                    One Excel sheet per company: every employee, day by day (P, A, HA, WO, PH, LV) with HA / PR / AB / LV / WO / PH / TD totals and colour coding.
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label className="text-caption mb-1 block">Month</Label>
                    <Input type="month" value={registerMonth} onChange={(e) => setRegisterMonth(e.target.value)} />
                  </div>
                  <Button
                    disabled={exporting || exportCompanies.length === 0 || !registerMonth}
                    onClick={handleDownloadMasterRegister}
                    className="flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Download register
                  </Button>
                </div>
              </div>

              <div className="text-caption text-muted-foreground pt-1">Or export detailed punch records:</div>
              {/* Timeframe Selection */}
              <div>
                <Label className="text-caption mb-1.5 block">Select Timeframe</Label>
                <Select value={exportTimeframe} onValueChange={(v: any) => setExportTimeframe(v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="today">Today ({getTodayIso()})</SelectItem>
                    <SelectItem value="yesterday">Yesterday</SelectItem>
                    <SelectItem value="this_week">This Week (Last 7 Days)</SelectItem>
                    <SelectItem value="this_month">Current Month ({currentMonth()})</SelectItem>
                    <SelectItem value="last_month">Last Month</SelectItem>
                    <SelectItem value="past_6m">Past 6 Months</SelectItem>
                    <SelectItem value="custom">Custom Date Range</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {exportTimeframe === "custom" && (
                <div className="grid grid-cols-2 gap-3 p-3 bg-muted/20 rounded border border-border">
                  <div>
                    <Label className="text-caption mb-1 block">From Date</Label>
                    <Input type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-caption mb-1 block">To Date</Label>
                    <Input type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
                  </div>
                </div>
              )}

              {/* Company Multiselect as requested */}
              <div>
                <Label className="text-caption mb-2 block">Select Companies to Include</Label>
                <div className="space-y-2.5 p-3 rounded-field border border-border bg-card">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="comp-sukhakarta"
                      checked={exportCompanies.includes("sukhakarta")}
                      onCheckedChange={() => toggleCompanySelection("sukhakarta")}
                    />
                    <label htmlFor="comp-sukhakarta" className="text-body font-medium leading-none cursor-pointer">
                      Sukhakarta Engineering (Permanent Payroll)
                    </label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="comp-swami"
                      checked={exportCompanies.includes("swami")}
                      onCheckedChange={() => toggleCompanySelection("swami")}
                    />
                    <label htmlFor="comp-swami" className="text-body font-medium leading-none cursor-pointer">
                      Swami Manpower (Contractors)
                    </label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="comp-shivanya"
                      checked={exportCompanies.includes("shivanya")}
                      onCheckedChange={() => toggleCompanySelection("shivanya")}
                    />
                    <label htmlFor="comp-shivanya" className="text-body font-medium leading-none cursor-pointer">
                      Shivanya Enterprises (Contractors)
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between pt-2">
              <Button variant="ghost" onClick={() => setExportDialogOpen(false)}>
                Cancel
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={exporting || exportCompanies.length === 0}
                  onClick={() => handleRunExport("excel")}
                  className="flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Excel (.xlsx)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={exporting || exportCompanies.length === 0}
                  onClick={() => handleRunExport("csv")}
                  className="flex items-center gap-1.5"
                >
                  <FileCheck2 className="h-4 w-4 text-blue-600" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  disabled={exporting || exportCompanies.length === 0}
                  onClick={() => handleRunExport("pdf")}
                  className="flex items-center gap-1.5"
                >
                  <FileText className="h-4 w-4" />
                  PDF
                </Button>
              </div>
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
