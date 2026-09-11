import { useEffect, useState } from "react";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, LineChart, Line } from "recharts";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "../ui/chart";
import { Search } from "lucide-react";
import { hrmsApi, OrgAttendanceOverviewRow, ComplianceDetail, WorkMode, WORK_MODE_LABELS } from "../../services/hrmsApi";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function fmtTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function scoreVariant(score: number): "success" | "warning" | "critical" {
  if (score >= 90) return "success";
  if (score >= 70) return "warning";
  return "critical";
}

const HEAT_STATUS_CLASSES: Record<ComplianceDetail["heatStrip"][number]["status"], string> = {
  PRESENT: "bg-good text-white",
  LATE: "bg-warn text-white",
  ABSENT: "bg-destructive text-destructive-foreground",
  ON_LEAVE: "bg-primary/20 text-primary",
  WEEKEND: "bg-muted text-muted-foreground",
  FUTURE: "border border-dashed border-border text-muted-foreground",
};

function ComplianceHeatStrip({ heatStrip }: { heatStrip: ComplianceDetail["heatStrip"] }) {
  if (heatStrip.length === 0) return null;
  const firstDow = new Date(heatStrip[0].date).getDay();
  const leadingBlanks = Array.from({ length: firstDow });
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} className="text-caption text-muted-foreground text-center">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {leadingBlanks.map((_, i) => <div key={`b${i}`} />)}
        {heatStrip.map((h) => (
          <div
            key={h.date}
            title={`${h.date}: ${h.status.replace("_", " ")}`}
            className={`aspect-square rounded-sm flex items-center justify-center text-caption ${HEAT_STATUS_CLASSES[h.status]}`}
          >
            {new Date(h.date).getDate()}
          </div>
        ))}
      </div>
    </div>
  );
}

