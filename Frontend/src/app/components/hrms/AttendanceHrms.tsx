import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Checkbox } from "../ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Search } from "lucide-react";
import { hrmsApi, AttendanceRecord, AttendanceSummary, OrgAttendanceOverviewRow, HrmsEmployee } from "../../services/hrmsApi";
import { getCurrentUser, isHr } from "../../utils/auth";

const PENALTY_STYLES: Record<string, string> = {
  NONE: "bg-muted text-muted-foreground border-border",
  HALF_DAY: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900",
  FULL_DAY: "bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-900",
};

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function firstDayOfMonthISO(): string {
  const d = new Date();
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
}

function lastDayOfMonthISO(): string {
  const d = new Date();
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

interface RegisterRow {
  date: string;
  day: string;
  record: AttendanceRecord | null;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function buildRegister(records: AttendanceRecord[], fromISO: string, toISO: string): RegisterRow[] {
  const byDate = new Map(records.map((r) => [toISODate(new Date(r.date)), r]));
  const rows: RegisterRow[] = [];
  const cursor = new Date(fromISO);
  const end = new Date(toISO);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  while (cursor <= end && cursor <= today) {
    const iso = toISODate(cursor);
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) {
      rows.push({ date: iso, day: DAY_NAMES[dow], record: byDate.get(iso) ?? null });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return rows.reverse();
}

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

function SummaryRow({ summary }: { summary: AttendanceSummary | null }) {
  if (!summary) return null;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
      <div className="rounded-lg border border-border p-3">
        <div className="text-xs text-muted-foreground">Days Recorded</div>
        <div className="text-xl font-semibold text-foreground">{summary.totalDaysRecorded}</div>
      </div>
      <div className="rounded-lg border border-border p-3">
        <div className="text-xs text-muted-foreground">Red Days</div>
        <div className="text-xl font-semibold text-foreground">{summary.redDays}</div>
      </div>
      <div className="rounded-lg border border-border p-3">
        <div className="text-xs text-muted-foreground">Penalties (½ / Full)</div>
        <div className="text-xl font-semibold text-foreground">{summary.halfDayPenalties} / {summary.fullDayPenalties}</div>
      </div>
      <div className="rounded-lg border border-border p-3">
        <div className="text-xs text-muted-foreground">Total Hours</div>
        <div className="text-xl font-semibold text-foreground">{summary.totalHoursWorked.toFixed(1)}</div>
      </div>
    </div>
  );
}

function RecordsTable({ records, loading }: { records: AttendanceRecord[]; loading: boolean }) {
  return (
    <div className="overflow-x-auto min-w-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Punch In</TableHead>
            <TableHead>Punch Out</TableHead>
            <TableHead>Hours</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Penalty</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading…</TableCell>
            </TableRow>
          )}
          {!loading && records.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No attendance records for this month.</TableCell>
            </TableRow>
          )}
          {!loading &&
            records.map((r) => (
              <TableRow key={r.id} className="hover:bg-muted">
                <TableCell className="text-foreground">{fmtDate(r.date)}</TableCell>
                <TableCell className="text-muted-foreground">{fmtTime(r.punchIn)}</TableCell>
                <TableCell className="text-muted-foreground">{fmtTime(r.punchOut)}</TableCell>
                <TableCell className="text-muted-foreground">{r.hoursWorked != null ? r.hoursWorked.toFixed(1) : "—"}</TableCell>
                <TableCell>
                  {r.punchOut ? (
                    <Badge variant="outline" className={r.isRedDay ? PENALTY_STYLES.HALF_DAY : "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900"}>
                      {r.isRedDay ? (r.isLate && r.isShortHours ? "Late + Short Hours" : r.isLate ? "Late" : "Short Hours") : "On Time"}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">In Progress</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={PENALTY_STYLES[r.penalty]}>{r.penalty.replace("_", " ")}</Badge>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function AttendanceHrms() {
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;
  const hrOrAdmin = isHr(user);

  const [today, setToday] = useState<AttendanceRecord | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [orgOverview, setOrgOverview] = useState<OrgAttendanceOverviewRow[]>([]);
  const [loadingOrg, setLoadingOrg] = useState(true);
  const [orgSearch, setOrgSearch] = useState("");

  // Attendance register: pick any employee directly (searchable), then
  // browse their punch history over a date range with quick filters.
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerResults, setPickerResults] = useState<HrmsEmployee[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailEmpNo, setDetailEmpNo] = useState<string | null>(null);
  const [detailEmpName, setDetailEmpName] = useState<string | null>(null);
  const [detailFrom, setDetailFrom] = useState(firstDayOfMonthISO());
  const [detailTo, setDetailTo] = useState(lastDayOfMonthISO());
  const [detailRecords, setDetailRecords] = useState<AttendanceRecord[]>([]);
  const [detailSummary, setDetailSummary] = useState<AttendanceSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [filterLate, setFilterLate] = useState(false);
  const [filterAbsent, setFilterAbsent] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [recordsRes, summaryRes] = await Promise.all([
        hrmsApi.listMyAttendance(month),
        hrmsApi.getMyAttendanceSummary(month),
      ]);
      const recs = recordsRes.data ?? [];
      setRecords(recs);
      setSummary(summaryRes.data ?? null);
      const todayStr = new Date().toDateString();
      setToday(recs.find((r) => new Date(r.date).toDateString() === todayStr) ?? null);
    } catch {
      setRecords([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }

  async function loadOrgOverview() {
    if (!hrOrAdmin) return;
    setLoadingOrg(true);
    try {
      const res = await hrmsApi.getOrgAttendanceOverview();
      setOrgOverview(res.data ?? []);
    } catch {
      setOrgOverview([]);
    } finally {
      setLoadingOrg(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  useEffect(() => {
    loadOrgOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePunchIn() {
    setBusy(true);
    setActionError(null);
    try {
      await hrmsApi.punchIn();
      await load();
    } catch (e: any) {
      setActionError(e?.message ?? "Failed to punch in.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePunchOut() {
    setBusy(true);
    setActionError(null);
    try {
      await hrmsApi.punchOut();
      await load();
    } catch (e: any) {
      setActionError(e?.message ?? "Failed to punch out.");
    } finally {
      setBusy(false);
    }
  }

  async function loadDetail(targetEmpNo: string, from: string, to: string) {
    setDetailLoading(true);
    try {
      const recordsRes = await hrmsApi.listAttendanceForEmployee(targetEmpNo, { from, to });
      const recs = recordsRes.data ?? [];
      setDetailRecords(recs);
      setDetailSummary({
        month: `${from} – ${to}`,
        totalDaysRecorded: recs.length,
        redDays: recs.filter((r) => r.isRedDay).length,
        halfDayPenalties: recs.filter((r) => r.penalty === "HALF_DAY").length,
        fullDayPenalties: recs.filter((r) => r.penalty === "FULL_DAY").length,
        totalHoursWorked: recs.reduce((sum, r) => sum + (r.hoursWorked ?? 0), 0),
      });
    } catch {
      setDetailRecords([]);
      setDetailSummary(null);
    } finally {
      setDetailLoading(false);
    }
  }

  function openDetail(targetEmpNo: string, targetName: string) {
    setDetailEmpNo(targetEmpNo);
    setDetailEmpName(targetName);
    setPickerOpen(false);
    setPickerQuery("");
    loadDetail(targetEmpNo, detailFrom, detailTo);
  }

  useEffect(() => {
    if (detailEmpNo) loadDetail(detailEmpNo, detailFrom, detailTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailFrom, detailTo]);

  useEffect(() => {
    if (!hrOrAdmin) return;
    const q = pickerQuery.trim();
    if (q.length < 2) {
      setPickerResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await hrmsApi.listEmployees({ search: q, limit: 8 });
        setPickerResults(res.data ?? []);
      } catch {
        setPickerResults([]);
      }
    }, 250);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerQuery]);

  const registerRows = buildRegister(detailRecords, detailFrom, detailTo).filter((row) => {
    if (filterLate && !(row.record?.isLate ?? false)) return false;
    if (filterAbsent && row.record) return false;
    return true;
  });

  const filteredOrg = orgOverview.filter((row) => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return true;
    return row.name.toLowerCase().includes(q) || row.empNo.toLowerCase().includes(q) || (row.department ?? "").toLowerCase().includes(q);
  });

  if (!empno) {
    return (
      <PageContainer title="Attendance">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Attendance">
      <Tabs defaultValue="mine" className="w-full">
        <TabsList>
          <TabsTrigger value="mine">My Attendance</TabsTrigger>
          {hrOrAdmin && <TabsTrigger value="org">Org Overview</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="space-y-6 mt-4">
          <Card className="border-border max-w-2xl">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Today</div>
                  <div className="text-sm text-foreground">
                    {today?.punchIn ? `Punched in at ${fmtTime(today.punchIn)}` : "Not punched in yet"}
                    {today?.punchOut ? ` · Punched out at ${fmtTime(today.punchOut)}` : ""}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button disabled={busy || !!today?.punchIn} onClick={handlePunchIn}>Punch In</Button>
                  <Button variant="outline" disabled={busy || !today?.punchIn || !!today?.punchOut} onClick={handlePunchOut}>Punch Out</Button>
                </div>
              </div>
              {actionError && <div className="text-sm text-destructive mt-3">{actionError}</div>}
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">My Records</div>
                <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40 h-8 text-sm" />
              </div>
              <SummaryRow summary={summary} />
              <RecordsTable records={records} loading={loading} />
            </CardContent>
          </Card>
        </TabsContent>

        {hrOrAdmin && (
          <TabsContent value="org" className="mt-4 space-y-6">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Attendance Register</div>
                <div className="flex flex-wrap items-end gap-4 mb-5">
                  <div className="relative w-64">
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">Select Employee</label>
                    <div className="relative">
                      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder={detailEmpName ?? "Search name or EMPNO…"}
                        value={pickerQuery}
                        onChange={(e) => { setPickerQuery(e.target.value); setPickerOpen(true); }}
                        onFocus={() => setPickerOpen(true)}
                        onBlur={() => setTimeout(() => setPickerOpen(false), 150)}
                        className="pl-8 h-9"
                      />
                    </div>
                    {pickerOpen && pickerResults.length > 0 && (
                      <div className="absolute z-20 mt-1 w-full bg-popover border border-border rounded-lg shadow-md max-h-64 overflow-y-auto">
                        {pickerResults.map((emp) => (
                          <button
                            key={emp.EMPNO}
                            onClick={() => openDetail(emp.EMPNO, emp.name)}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors flex items-center justify-between gap-2"
                          >
                            <span className="text-foreground truncate">{emp.name}</span>
                            <span className="text-xs text-muted-foreground font-mono shrink-0">{emp.EMPNO}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">From Date</label>
                    <Input type="date" value={detailFrom} onChange={(e) => setDetailFrom(e.target.value)} className="h-9 w-40" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">To Date</label>
                    <Input type="date" value={detailTo} onChange={(e) => setDetailTo(e.target.value)} className="h-9 w-40" />
                  </div>
                  <label className="flex items-center gap-1.5 text-sm text-foreground pb-2 cursor-pointer">
                    <Checkbox checked={filterLate} onCheckedChange={(v) => setFilterLate(v === true)} />
                    Late
                  </label>
                  <label className="flex items-center gap-1.5 text-sm text-foreground pb-2 cursor-pointer">
                    <Checkbox checked={filterAbsent} onCheckedChange={(v) => setFilterAbsent(v === true)} />
                    Absent
                  </label>
                </div>

                {detailEmpNo ? (
                  <>
                    <div className="text-sm font-medium text-foreground mb-3">{detailEmpName} <span className="text-xs text-muted-foreground font-mono">({detailEmpNo})</span></div>
                    <SummaryRow summary={detailSummary} />
                    <div className="overflow-x-auto min-w-0">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Day</TableHead>
                            <TableHead>Punch In</TableHead>
                            <TableHead>Punch Out</TableHead>
                            <TableHead>Hours</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Penalty</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {detailLoading && (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                            </TableRow>
                          )}
                          {!detailLoading && registerRows.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No days match this filter in the selected range.</TableCell>
                            </TableRow>
                          )}
                          {!detailLoading &&
                            registerRows.map((row) => (
                              <TableRow key={row.date} className={`hover:bg-muted ${!row.record ? "bg-red-50/40 dark:bg-red-950/20" : ""}`}>
                                <TableCell className="text-foreground">{fmtDate(row.date)}</TableCell>
                                <TableCell className="text-muted-foreground">{row.day}</TableCell>
                                <TableCell className="text-muted-foreground">{row.record ? fmtTime(row.record.punchIn) : "—"}</TableCell>
                                <TableCell className="text-muted-foreground">{row.record ? fmtTime(row.record.punchOut) : "—"}</TableCell>
                                <TableCell className="text-muted-foreground">{row.record?.hoursWorked != null ? row.record.hoursWorked.toFixed(1) : "—"}</TableCell>
                                <TableCell>
                                  {!row.record ? (
                                    <Badge variant="outline" className={PENALTY_STYLES.FULL_DAY}>Absent</Badge>
                                  ) : row.record.punchOut ? (
                                    <Badge variant="outline" className={row.record.isRedDay ? PENALTY_STYLES.HALF_DAY : "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900"}>
                                      {row.record.isRedDay ? (row.record.isLate && row.record.isShortHours ? "Late + Short Hours" : row.record.isLate ? "Late" : "Short Hours") : "On Time"}
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-muted-foreground">In Progress</Badge>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={PENALTY_STYLES[row.record?.penalty ?? "NONE"]}>{(row.record?.penalty ?? "NONE").replace("_", " ")}</Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-muted-foreground py-8 text-center border border-dashed border-border rounded-lg">
                    Select an employee above to view their attendance register.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Today's Attendance, Every Employee</div>
                  <Input placeholder="Search by name, EMPNO, or department…" value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} className="w-72" />
                </div>
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Punch In</TableHead>
                        <TableHead>Punch Out</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Red Days (this month)</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingOrg && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                        </TableRow>
                      )}
                      {!loadingOrg && filteredOrg.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No employees found.</TableCell>
                        </TableRow>
                      )}
                      {!loadingOrg &&
                        filteredOrg.map((row) => (
                          <TableRow key={row.empNo} className="hover:bg-muted">
                            <TableCell>
                              <div className="font-medium text-foreground">{row.name}</div>
                              <div className="text-xs text-muted-foreground font-mono">{row.empNo}</div>
                            </TableCell>
                            <TableCell className="text-muted-foreground">{row.department ?? "—"}</TableCell>
                            <TableCell className="text-muted-foreground">{fmtTime(row.punchInToday)}</TableCell>
                            <TableCell className="text-muted-foreground">{fmtTime(row.punchOutToday)}</TableCell>
                            <TableCell>
                              {row.punchInToday ? (
                                <Badge variant="outline" className={row.isRedDayToday ? PENALTY_STYLES.HALF_DAY : "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900"}>
                                  {row.isRedDayToday ? "Red Day" : "Present"}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground">Not Punched In</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{row.redDaysThisMonth}</TableCell>
                            <TableCell className="text-right">
                              <button onClick={() => openDetail(row.empNo, row.name)} className="text-xs text-primary hover:underline font-medium">
                                View Detail
                              </button>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </PageContainer>
  );
}
