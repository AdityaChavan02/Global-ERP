import { useEffect, useState } from "react";
import HrmsShell from "./HrmsShell";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { hrmsApi, AttendanceRecord, AttendanceSummary } from "../../services/hrmsApi";

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

function getCurrentRole(): "HR" | "ADMIN" | "EMPLOYEE" {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "EMPLOYEE";
    return JSON.parse(raw)?.role ?? "EMPLOYEE";
  } catch {
    return "EMPLOYEE";
  }
}

const PENALTY_STYLES: Record<string, string> = {
  NONE: "bg-muted text-muted-foreground border-border",
  HALF_DAY: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900",
  FULL_DAY: "bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-900",
};

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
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
    <div className="overflow-x-auto">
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
  const empno = getMyEmpno();
  const role = getCurrentRole();
  const isHrOrAdmin = role === "HR" || role === "ADMIN";

  const [today, setToday] = useState<AttendanceRecord | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [lookupEmpNo, setLookupEmpNo] = useState("");
  const [lookupRecords, setLookupRecords] = useState<AttendanceRecord[]>([]);
  const [lookupSummary, setLookupSummary] = useState<AttendanceSummary | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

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

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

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

  async function handleLookup() {
    if (!lookupEmpNo.trim()) return;
    setLookupLoading(true);
    setLookupError(null);
    try {
      const [recordsRes, summaryRes] = await Promise.all([
        hrmsApi.listAttendanceForEmployee(lookupEmpNo.trim(), month),
        hrmsApi.getAttendanceSummaryForEmployee(lookupEmpNo.trim(), month),
      ]);
      setLookupRecords(recordsRes.data ?? []);
      setLookupSummary(summaryRes.data ?? null);
    } catch (e: any) {
      setLookupError(e?.message ?? "Failed to look up attendance.");
      setLookupRecords([]);
      setLookupSummary(null);
    } finally {
      setLookupLoading(false);
    }
  }

  if (!empno) {
    return (
      <HrmsShell title="Attendance">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </HrmsShell>
    );
  }

  return (
    <HrmsShell title="Attendance">
      <div className="space-y-6">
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
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">My Attendance</div>
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40 h-8 text-sm" />
            </div>
            <SummaryRow summary={summary} />
            <RecordsTable records={records} loading={loading} />
          </CardContent>
        </Card>

        {isHrOrAdmin && (
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Look Up Employee Attendance</div>
              <div className="flex gap-2 mb-4">
                <Input placeholder="EMPNO" value={lookupEmpNo} onChange={(e) => setLookupEmpNo(e.target.value)} className="w-48" />
                <Button onClick={handleLookup} disabled={lookupLoading}>{lookupLoading ? "Loading…" : "Look Up"}</Button>
              </div>
              {lookupError && (
                <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mb-4">{lookupError}</div>
              )}
              {(lookupSummary || lookupRecords.length > 0) && (
                <>
                  <SummaryRow summary={lookupSummary} />
                  <RecordsTable records={lookupRecords} loading={lookupLoading} />
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </HrmsShell>
  );
}