function ComplianceDrawer({ empNo, name, onClose }: { empNo: string; name: string; onClose: () => void }) {
  const [month, setMonth] = useState(currentMonth());
  const [detail, setDetail] = useState<ComplianceDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    hrmsApi.getEmployeeComplianceDetail(empNo, month)
      .then((res) => { if (!cancelled) setDetail(res.data ?? null); })
      .catch(() => { if (!cancelled) setDetail(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [empNo, month]);

  const barData = detail ? [
    { name: "Present", value: detail.barCounts.present },
    { name: "Late", value: detail.barCounts.late },
    { name: "Absent", value: detail.barCounts.absent },
  ] : [];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent resizable resizeKey="globalerp.attendance.compliance.width" defaultWidth={520} minWidth={420}>
        <DialogHeader>
          <DialogTitle>{name} <span className="text-caption text-muted-foreground font-mono">({empNo})</span></DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40 h-8 text-body" />

          {loading && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}

          {!loading && detail && (
            <>
              <div className="flex items-center gap-3">
                <Badge variant={scoreVariant(detail.complianceScore)} className="text-body px-3 py-1">
                  {detail.complianceScore}% compliance
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-field border border-border p-3">
                  <div className="text-caption text-muted-foreground">Absent Days</div>
                  <div className="text-page-title font-medium text-foreground">{detail.absentDays}</div>
                </div>
                <div className="rounded-field border border-border p-3">
                  <div className="text-caption text-muted-foreground">Late Count</div>
                  <div className="text-page-title font-medium text-foreground">{detail.lateDays}</div>
                </div>
                <div className="rounded-field border border-border p-3">
                  <div className="text-caption text-muted-foreground">Red Days</div>
                  <div className="text-page-title font-medium text-foreground">{detail.redDays}</div>
                </div>
                <div className="rounded-field border border-border p-3">
                  <div className="text-caption text-muted-foreground">Half-Days</div>
                  <div className="text-page-title font-medium text-foreground">{detail.halfDayPenalties}</div>
                </div>
              </div>

              <div>
                <div className="text-overline text-muted-foreground mb-2">Calendar</div>
                <ComplianceHeatStrip heatStrip={detail.heatStrip} />
              </div>

              <div>
                <div className="text-overline text-muted-foreground mb-2">Present / Late / Absent</div>
                <ChartContainer config={{ value: { label: "Days", color: "var(--chart-1)" } }} className="h-[180px] w-full">
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ChartContainer>
              </div>

              <div>
                <div className="text-overline text-muted-foreground mb-2">Compliance Trend (6 months)</div>
                <ChartContainer config={{ score: { label: "Score", color: "var(--chart-2)" } }} className="h-[180px] w-full">
                  <LineChart data={detail.trend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Line type="monotone" dataKey="score" stroke="var(--color-score)" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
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
  const [orgOverview, setOrgOverview] = useState<OrgAttendanceOverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [workModeFilter, setWorkModeFilter] = useState<WorkMode | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "NOT_PUNCHED_IN" | "PUNCHED_IN" | "LATE" | "ON_TIME">("ALL");
  const [selected, setSelected] = useState<{ empNo: string; name: string } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await hrmsApi.getOrgAttendanceOverview();
      setOrgOverview(res.data ?? []);
    } catch {
      setOrgOverview([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = orgOverview.filter((row) => {
    if (workModeFilter !== "ALL" && row.workMode !== workModeFilter) return false;
    if (statusFilter === "NOT_PUNCHED_IN" && row.punchInToday) return false;
    if (statusFilter === "PUNCHED_IN" && !row.punchInToday) return false;
    if (statusFilter === "LATE" && !(row.punchInToday && row.isLateToday)) return false;
    if (statusFilter === "ON_TIME" && !(row.punchInToday && !row.isLateToday)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return row.name.toLowerCase().includes(q) || row.empNo.toLowerCase().includes(q) || (row.department ?? "").toLowerCase().includes(q);
  });

  const ranked = [...orgOverview].sort((a, b) => b.complianceScore - a.complianceScore);
  const best3 = ranked.slice(0, 3);
  const worst3 = [...ranked].reverse().slice(0, 3);

  return (
    <PageContainer title="Attendance Compliance">
      <div className="space-y-6">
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
                      <div className="text-caption text-muted-foreground">{row.department ?? "-"}</div>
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
                      <div className="text-caption text-muted-foreground">{row.department ?? "-"}</div>
                    </div>
                    <Badge variant={scoreVariant(row.complianceScore)}>{row.complianceScore}%</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <div className="text-overline text-muted-foreground">Every Employee</div>
              <div className="flex items-center gap-2">
                <Select value={workModeFilter} onValueChange={(v) => setWorkModeFilter(v as WorkMode | "ALL")}>
                  <SelectTrigger className="w-36"><SelectValue placeholder="Work mode" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Work Modes</SelectItem>
                    <SelectItem value="OFFICE">{WORK_MODE_LABELS.OFFICE}</SelectItem>
                    <SelectItem value="ONSITE">{WORK_MODE_LABELS.ONSITE}</SelectItem>
                    <SelectItem value="REMOTE">{WORK_MODE_LABELS.REMOTE}</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="Punch status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="NOT_PUNCHED_IN">Not Punched In</SelectItem>
                    <SelectItem value="PUNCHED_IN">Punched In</SelectItem>
                    <SelectItem value="LATE">Late</SelectItem>
                    <SelectItem value="ON_TIME">On Time</SelectItem>
                  </SelectContent>
                </Select>
                <div className="relative w-72">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name, EMPNO, or department..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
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
                    <TableHead>Punch In</TableHead>
                    <TableHead>Punch Out</TableHead>
                    <TableHead>Live Status</TableHead>
                    <TableHead>Compliance Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                    </TableRow>
                  )}
                  {!loading && filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No employees found.</TableCell>
                    </TableRow>
                  )}
                  {!loading &&
                    filtered.map((row) => (
                      <TableRow
                        key={row.empNo}
                        className="hover:bg-muted cursor-pointer"
                        onClick={() => setSelected({ empNo: row.empNo, name: row.name })}
                      >
                        <TableCell>
                          <div className="font-medium text-foreground">{row.name}</div>
                          <div className="text-caption text-muted-foreground font-mono">{row.empNo}</div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{row.department ?? "-"}</TableCell>
                        <TableCell className="text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            {fmtTime(row.punchInToday)}
                            {row.attendanceSourceToday && row.attendanceSourceToday !== "manual" && (
                              <Badge variant="outline" className="text-caption font-normal">
                                {row.attendanceSourceToday === "device" ? "device" : "manual + device"}
                              </Badge>
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{fmtTime(row.punchOutToday)}</TableCell>
                        <TableCell>
                          {row.punchInToday ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Badge variant={row.isLateToday ? "critical" : "success"}>
                                {row.isLateToday ? "Late" : "On Time"}
                              </Badge>
                              {row.isLateToday && row.lateMinutesToday != null && (
                                <span className="text-caption text-muted-foreground">{row.lateMinutesToday} min late</span>
                              )}
                              {row.isRedDayToday && <Badge variant="warning">Red Day</Badge>}
                            </span>
                          ) : row.workMode !== "OFFICE" ? (
                            <Badge variant="outline" className="text-muted-foreground">
                              {WORK_MODE_LABELS[row.workMode]} - Not Tracked
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">Not Punched In</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={scoreVariant(row.complianceScore)}>{row.complianceScore}%</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {selected && (
        <ComplianceDrawer empNo={selected.empNo} name={selected.name} onClose={() => setSelected(null)} />
      )}
    </PageContainer>
  );
}
